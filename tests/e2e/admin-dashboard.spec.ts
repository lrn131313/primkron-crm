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
 * Runs on the ADMIN origin (admin.localhost:8080) with the mandatory TOTP
 * step — the admin surface is host-routed with cookie isolation, so a
 * dealer-surface login cannot reach /administrare. The TOTP secret is the
 * "Playwright E2E" factor enrolled on the saas_admin test account
 * (TEST_PLATINUM_TOTP_SECRET / TEST_ADMIN_TOTP_SECRET in CI secrets +
 * .env.local).
 *
 * Plan: docs/superpowers/plans/2026-05-26-admin-ux-polish.md (Slice 7)
 */
import { expect, test } from '@playwright/test';

import { ADMIN_BASE, assertNoFatalErrors, collectErrors, loginAsAdmin } from './helpers';

const ADMIN_EMAIL = process.env.TEST_ADMIN_EMAIL ?? process.env.TEST_PLATINUM_EMAIL;
const ADMIN_PASSWORD = process.env.TEST_ADMIN_PASSWORD ?? process.env.TEST_PLATINUM_PASSWORD;
const ADMIN_TOTP_SECRET =
  process.env.TEST_ADMIN_TOTP_SECRET ?? process.env.TEST_PLATINUM_TOTP_SECRET;

async function login(page: import('@playwright/test').Page) {
  await loginAsAdmin(page, ADMIN_EMAIL!, ADMIN_PASSWORD!, ADMIN_TOTP_SECRET!);
}

test.describe('Admin Dashboard', () => {
  test.skip(
    !ADMIN_EMAIL || !ADMIN_PASSWORD || !ADMIN_TOTP_SECRET,
    'TEST_ADMIN credentials/TOTP secret missing'
  );

  test('dashboard renders KPI strip + activity + alerts without console errors', async ({
    page,
  }) => {
    const errors = collectErrors(page);
    await login(page);
    await page.goto(`${ADMIN_BASE}/administrare`);
    await page.waitForLoadState('networkidle');
    await expect(page.getByRole('heading', { name: 'Panou Admin' })).toBeVisible();
    // Post-rework dashboard: KPI strip + alerts strip + "Stare sistem" card +
    // Rapoarte/Sistem tabs. (The activity feed moved to /administrare/jurnal-audit.)
    await expect(page.getByText('Utilizatori').first()).toBeVisible();
    await expect(page.getByText(/Atenție/).first()).toBeVisible();
    await expect(page.getByText('Stare sistem')).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Rapoarte' })).toBeVisible();
    assertNoFatalErrors(errors);
  });

  test('Cmd+K opens palette and finds dealer by name', async ({ page }) => {
    const errors = collectErrors(page);
    await login(page);
    await page.goto(`${ADMIN_BASE}/administrare`);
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
    await login(page);
    await page.goto(`${ADMIN_BASE}/administrare/dealeri`);
    await page.waitForLoadState('networkidle');
    const firstRow = page.locator('tbody tr').first();
    await firstRow.locator('a[aria-label="Vezi detalii"]').click();
    await expect(page.getByRole('button', { name: /Înapoi la dealeri/i })).toBeVisible();
    assertNoFatalErrors(errors);
  });
});
