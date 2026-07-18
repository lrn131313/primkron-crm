import { defineConfig } from '@playwright/test';

export default defineConfig({
  // Scoped to the self-authenticating e2e suite. tests/smoke/* specs are a
  // local dev tool that REQUIRE playwright.smoke.config.ts (its globalSetup
  // signs in fresh and writes tests/smoke/.auth.json). Sweeping them from
  // here ran them without that setup, on a stale committed session — the
  // source of the CI "Invalid Refresh Token" failures.
  testDir: './tests/e2e',
  timeout: 300000,
  retries: 0,
  // The suite signs into LIVE seeded accounts (Silver/Gold/Platinum). The
  // admin + Platinum flows complete a single-use TOTP challenge on ONE shared
  // account — parallel workers would race for the same 30s code window (and
  // GoTrue rejects replays). Serial execution also matches the CI runner.
  workers: 1,
  use: {
    baseURL: 'http://localhost:8080',
    trace: 'on',
    screenshot: 'on',
    video: 'on',
    viewport: { width: 1920, height: 1080 },
  },
  reporter: [['html', { open: 'never' }], ['list']],
  projects: [
    {
      name: 'chromium',
      use: { browserName: 'chromium' },
    },
  ],
});
