import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';

// Disable graphics stack — we don't need WebGL for PDFs and it shaves cold-start.
chromium.setGraphicsMode = false;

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
      });

      const page = await browser.newPage();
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
