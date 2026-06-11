/**
 * E2E — admin Monitorizare page. Asserts the page renders the status grid +
 * deep-link rows with zero fatal console errors, and that the dashboard
 * "Stare sistem" card links through. Gated on TEST_ADMIN_* (falls back to
 * TEST_PLATINUM_* where Platinum is promoted to saas_admin).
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

test.describe('Admin Monitorizare', () => {
  test.skip(!ADMIN_EMAIL || !ADMIN_PASSWORD, 'TEST_ADMIN credentials missing');

  test('page renders status grid + deep-links without fatal console errors', async ({ page }) => {
    const errors = collectErrors(page);
    await loginAsAdmin(page);
    await page.goto(`${BASE}/administrare/monitorizare`);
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
    await loginAsAdmin(page);
    await page.goto(`${BASE}/administrare`);
    await page.waitForLoadState('networkidle');
    await page.getByText('Stare sistem').click();
    await page.waitForURL(/\/administrare\/monitorizare/);
    await expect(page.getByRole('heading', { name: 'Monitorizare' })).toBeVisible();
  });
});
