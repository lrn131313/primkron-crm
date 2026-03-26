import { chromium } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BASE = 'http://localhost:8080';
export const STORAGE_STATE = path.join(__dirname, '.auth.json');

export default async function globalSetup() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  const consoleMessages: string[] = [];
  page.on('console', (msg) => consoleMessages.push(`[${msg.type()}] ${msg.text()}`));
  page.on('pageerror', (err) => consoleMessages.push(`[pageerror] ${err.message}`));

  await page.goto(`${BASE}/`);
  await page.waitForLoadState('networkidle');

  // Debug: screenshot and URL
  console.log('[smoke setup] URL after goto:', page.url());
  await page.screenshot({ path: '/tmp/smoke-setup-before-login.png' });

  // Fill login form
  const emailInput = page.getByRole('textbox', { name: 'Email' });
  await emailInput.waitFor({ timeout: 10000 });
  await emailInput.fill('pinjy1302@gmail.com');
  await page.getByRole('textbox', { name: 'Parolă' }).fill('Aragaz123@');
  await page.getByRole('button', { name: 'Intră în cont' }).click();
  await page.waitForTimeout(5000);
  console.log('[smoke setup] URL after click:', page.url());
  await page.screenshot({ path: '/tmp/smoke-setup-after-click.png' });

  // Wait for sidebar (present only when logged in)
  await page.getByRole('button', { name: 'Toggle Sidebar' }).waitFor({ timeout: 25000 });

  console.log('[smoke setup] Logged in, URL:', page.url());
  await page.screenshot({ path: '/tmp/smoke-setup-after-login.png' });

  await page.context().storageState({ path: STORAGE_STATE });
  await browser.close();
}
