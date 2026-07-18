/**
 * E2E — admin Monitorizare page. Asserts the page renders the status grid +
 * deep-link rows with zero fatal console errors, and that the dashboard
 * "Stare sistem" card links through. Gated on TEST_ADMIN_* (falls back to
 * TEST_PLATINUM_* where Platinum is promoted to saas_admin).
 *
 * Runs on the ADMIN origin (admin.localhost:8080) with the mandatory TOTP
 * step — see helpers.loginAsAdmin for the architecture notes.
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

test.describe('Admin Monitorizare', () => {
  test.skip(
    !ADMIN_EMAIL || !ADMIN_PASSWORD || !ADMIN_TOTP_SECRET,
    'TEST_ADMIN credentials/TOTP secret missing'
  );

  test('page renders status grid + deep-links without fatal console errors', async ({ page }) => {
    const errors = collectErrors(page);
    await login(page);
    await page.goto(`${ADMIN_BASE}/administrare/monitorizare`);
    await page.waitForLoadState('networkidle');

    await expect(page.getByRole('heading', { name: 'Monitorizare' })).toBeVisible();
    await expect(page.getByText('Servicii monitorizate')).toBeVisible();
    // Non-owner saas_admin: external consoles + widgets are owner-only and must NOT render.
    await expect(page.getByText('Alte console')).not.toBeVisible();
    await expect(page.getByText('Vercel — ultimul deploy')).not.toBeVisible();
    await expect(page.getByRole('link', { name: /Sentry/ })).not.toBeVisible();
    await expect(page.getByRole('link', { name: /Deschide/ })).not.toBeVisible();

    assertNoFatalErrors(errors);
  });

  test('dashboard "Stare sistem" card links to Monitorizare', async ({ page }) => {
    await login(page);
    await page.goto(`${ADMIN_BASE}/administrare`);
    await page.waitForLoadState('networkidle');
    await page.getByText('Stare sistem').click();
    await page.waitForURL(/\/administrare\/monitorizare/);
    await expect(page.getByRole('heading', { name: 'Monitorizare' })).toBeVisible();
  });
});
