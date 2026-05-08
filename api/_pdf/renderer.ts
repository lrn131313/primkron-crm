import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';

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
 * Renders HTML string to PDF buffer using headless Chromium.
 * Retries once on Chromium launch failure (cold start transient errors).
 *
 * Sparticuz/chromium v148 dropped the `defaultViewport` and `headless`
 * static getters — we now pass literals supported by puppeteer-core v24.
 */
export async function renderHtmlToPdf(html: string): Promise<Buffer> {
  let lastError: Error | null = null;

  for (let attempt = 0; attempt < 2; attempt++) {
    let browser;
    try {
      browser = await puppeteer.launch({
        args: [...chromium.args, '--disable-javascript', '--font-render-hinting=none'],
        defaultViewport: { width: 1280, height: 720 },
        executablePath: await chromium.executablePath(),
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

      const pdfBuffer = await page.pdf({
        format: 'A4',
        margin: { top: '20mm', bottom: '20mm', left: '15mm', right: '15mm' },
        printBackground: true,
      });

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
