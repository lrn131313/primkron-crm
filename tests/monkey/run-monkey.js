// =============================================================================
// Monkey Testing with Playwright + Gremlins.js
// =============================================================================
// Launches a real browser, logs in, injects gremlins.js, captures all errors
// and takes periodic screenshots.
//
// Requirements:
//   npm install playwright (or npx playwright install)
//
// Usage:
//   node tests/monkey/run-monkey.js
//   node tests/monkey/run-monkey.js --url http://localhost:5173
//   node tests/monkey/run-monkey.js --duration 60000 --headless
//
// Environment variables (optional):
//   MONKEY_URL       — target URL (default: http://localhost:8080)
//   MONKEY_EMAIL     — login email (default: test@example.com)
//   MONKEY_PASSWORD  — login password (default: test1234)
//   MONKEY_DURATION  — duration in ms (default: 180000 = 3 min)
// =============================================================================

const { chromium } = require('playwright');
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

const TARGET_URL = getArg('url', process.env.MONKEY_URL || 'http://localhost:8080');
const EMAIL = getArg('email', process.env.MONKEY_EMAIL || 'test@example.com');
const PASSWORD = getArg('password', process.env.MONKEY_PASSWORD || 'test1234');
const DURATION = parseInt(getArg('duration', process.env.MONKEY_DURATION || '180000'), 10);
const HEADLESS = args.includes('--headless');
const SCREENSHOT_INTERVAL = 30000; // 30 seconds

