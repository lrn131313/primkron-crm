/**
 * Smoke tests — run after code changes, before quad review.
 * Checks: no JS errors, key elements render, basic interactions work.
 *
 * Usage: node_modules/.bin/playwright test --config=playwright.smoke.config.ts
 */
import { expect, test } from '@playwright/test';

const BASE = 'http://localhost:8080';

function collectErrors(page: import('@playwright/test').Page) {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  return errors;
}

function fatalErrors(errors: string[]) {
  return errors.filter(
    (e) =>
      !e.includes('WebSocket') &&
      !e.includes('supabase') &&
      !e.includes('React Router Future') &&
      !e.includes('Download the React DevTools')
  );
}

test.describe('Smoke', () => {
  test('customers — loads without JS errors', async ({ page }) => {
    const errors = collectErrors(page);

    await page.goto(`${BASE}/customers`);
    await page.waitForLoadState('networkidle');

    await expect(page.getByRole('heading', { name: 'Clienți' })).toBeVisible({ timeout: 10000 });
    await expect(page.getByRole('button', { name: 'Adaugă Client' })).toBeVisible();
    await expect(page.getByRole('textbox', { name: /Nume, email/ })).toBeVisible();
    await expect(page.locator('table tbody tr').first()).toBeVisible();

    const fatal = fatalErrors(errors);
    expect(fatal, `JS errors:\n${fatal.join('\n')}`).toHaveLength(0);
  });

  test('customers — batch actions work', async ({ page }) => {
    await page.goto(`${BASE}/customers`);
    await page.waitForLoadState('networkidle');
    await expect(page.locator('table tbody tr').first()).toBeVisible({ timeout: 10000 });

    // Click "Select all" checkbox in header — always visible
    await page.getByRole('checkbox', { name: /Selectează/ }).click();

    await expect(page.getByText(/selec/)).toBeVisible({ timeout: 5000 });
    await expect(page.getByRole('button', { name: /Status/ })).toBeVisible();

    await page.getByRole('button', { name: /Status/ }).click();
    await expect(page.getByRole('menuitem', { name: 'Nou' })).toBeVisible();
  });

  test('dashboard — loads without JS errors', async ({ page }) => {
    const errors = collectErrors(page);

    await page.goto(`${BASE}/dashboard`);
    await page.waitForLoadState('networkidle');

    // Dashboard heading may vary — just check we're not on login page
    await expect(page.getByRole('link', { name: 'Clienți' })).toBeVisible({ timeout: 10000 });

    const fatal = fatalErrors(errors);
    expect(fatal, `JS errors:\n${fatal.join('\n')}`).toHaveLength(0);
  });

  test('inventory — loads without JS errors', async ({ page }) => {
    const errors = collectErrors(page);

    await page.goto(`${BASE}/inventar`);
    await page.waitForLoadState('networkidle');

    // Page has a heading and we're not on login page
    await expect(page.locator('h1').first()).toBeVisible({ timeout: 10000 });
    expect(page.url()).toContain('/inventar');

    const fatal = fatalErrors(errors);
    expect(fatal, `JS errors:\n${fatal.join('\n')}`).toHaveLength(0);
  });
});
