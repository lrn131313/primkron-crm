import { defineConfig } from '@playwright/test';
import { STORAGE_STATE } from './tests/smoke/global-setup';

export default defineConfig({
  testDir: './tests/smoke',
  globalSetup: './tests/smoke/global-setup.ts',
  timeout: 30000,
  retries: 0,
  use: {
    baseURL: 'http://localhost:8080',
    storageState: STORAGE_STATE,
    trace: 'off',
    screenshot: 'only-on-failure',
    video: 'off',
    viewport: { width: 1280, height: 800 },
  },
  reporter: [['list']],
  projects: [
    {
      name: 'chromium',
      use: { browserName: 'chromium' },
    },
  ],
});
