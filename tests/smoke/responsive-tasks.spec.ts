import { expect, test } from '@playwright/test';

const BASE = 'http://localhost:8080';
const AUTH = 'tests/smoke/.auth.json';

const VIEWPORTS = [
  { name: 'mobile', width: 375, height: 812 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'desktop-sm', width: 1024, height: 720 },
  { name: 'desktop', width: 1440, height: 900 },
];

const PAGES = [
  { slug: 'sarcini-index', path: '/sarcini' },
  { slug: 'sarcini-form', path: '/sarcini/nou' },
  { slug: 'sarcini-detail', path: '/sarcini/fb64c1f5-e8fe-4635-a2f7-936d625559af' },
  { slug: 'sarcini-edit', path: '/sarcini/fb64c1f5-e8fe-4635-a2f7-936d625559af/editare' },
];

test.use({ storageState: AUTH });

for (const vp of VIEWPORTS) {
  for (const p of PAGES) {
    test(`responsive ${vp.name} ${p.slug}`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
      page.on('console', (msg) => {
        if (msg.type() === 'error') errors.push(`console: ${msg.text()}`);
      });

      await page.goto(`${BASE}${p.path}`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(800);

      const metrics = await page.evaluate(() => {
        const hasHorizontalScroll =
          document.documentElement.scrollWidth > document.documentElement.clientWidth + 1;
        const bodyWidth = document.body.getBoundingClientRect().width;
        const anyOverflow = Array.from(document.querySelectorAll('*')).some((el) => {
          const r = el.getBoundingClientRect();
          return r.right > window.innerWidth + 1;
        });
        return { hasHorizontalScroll, bodyWidth, anyOverflow };
      });

      await page.screenshot({
        path: `tests/smoke/screenshots/${vp.name}-${p.slug}.png`,
        fullPage: true,
      });

      // biome-ignore lint/suspicious/noConsole: smoke test output
      console.log(
        `[${vp.name}@${vp.width}] ${p.path} bodyW=${metrics.bodyWidth} hscroll=${metrics.hasHorizontalScroll} overflow=${metrics.anyOverflow} errors=${errors.length}`
      );
      if (errors.length) {
        // biome-ignore lint/suspicious/noConsole: smoke test output
        console.log(errors.map((e) => `  - ${e}`).join('\n'));
      }

      expect(metrics.hasHorizontalScroll, `horizontal scroll at ${vp.width}`).toBe(false);
      expect(errors.filter((e) => !e.includes('Failed to load resource')).length).toBe(0);
    });
  }
}
