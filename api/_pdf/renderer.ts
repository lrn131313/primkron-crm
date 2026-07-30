import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';
import { escapeHtml } from './utils/footer.js';
import { marginile, marginiPuppeteer } from './utils/geometriaPaginii.js';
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
 * Antetul, la mărimea din draft.
 *
 * Măsurat în `word/header1.xml`: antetul drafturilor n-are NICIUN rând de text
 * — doar sigla, de **50,8 × 10,7 mm**, așezată la 7 mm de muchia de sus.
 * Tipăream o siglă de 56px (≈14,8 mm) înaltă, adică cu o treime mai mare, și
 * o porneam de la 15 mm din stânga în loc de marginea documentului.
 *
 * Când dealerul n-are siglă încărcată rămâne monograma cu inițiale plus numele
 * firmei — draftul n-are cazul ăsta (partenerul are siglă), dar o bandă goală
 * ar arăta ca o greșeală de tipar.
 */
function buildHeaderTemplate(chrome: PdfRenderChrome, stangaMm: number): string {
  const content = chrome.logoBase64
    ? `<img src="${chrome.logoBase64}" style="max-height:10.7mm;max-width:50.8mm;display:block;" alt="" />`
    : `${buildPlaceholderLogoImg(chrome.companyName, 40)}<span style="vertical-align:middle;margin-left:3mm;font-weight:700;font-size:10pt;color:#333;">${escapeHtml(chrome.companyName)}</span>`;
  return `
    <div style="font-family:'Helvetica',sans-serif;width:100%;padding:0 0 0 ${stangaMm}mm;box-sizing:border-box;">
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
 *
 * ⚠️ **Subsolul primește marginile documentului, ca antetul.** Erau bătute în
 * cuie la 15 mm de fiecare parte — cifra veche, dinainte ca fiecare document
 * să-și aibă marginile lui. Cât timp toate documentele aveau 15 mm, se
 * potrivea din întâmplare; de când Anexa 1, GDPR, oferta, cadrul și
 * procesul-verbal au 25,4 mm la stânga și ~10 mm la dreapta, subsolul rămăsese
 * singur pe cifra veche:
 *
 *   · cutia subsolului ținea de la 15 la 195 mm, cu mijlocul la 105 mm, în timp
 *     ce coloana de text ține de la 25,4 la 200 mm, cu mijlocul la 112,7 —
 *     deci blocul „centrat" cu datele firmei era descentrat cu 7,7 mm;
 *   · „Pagina X din Y" se opreau la 15 mm de muchie, iar coloana se termină la
 *     ~10 mm, deci numărul rata marginea dreaptă a textului cu ~5 mm.
 *
 * Se vedea pe FIECARE document tipărit, fiindcă numerotarea e mereu pornită.
 */
function buildFooterTemplate(chrome: PdfRenderChrome, stangaMm: number, dreaptaMm: number): string {
  // Măsurat rulă cu rulă în `word/footer1.xml`: subsolul draftului are o siglă
  // de 12,7 × 10,0 mm și TREI rânduri, toate la **7 puncte** și toate NEGRE.
  // Primul rând — firma, sediul, nr. reg. com. și CUI — e ÎNGROȘAT; celelalte
  // două (conturile bancare, apoi email • site • telefon) sunt normale.
  //
  // Noi tipăream toate trei la 6,5pt, gri #666 și niciunul îngroșat: numele
  // firmei se pierdea în mărunțiș, deși la partener sare în ochi.
  const logoBlock = chrome.logoBase64
    ? `<div style="text-align:center;margin-bottom:0.8mm;"><img src="${chrome.logoBase64}" style="max-height:10mm;max-width:12.7mm;display:inline-block;" alt="" /></div>`
    : `<div style="text-align:center;margin-bottom:0.8mm;">${buildPlaceholderLogoImg(chrome.companyName, 24)}</div>`;
  const identityBlock =
    chrome.footerLines.length > 0
      ? `<div style="text-align:center;margin:0 22mm;">${chrome.footerLines
          .map((line, i) => `<div${i === 0 ? ' style="font-weight:700;"' : ''}>${line}</div>`)
          .join('')}</div>`
      : '';
  const pageNumbers = chrome.showPageNumbers
    ? `<div style="position:absolute;right:${dreaptaMm}mm;bottom:4mm;color:#888;">Pagina <span class="pageNumber"></span> din <span class="totalPages"></span></div>`
    : '';
  if (!logoBlock && !identityBlock && !pageNumbers) return '<div></div>';
  return `
    <div style="font-size:7pt;line-height:1.15;font-family:'Helvetica',sans-serif;width:100%;padding:0 ${dreaptaMm}mm 2mm ${stangaMm}mm;box-sizing:border-box;position:relative;color:#000;">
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
export async function renderHtmlToPdf(
  html: string,
  chrome?: PdfRenderChrome,
  documentType?: string
): Promise<Buffer> {
  // Marginile vin din draftul documentului, nu dintr-o valoare pentru toate.
  // Vezi `geometriaPaginii.ts` pentru cum se convertesc cele patru drafturi
  // scrise pe hârtie americană la A4 fără să se schimbe locul în care se rup
  // rândurile.
  const margin = marginiPuppeteer(documentType ?? '');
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
              margin,
              printBackground: true,
              displayHeaderFooter: true,
              headerTemplate: buildHeaderTemplate(chrome, marginile(documentType ?? '').stanga),
              footerTemplate: buildFooterTemplate(
                chrome,
                marginile(documentType ?? '').stanga,
                marginile(documentType ?? '').dreapta
              ),
            }
          : {
              format: 'A4',
              margin,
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
