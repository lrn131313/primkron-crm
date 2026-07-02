import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';
import { escapeHtml } from './utils/footer.js';
import { buildPlaceholderLogoImg } from './utils/logoPlaceholder.js';

// Disable graphics stack — we don't need WebGL for PDFs and it shaves cold-start.
chromium.setGraphicsMode = false;

/**
 * DOC-S27 — request-allowlist for the renderer.
 * Templates inline logo + signature as base64 data URIs (see
 * image-loader.ts), so legitimate templates only need `data:` resources.
 * `https://*.supabase.co` is whitelisted as a fallback in case future
 * templates pull from Supabase Storage directly. Anything else (logo
 * URLs pointing to internal IPs, attacker-supplied <img src>, etc.) is
 * aborted before the network request leaves the function.
 */
function isAllowedUrl(url: string): boolean {
  if (url.startsWith('data:')) return true;
  if (url.startsWith('about:')) return true;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:') return false;
    return parsed.hostname.endsWith('.supabase.co');
  } catch {
    return false;
  }
}

/**
 * Slice 7b.2 — Puppeteer chrome injected via headerTemplate / footerTemplate.
 * Used by the body_html PDF branch (Tiptap-authored documents). Legacy
 * Handlebars templates carry their own letterhead in the body and pass
 * `chrome: undefined` to skip this. Header/footer render in the page
 * margins, so the PDF top/bottom margins widen when chrome is enabled.
 */
export interface PdfRenderChrome {
  logoBase64: string | null; // data URI ('data:image/png;base64,...') or null
  companyName: string; // header fallback text when no logo (escaped before injection)
  /**
   * Pre-escaped HTML lines for the centered identity footer — built by
   * `buildDealershipFooterLines` (api/_pdf/utils/footer.ts). Injected
   * verbatim into the footerTemplate, one stacked line each.
   */
  footerLines: string[];
  showPageNumbers: boolean;
}

/**
 * Partner-parity header: logo only, top-left (max-height 56px). When the
 * dealership has no logo, render an initials-monogram placeholder + the
 * company name (lockup) so the header band carries a "sigla" mark instead
 * of bare text — matching the on-screen editor preview.
 */
function buildHeaderTemplate(chrome: PdfRenderChrome): string {
  const content = chrome.logoBase64
    ? `<img src="${chrome.logoBase64}" style="max-height:56px;max-width:220px;display:block;" alt="" />`
    : `${buildPlaceholderLogoImg(chrome.companyName, 52)}<span style="vertical-align:middle;margin-left:3mm;font-weight:700;font-size:10pt;color:#333;">${escapeHtml(chrome.companyName)}</span>`;
  return `
    <div style="font-family:'Helvetica',sans-serif;width:100%;padding:0 15mm 0;box-sizing:border-box;">
      ${content}
    </div>`;
}

/**
 * Partner-parity footer: up to 3 centered company-identity lines (6.5pt,
 * muted gray, tight line-height — matching the docx footer proportions),
 * plus a discreet `Pagina X din Y` right-aligned on the same band.
 * Page numbers are a deliberate deviation from the partner draft —
 * multi-page legal contracts need them. The identity block keeps 22mm
 * side margins so a wrapped line never collides with the page counter.
 */
function buildFooterTemplate(chrome: PdfRenderChrome): string {
  // Partner-parity: a small dealer mark centered above the identity lines
  // (the source docx footer carries a logo icon over the company block).
  // Uploaded logo when present, else the initials-monogram placeholder —
  // the footer always carries a mark, matching the editor preview.
  const logoBlock = chrome.logoBase64
    ? `<div style="text-align:center;margin-bottom:0.8mm;"><img src="${chrome.logoBase64}" style="max-height:24px;max-width:96px;display:inline-block;" alt="" /></div>`
    : `<div style="text-align:center;margin-bottom:0.8mm;">${buildPlaceholderLogoImg(chrome.companyName, 24)}</div>`;
  const identityBlock =
    chrome.footerLines.length > 0
      ? `<div style="text-align:center;margin:0 22mm;">${chrome.footerLines
          .map((line) => `<div>${line}</div>`)
          .join('')}</div>`
      : '';
  const pageNumbers = chrome.showPageNumbers
    ? `<div style="position:absolute;right:15mm;bottom:4mm;color:#888;">Pagina <span class="pageNumber"></span> din <span class="totalPages"></span></div>`
    : '';
  if (!logoBlock && !identityBlock && !pageNumbers) return '<div></div>';
  return `
    <div style="font-size:6.5pt;line-height:1.4;font-family:'Helvetica',sans-serif;width:100%;padding:0 15mm 4mm;box-sizing:border-box;position:relative;color:#666;">
      ${logoBlock}${identityBlock}${pageNumbers}
    </div>`;
}

