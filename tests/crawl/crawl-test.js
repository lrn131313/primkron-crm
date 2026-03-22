// =============================================================================
// Crawlee Auto-Crawler for CRM Primkron
// =============================================================================
// Uses Crawlee + Playwright to auto-crawl the CRM after logging in.
// Reports: console errors, 4xx/5xx responses, broken links, page load times.
//
// Requirements:
//   npm install crawlee playwright
//
// Usage:
//   node tests/crawl/crawl-test.js
//   node tests/crawl/crawl-test.js --url http://localhost:5173
//   node tests/crawl/crawl-test.js --max-pages 50
//
// Environment variables (optional):
//   CRAWL_URL        — target URL (default: http://localhost:8080)
//   CRAWL_EMAIL      — login email (default: test@example.com)
//   CRAWL_PASSWORD   — login password (default: test1234)
//   CRAWL_MAX_PAGES  — max pages to crawl (default: 100)
// =============================================================================

const { PlaywrightCrawler, Dataset, log } = require('crawlee');
const fs = require('node:fs');
const path = require('node:path');

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------
const args = process.argv.slice(2);
function getArg(name, fallback) {
  const idx = args.indexOf(`--${name}`);
  return idx !== -1 && args[idx + 1] ? args[idx + 1] : fallback;
}

const TARGET_URL = getArg('url', process.env.CRAWL_URL || 'http://localhost:8080');
const EMAIL = getArg('email', process.env.CRAWL_EMAIL || 'test@example.com');
const PASSWORD = getArg('password', process.env.CRAWL_PASSWORD || 'test1234');
const MAX_PAGES = parseInt(getArg('max-pages', process.env.CRAWL_MAX_PAGES || '100'), 10);

const REPORT_DIR = path.join(__dirname, '..', 'reports', 'crawl');
const RUN_DIR = path.join(REPORT_DIR, `run-${Date.now()}`);

