/**
 * E2E Tests — Admin dashboard surface (Slice 7, admin-ux-polish).
 *
 * Validates that the saas_admin panel renders end-to-end:
 *   - /administrare loads KPI strip + activity feed + alerts column with
 *     zero console errors.
 *   - Cmd+K opens the command palette and resolves a dealer query.
 *   - The dealer table row → detail page navigation works (sticky header
 *     "Înapoi la dealeri" button is visible on the detail page).
 *
 * Gated on TEST_ADMIN_* env (preferred). Falls back to TEST_PLATINUM_*
 * for environments where the Platinum test user has been promoted to
 * saas_admin (see Slice 7 commit notes).
 *
 * Plan: docs/superpowers/plans/2026-05-26-admin-ux-polish.md (Slice 7)
 */
import { expect, test } from '@playwright/test';

import { assertNoFatalErrors, BASE, collectErrors } from './helpers';

const ADMIN_EMAIL = process.env.TEST_ADMIN_EMAIL ?? process.env.TEST_PLATINUM_EMAIL;
const ADMIN_PASSWORD = process.env.TEST_ADMIN_PASSWORD ?? process.env.TEST_PLATINUM_PASSWORD;

async function loginAsAdmin(page: import('@playwright/test').Page) {
  await page.goto(BASE);
  await page.waitForLoadState('networkidle');
  await page.getByRole('textbox', { name: 'Email' }).fill(ADMIN_EMAIL!);
  await page.getByRole('textbox', { name: 'Parolă' }).fill(ADMIN_PASSWORD!);
  await page.getByRole('button', { name: 'Intră în cont' }).click();
  await page.waitForURL(/\/(?!login)/);
}

test.describe('Admin Dashboard', () => {
  test.skip(!ADMIN_EMAIL || !ADMIN_PASSWORD, 'TEST_ADMIN credentials missing');

  test('dashboard renders KPI strip + activity + alerts without console errors', async ({
    page,
  }) => {
    const errors = collectErrors(page);
    await loginAsAdmin(page);
    await page.goto(`${BASE}/administrare`);
    await page.waitForLoadState('networkidle');
    await expect(page.getByRole('heading', { name: 'Panou Admin' })).toBeVisible();
    await expect(page.getByText('Activitate live')).toBeVisible();
    await expect(page.getByText(/Atenție/)).toBeVisible();
    assertNoFatalErrors(errors);
  });

  test('Cmd+K opens palette and finds dealer by name', async ({ page }) => {
    const errors = collectErrors(page);
    await loginAsAdmin(page);
    await page.goto(`${BASE}/administrare`);
    await page.waitForLoadState('networkidle');
    await page.keyboard.press('Control+k');
    await expect(page.getByPlaceholder(/Caută dealer/)).toBeVisible();
    await page.getByPlaceholder(/Caută dealer/).fill('Silver');
    await page.waitForTimeout(400);
    await expect(page.getByText(/Dealeri \(/)).toBeVisible();
    assertNoFatalErrors(errors);
  });

  test('navigates to dealer detail from dealer table', async ({ page }) => {
    const errors = collectErrors(page);
    await loginAsAdmin(page);
    await page.goto(`${BASE}/administrare/dealeri`);
    await page.waitForLoadState('networkidle');
    const firstRow = page.locator('tbody tr').first();
    await firstRow.locator('a[aria-label="Vezi detalii"]').click();
    await expect(page.getByRole('button', { name: /Înapoi la dealeri/i })).toBeVisible();
    assertNoFatalErrors(errors);
  });
});