/**
 * Renders HTML string to PDF buffer using headless Chromium.
 * Retries once on Chromium launch failure (cold start transient errors).
 *
 * Sparticuz/chromium v148 dropped the `defaultViewport` and `headless`
 * static getters — we now pass literals supported by puppeteer-core v24.
 */
export async function renderHtmlToPdf(html: string, chrome?: PdfRenderChrome): Promise<Buffer> {
  let lastError: Error | null = null;

  for (let attempt = 0; attempt < 2; attempt++) {
    let browser;
    try {
      browser = await puppeteer.launch({
        args: [...chromium.args, '--disable-javascript', '--font-render-hinting=none'],
        defaultViewport: { width: 1280, height: 720 },
        // PDF_LOCAL_CHROME is set ONLY by the vite dev plugin (vite.dev-pdf.ts)
        // so `npm run dev` renders with the system Chrome — the Sparticuz
        // binary is packaged for the Lambda runtime. Unset on Vercel.
        executablePath: process.env.PDF_LOCAL_CHROME || (await chromium.executablePath()),
        headless: true,
        // DOC-S32 — bound the launch so a hung sandbox can't tie up the
        // whole 30s function budget. 15s is comfortably above the
        // observed ~6s cold-start time on Sparticuz Chromium 148.
        timeout: 15000,
      });

      const page = await browser.newPage();
      // DOC-S31 — defense-in-depth: also disable JS at the page level
      // in case `--disable-javascript` flag is ignored by a future
      // Chromium version.
      await page.setJavaScriptEnabled(false);
      // DOC-S27 — block external network requests at render time.
      // Allowlist data: + about: + *.supabase.co; everything else
      // (img/link/CSS url() to attacker hosts, internal IPs, IMDS) is
      // aborted before the request leaves the function.
      await page.setRequestInterception(true);
      page.on('request', (req) => {
        if (isAllowedUrl(req.url())) {
          req.continue().catch(() => {});
        } else {
          console.warn('[renderer] blocked external request:', req.url());
          req.abort('failed').catch(() => {});
        }
      });

      await page.setContent(html, { waitUntil: 'domcontentloaded' });

      const pdfBuffer = await page.pdf(
        chrome
          ? {
              format: 'A4',
              // Top margin holds the header band (4mm pad + 56px logo
              // ≈ 18.8mm, within 28mm). Bottom fits the footer logo + the
              // 3-line identity block: 24px logo ≈ 6.3mm + 3 × (6.5pt × 1.4
              // ≈ 3.2mm) + 4mm pad ≈ 20.7mm, within 24mm with headroom for
              // one wrapped line on long addresses/IBANs.
              margin: { top: '28mm', bottom: '24mm', left: '15mm', right: '15mm' },
              printBackground: true,
              displayHeaderFooter: true,
              headerTemplate: buildHeaderTemplate(chrome),
              footerTemplate: buildFooterTemplate(chrome),
            }
          : {
              format: 'A4',
              margin: { top: '20mm', bottom: '20mm', left: '15mm', right: '15mm' },
              printBackground: true,
            }
      );

      return Buffer.from(pdfBuffer);
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      console.warn(`[renderer] Attempt ${attempt + 1} failed:`, lastError.message);
    } finally {
      if (browser) {
        await browser.close().catch(() => {});
      }
    }
  }

  throw new Error(`Chromium render failed after 2 attempts: ${lastError?.message}`);
}