// Tracking
const results = {
  pagesVisited: [],
  consoleErrors: [],
  failedResponses: [],
  brokenLinks: [],
  slowPages: [],
  summary: {},
};

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
(async () => {
  fs.mkdirSync(RUN_DIR, { recursive: true });

  console.log('==============================================');
  console.log(' Crawlee Auto-Crawler — CRM Primkron');
  console.log('==============================================');
  console.log(` URL:         ${TARGET_URL}`);
  console.log(` Max pages:   ${MAX_PAGES}`);
  console.log(` Report dir:  ${RUN_DIR}`);
  console.log('==============================================');
  console.log('');

  log.setLevel(log.LEVELS.WARNING);

  let isLoggedIn = false;
  let loginCookies = null;

  const crawler = new PlaywrightCrawler({
    maxRequestsPerCrawl: MAX_PAGES,
    maxConcurrency: 1, // Sequential to avoid auth issues with SPA
    navigationTimeoutSecs: 30,
    requestHandlerTimeoutSecs: 60,

    launchContext: {
      launchOptions: {
        headless: true,
      },
    },

    browserPoolOptions: {
      useFingerprints: false,
    },

    // Pre-navigation hook: inject cookies if logged in
    preNavigationHooks: [
      async ({ page, request }, _gotoOptions) => {
        if (loginCookies) {
          await page.context().addCookies(loginCookies);
        }

        // Collect console errors
        page.on('console', (msg) => {
          if (msg.type() === 'error') {
            results.consoleErrors.push({
              page: request.url,
              message: msg.text(),
              location: msg.location(),
            });
          }
        });

        page.on('pageerror', (err) => {
          results.consoleErrors.push({
            page: request.url,
            message: err.message,
            type: 'uncaught',
          });
        });

        // Track failed responses
        page.on('response', (response) => {
          const status = response.status();
          if (status >= 400) {
            results.failedResponses.push({
              page: request.url,
              resourceUrl: response.url(),
              status,
            });
          }
        });
      },
    ],

    async requestHandler({ request, page, enqueueLinks }) {
      const startTime = Date.now();
      const url = request.url;

      console.log(`  Crawling: ${url}`);

      // -----------------------------------------------------------------------
      // Login on first request
      // -----------------------------------------------------------------------
      if (!isLoggedIn) {
        console.log('  Attempting login...');
        try {
          await page.waitForSelector('input[type="email"], input[name="email"]', {
            timeout: 10000,
          });

          await page.fill('input[type="email"], input[name="email"]', EMAIL);
          await page.fill('input[type="password"], input[name="password"]', PASSWORD);

          const loginBtn = await page.$(
            'button[type="submit"], button:has-text("Login"), button:has-text("Autentificare"), button:has-text("Conectare")'
          );
          if (loginBtn) await loginBtn.click();

          await page.waitForURL('**/dashboard**', { timeout: 15000 }).catch(() => {});
          await page.waitForTimeout(2000);

          loginCookies = await page.context().cookies();
          isLoggedIn = true;
          console.log('  Login successful.');
        } catch (e) {
          console.log(`  Login failed: ${e.message}`);
          console.log('  Continuing without auth...');
          isLoggedIn = true; // Don't retry
        }
      }

      // Wait for the page to be interactive
      await page.waitForLoadState('networkidle').catch(() => {});
      const loadTime = Date.now() - startTime;

      // Record page visit
      const title = await page.title().catch(() => 'unknown');
      results.pagesVisited.push({
        url,
        title,
        loadTimeMs: loadTime,
        status: 'ok',
      });

      // Flag slow pages (> 5 seconds)
      if (loadTime > 5000) {
        results.slowPages.push({ url, loadTimeMs: loadTime });
        console.log(`  [SLOW] ${url} took ${loadTime}ms`);
      }

      // -----------------------------------------------------------------------
      // Check for broken links on the page
      // -----------------------------------------------------------------------
      const links = await page.$$eval('a[href]', (anchors) =>
        anchors
          .map((a) => ({ href: a.href, text: a.textContent?.trim().slice(0, 50) || '' }))
          .filter(
            (l) => l.href && !l.href.startsWith('javascript:') && !l.href.startsWith('mailto:')
          )
      );

      // Check anchors that point to external URLs or look broken
      for (const link of links) {
        try {
          const linkUrl = new URL(link.href);
          // Only check links within the same origin
          if (linkUrl.origin !== new URL(TARGET_URL).origin) continue;

          // Check for obviously broken patterns
          if (link.href.includes('undefined') || link.href.includes('null')) {
            results.brokenLinks.push({
              page: url,
              href: link.href,
              text: link.text,
              reason: 'URL contains undefined/null',
            });
          }
        } catch (_e) {
          results.brokenLinks.push({
            page: url,
            href: link.href,
            text: link.text,
            reason: 'Invalid URL',
          });
        }
      }

      // -----------------------------------------------------------------------
      // Enqueue internal links for further crawling
      // -----------------------------------------------------------------------
      await enqueueLinks({
        strategy: 'same-domain',
        transformRequestFunction: (req) => {
          // Skip external links, assets, API calls
          const skipPatterns = [
            /\.(png|jpg|jpeg|gif|svg|ico|css|js|woff|woff2|ttf|eot|map)$/i,
            /\/api\//,
            /\/supabase\//,
            /\/auth\//,
            /\/(login|register|reset-password)$/,
            /logout/,
          ];
          if (skipPatterns.some((p) => p.test(req.url))) return false;
          return req;
        },
      });

      // Take screenshot of each page
      try {
        const slug =
          url
            .replace(TARGET_URL, '')
            .replace(/[^a-zA-Z0-9]/g, '_')
            .slice(0, 60) || 'index';
        await page.screenshot({
          path: path.join(RUN_DIR, `page-${slug}.png`),
        });
      } catch (_e) {
        // ignore screenshot errors
      }
    },

    async failedRequestHandler({ request }) {
      results.pagesVisited.push({
        url: request.url,
        title: '',
        loadTimeMs: 0,
        status: 'failed',
      });
      console.log(`  [FAILED] ${request.url}`);
    },
  });

  // Start crawling
  console.log('[1/2] Starting crawl...');
  console.log('');

  await crawler.run([TARGET_URL]);

  // -------------------------------------------------------------------------
  // Report
  // -------------------------------------------------------------------------
  const totalPages = results.pagesVisited.length;
  const failedPages = results.pagesVisited.filter((p) => p.status === 'failed').length;
  const avgLoadTime =
    totalPages > 0
      ? Math.round(results.pagesVisited.reduce((sum, p) => sum + p.loadTimeMs, 0) / totalPages)
      : 0;

  results.summary = {
    totalPages,
    failedPages,
    avgLoadTimeMs: avgLoadTime,
    consoleErrors: results.consoleErrors.length,
    failedResponses: results.failedResponses.length,
    brokenLinks: results.brokenLinks.length,
    slowPages: results.slowPages.length,
  };

  console.log('');
  console.log('==============================================');
  console.log(' CRAWL TEST RESULTS');
  console.log('==============================================');
  console.log(` Pages visited:    ${totalPages}`);
  console.log(` Failed pages:     ${failedPages}`);
  console.log(` Avg load time:    ${avgLoadTime}ms`);
  console.log(` Console errors:   ${results.consoleErrors.length}`);
  console.log(` Failed responses: ${results.failedResponses.length}`);
  console.log(` Broken links:     ${results.brokenLinks.length}`);
  console.log(` Slow pages (>5s): ${results.slowPages.length}`);
  console.log('==============================================');

  if (results.consoleErrors.length > 0) {
    console.log('');
    console.log(' Console Errors:');
    // Deduplicate by message
    const uniqueErrors = [...new Map(results.consoleErrors.map((e) => [e.message, e])).values()];
    uniqueErrors.slice(0, 15).forEach((e, i) => {
      console.log(`  ${i + 1}. [${e.page}] ${e.message}`);
    });
    if (uniqueErrors.length > 15) {
      console.log(`  ... and ${uniqueErrors.length - 15} more unique errors`);
    }
  }

  if (results.brokenLinks.length > 0) {
    console.log('');
    console.log(' Broken Links:');
    results.brokenLinks.forEach((l, i) => {
      console.log(`  ${i + 1}. ${l.href} (on ${l.page}) — ${l.reason}`);
    });
  }

  if (results.failedResponses.length > 0) {
    console.log('');
    console.log(' Failed Responses (4xx/5xx):');
    // Deduplicate
    const unique = [
      ...new Map(results.failedResponses.map((r) => [`${r.status}-${r.resourceUrl}`, r])).values(),
    ];
    unique.slice(0, 15).forEach((r, i) => {
      console.log(`  ${i + 1}. ${r.status} ${r.resourceUrl}`);
    });
  }

  if (results.slowPages.length > 0) {
    console.log('');
    console.log(' Slow Pages (>5s):');
    results.slowPages
      .sort((a, b) => b.loadTimeMs - a.loadTimeMs)
      .forEach((p, i) => {
        console.log(`  ${i + 1}. ${p.loadTimeMs}ms — ${p.url}`);
      });
  }

  // Save JSON report
  const reportPath = path.join(RUN_DIR, 'crawl-report.json');
  fs.writeFileSync(reportPath, JSON.stringify(results, null, 2));
  console.log('');
  console.log(` Full report: ${reportPath}`);

  const hasIssues =
    results.consoleErrors.length > 0 || results.brokenLinks.length > 0 || failedPages > 0;

  if (hasIssues) {
    console.log('');
    console.log(' ISSUES FOUND — review the report above.');
    process.exit(1);
  } else {
    console.log('');
    console.log(' ALL CLEAR — no issues found during crawl.');
    process.exit(0);
  }
})();