const REPORT_DIR = path.join(__dirname, '..', 'reports', 'monkey');
const SCREENSHOT_DIR = path.join(REPORT_DIR, `run-${Date.now()}`);

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
(async () => {
  // Setup directories
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

  console.log('==============================================');
  console.log(' Playwright + Gremlins.js Monkey Test');
  console.log('==============================================');
  console.log(` URL:       ${TARGET_URL}`);
  console.log(` Duration:  ${DURATION / 1000}s`);
  console.log(` Headless:  ${HEADLESS}`);
  console.log(` Screenshots: ${SCREENSHOT_DIR}`);
  console.log('==============================================');
  console.log('');

  const browser = await chromium.launch({ headless: HEADLESS });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    ignoreHTTPSErrors: true,
  });
  const page = await context.newPage();

  // Collect console errors
  const consoleErrors = [];
  const pageErrors = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const entry = { time: Date.now(), text: msg.text(), location: msg.location() };
      consoleErrors.push(entry);
      console.log(`  [CONSOLE ERROR] ${msg.text()}`);
    }
  });

  page.on('pageerror', (err) => {
    const entry = { time: Date.now(), message: err.message, stack: err.stack };
    pageErrors.push(entry);
    console.log(`  [PAGE ERROR] ${err.message}`);
  });

  // Track failed network requests
  const failedRequests = [];
  page.on('response', (response) => {
    if (response.status() >= 400) {
      failedRequests.push({
        time: Date.now(),
        url: response.url(),
        status: response.status(),
      });
    }
  });

  // -------------------------------------------------------------------------
  // Step 1: Login
  // -------------------------------------------------------------------------
  console.log('[1/4] Navigating to CRM...');
  await page.goto(TARGET_URL, { waitUntil: 'networkidle', timeout: 30000 });

  console.log('[2/4] Logging in...');
  try {
    // Wait for login form — adjust selectors to match your CRM
    await page.waitForSelector('input[type="email"], input[name="email"]', { timeout: 10000 });
    await page.fill('input[type="email"], input[name="email"]', EMAIL);
    await page.fill('input[type="password"], input[name="password"]', PASSWORD);

    // Click login button
    const loginButton = await page.$(
      'button[type="submit"], button:has-text("Login"), button:has-text("Autentificare"), button:has-text("Conectare")'
    );
    if (loginButton) {
      await loginButton.click();
    }

    // Wait for navigation after login
    await page.waitForURL('**/dashboard**', { timeout: 15000 }).catch(() => {
      console.log('  (did not redirect to /dashboard, continuing anyway)');
    });
    await page.waitForTimeout(2000);
    console.log('  Login complete.');
  } catch (e) {
    console.log(`  Login step skipped or failed: ${e.message}`);
    console.log('  Continuing with current page state...');
  }

  await page.screenshot({ path: path.join(SCREENSHOT_DIR, '00-after-login.png') });

  // -------------------------------------------------------------------------
  // Step 3: Inject and run gremlins.js
  // -------------------------------------------------------------------------
  console.log('[3/4] Injecting gremlins.js...');

  // Inject gremlins.js
  await page.addScriptTag({ url: 'https://unpkg.com/gremlins.js' });
  await page.waitForTimeout(1000);

  // Start periodic screenshots
  let screenshotCount = 1;
  const screenshotTimer = setInterval(async () => {
    try {
      const filename = `${String(screenshotCount).padStart(2, '0')}-monkey-${Math.floor((screenshotCount * SCREENSHOT_INTERVAL) / 1000)}s.png`;
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, filename) });
      screenshotCount++;
    } catch (_e) {
      // Page may have navigated; ignore
    }
  }, SCREENSHOT_INTERVAL);

  console.log(`[4/4] Unleashing gremlins for ${DURATION / 1000} seconds...`);
  console.log('');

  const startTime = Date.now();

  // Run gremlins
  try {
    await page.evaluate((duration) => {
      return new Promise((resolve) => {
        const horde = window.gremlins.createHorde({
          species: [
            window.gremlins.species.clicker().clickTypes(['click', 'dblclick']),
            window.gremlins.species.toucher(),
            window.gremlins.species.formFiller(),
            window.gremlins.species.scroller(),
            window.gremlins.species.typer(),
          ],
          mogwais: [window.gremlins.mogwais.alert(), window.gremlins.mogwais.gizmo()],
          strategies: [
            window.gremlins.strategies.distribution({
              distribution: [0.35, 0.1, 0.25, 0.15, 0.15],
              delay: 40,
            }),
          ],
        });

        // Stop after duration
        const timer = setTimeout(() => {
          horde.stop();
          resolve();
        }, duration);

        horde
          .unleash()
          .then(() => {
            clearTimeout(timer);
            resolve();
          })
          .catch(() => {
            clearTimeout(timer);
            resolve();
          });
      });
    }, DURATION);
  } catch (e) {
    console.log(`  Gremlins execution error: ${e.message}`);
  }

  clearInterval(screenshotTimer);

  const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);

  // Final screenshot
  try {
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'final.png'),
      fullPage: true,
    });
  } catch (_e) {
    // ignore
  }

  // -------------------------------------------------------------------------
  // Report
  // -------------------------------------------------------------------------
  console.log('');
  console.log('==============================================');
  console.log(' MONKEY TEST RESULTS');
  console.log('==============================================');
  console.log(` Duration:         ${elapsed}s`);
  console.log(` Console errors:   ${consoleErrors.length}`);
  console.log(` Page errors:      ${pageErrors.length}`);
  console.log(` Failed requests:  ${failedRequests.length}`);
  console.log(` Screenshots:      ${screenshotCount} saved`);
  console.log('==============================================');

  if (consoleErrors.length > 0) {
    console.log('');
    console.log(' Console Errors:');
    consoleErrors.slice(0, 20).forEach((e, i) => {
      const sec = ((e.time - startTime) / 1000).toFixed(1);
      console.log(`  ${i + 1}. [${sec}s] ${e.text}`);
    });
    if (consoleErrors.length > 20) {
      console.log(`  ... and ${consoleErrors.length - 20} more`);
    }
  }

  if (pageErrors.length > 0) {
    console.log('');
    console.log(' Page Errors:');
    pageErrors.slice(0, 10).forEach((e, i) => {
      const sec = ((e.time - startTime) / 1000).toFixed(1);
      console.log(`  ${i + 1}. [${sec}s] ${e.message}`);
    });
  }

  if (failedRequests.length > 0) {
    console.log('');
    console.log(' Failed Requests (4xx/5xx):');
    failedRequests.slice(0, 10).forEach((r, i) => {
      const sec = ((r.time - startTime) / 1000).toFixed(1);
      console.log(`  ${i + 1}. [${sec}s] ${r.status} ${r.url}`);
    });
  }

  // Save JSON report
  const report = {
    url: TARGET_URL,
    duration: elapsed,
    startTime: new Date(startTime).toISOString(),
    consoleErrors,
    pageErrors,
    failedRequests,
    summary: {
      consoleErrors: consoleErrors.length,
      pageErrors: pageErrors.length,
      failedRequests: failedRequests.length,
    },
  };

  const reportPath = path.join(SCREENSHOT_DIR, 'report.json');
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
  console.log('');
  console.log(` JSON report: ${reportPath}`);

  const totalErrors = consoleErrors.length + pageErrors.length;
  if (totalErrors === 0) {
    console.log('');
    console.log(' PASSED — No JS errors detected during monkey testing.');
  } else {
    console.log('');
    console.log(` DONE — ${totalErrors} total error(s) found. Review the report.`);
  }

  await browser.close();
  process.exit(totalErrors > 0 ? 1 : 0);
})();
