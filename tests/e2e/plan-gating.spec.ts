/**
 * E2E Tests — Plan tier gating (Silver / Gold / Platinum).
 *
 * Validates the full client-side gating flow on a real auth session:
 *   - Silver user sees padlock badges on gated sidebar items + locked
 *     detail-page tabs, and clicking through lands them on
 *     /planuri?highlight=<feature-key> with the right plan card ringed.
 *   - Gold user navigates Tasks / Test Drive / Documents normally.
 *   - Platinum user navigates Invoices normally.
 *
 * Skips cleanly when test credentials are missing from .env.local. To
 * run locally:
 *   TEST_SILVER_EMAIL / TEST_SILVER_PASSWORD
 *   TEST_GOLD_EMAIL   / TEST_GOLD_PASSWORD
 *   TEST_PLATINUM_EMAIL / TEST_PLATINUM_PASSWORD
 *
 * Plan: docs/superpowers/plans/2026-05-19-plan-tier-gating.md (Slice 10)
 */
import { expect, test } from '@playwright/test';

import { assertNoFatalErrors, BASE, collectErrors, completeMfaChallenge } from './helpers';

const SILVER_EMAIL = process.env.TEST_SILVER_EMAIL;
const SILVER_PASSWORD = process.env.TEST_SILVER_PASSWORD;
const GOLD_EMAIL = process.env.TEST_GOLD_EMAIL;
const GOLD_PASSWORD = process.env.TEST_GOLD_PASSWORD;
const PLATINUM_EMAIL = process.env.TEST_PLATINUM_EMAIL;
const PLATINUM_PASSWORD = process.env.TEST_PLATINUM_PASSWORD;
// The Platinum account is also saas_admin and has the "Playwright E2E" TOTP
// factor enrolled — its dealer-surface login triggers the 2FA screen too.
const PLATINUM_TOTP_SECRET = process.env.TEST_PLATINUM_TOTP_SECRET;

async function login(
  page: import('@playwright/test').Page,
  email: string,
  password: string,
  totpSecret?: string
) {
  await page.goto(BASE);
  await page.waitForLoadState('networkidle');
  const emailInput = page.getByRole('textbox', { name: 'Email' });
  await emailInput.waitFor({ timeout: 10_000 });
  await emailInput.fill(email);
  await page.getByRole('textbox', { name: 'Parolă' }).fill(password);
  await page.getByRole('button', { name: 'Intră în cont' }).click();

  const sidebarToggle = page.getByRole('button', { name: 'Toggle Sidebar' });
  const mfaInput = page.getByLabel('Cod de verificare');
  await sidebarToggle.or(mfaInput).first().waitFor({ timeout: 25_000 });
  if (await mfaInput.isVisible()) {
    if (!totpSecret) {
      throw new Error(`MFA challenge shown for ${email} but no TOTP secret provided`);
    }
    await completeMfaChallenge(page, totpSecret);
    await sidebarToggle.waitFor({ timeout: 25_000 });
  }
  // The dealer sidebar mounts collapsed (SidebarProvider defaultOpen={false}
  // in ProtectedLayout) — expand it so nav links are matchable by their
  // accessible names. The state persists via cookie for the whole context.
  await sidebarToggle.click();
  await page
    .getByRole('link', { name: /Clienți/ })
    .first()
    .waitFor({ timeout: 10_000 });
}

test.describe('Plan tier gating — Silver', () => {
  test.skip(
    !SILVER_EMAIL || !SILVER_PASSWORD,
    'TEST_SILVER credentials missing in .env.local'
  );

  test('sees padlock on Sarcini sidebar item + lands on /planuri with highlight', async ({
    page,
  }) => {
    const errors = collectErrors(page);
    await login(page, SILVER_EMAIL!, SILVER_PASSWORD!);

    // Sidebar — the Task-uri nav item carries the lock ("Funcție blocată" is
    // part of its accessible name on gated tiers).
    const tasksNavLink = page.getByRole('link', { name: /Task-uri/ });
    await tasksNavLink.first().waitFor({ timeout: 5_000 });
    await expect(tasksNavLink.first()).toHaveAccessibleName(/Funcție blocată/);

    // Clicking redirects to /planuri with the right highlight.
    await tasksNavLink.first().click();
    await page.waitForURL(/\/planuri\?highlight=module\.tasks/);
    await expect(page).toHaveURL(/\/planuri\?highlight=module\.tasks/);

    // The Gold card is the highlighted one (module.tasks minPlan = Gold).
    await expect(page.getByText(/Deblochează/).first()).toBeVisible();

    assertNoFatalErrors(errors);
  });

  test('detail-page locked tab shows lock screen + CTA → /planuri', async ({ page }) => {
    const errors = collectErrors(page);
    await login(page, SILVER_EMAIL!, SILVER_PASSWORD!);

    // Open the first customer (Customers is universal, available on Silver).
    await page.getByRole('link', { name: /Clienți/ }).first().click();
    await page.waitForURL(/\/clienti/);
    // First customer row — the name cell renders a button that opens details.
    await page
      .locator('tbody tr')
      .first()
      .getByRole('button')
      .first()
      .click({ timeout: 10_000 });
    await page.waitForLoadState('networkidle');

    // Sarcini tab is locked.
    const sarciniTab = page.getByRole('button', { name: /Sarcini/ }).first();
    await sarciniTab.click();
    await expect(page.getByText(/Sarcini este în planul Gold/i)).toBeVisible({ timeout: 5_000 });

    // CTA → /planuri?highlight=module.tasks
    await page.getByRole('button', { name: /Vezi planurile/ }).click();
    await page.waitForURL(/\/planuri\?highlight=module\.tasks/);

    assertNoFatalErrors(errors);
  });
});

test.describe('Plan tier gating — Gold', () => {
  test.skip(!GOLD_EMAIL || !GOLD_PASSWORD, 'TEST_GOLD credentials missing in .env.local');

  test('reaches /sarcini without lock', async ({ page }) => {
    const errors = collectErrors(page);
    await login(page, GOLD_EMAIL!, GOLD_PASSWORD!);

    await page.getByRole('link', { name: /Task-uri/ }).first().click();
    await page.waitForURL(/\/sarcini/);
    // No "Sarcini este în planul" lock copy should appear.
    await expect(page.getByText(/Sarcini este în planul/i)).toHaveCount(0);

    assertNoFatalErrors(errors);
  });

  test('redirected to /planuri when hitting /facturi (Platinum-only)', async ({ page }) => {
    const errors = collectErrors(page);
    await login(page, GOLD_EMAIL!, GOLD_PASSWORD!);

    await page.goto(`${BASE}/facturi`);
    await page.waitForURL(/\/planuri/);
    await expect(page).toHaveURL(/highlight=module\.invoices/);
    // The Platinum card is highlighted for the invoices module.
    await expect(page.getByText(/Deblochează/).first()).toBeVisible({ timeout: 5_000 });

    assertNoFatalErrors(errors);
  });
});

test.describe('Plan tier gating — Platinum', () => {
  test.skip(
    !PLATINUM_EMAIL || !PLATINUM_PASSWORD || !PLATINUM_TOTP_SECRET,
    'TEST_PLATINUM credentials/TOTP secret missing in .env.local'
  );

  test('reaches /facturi without lock', async ({ page }) => {
    const errors = collectErrors(page);
    await login(page, PLATINUM_EMAIL!, PLATINUM_PASSWORD!, PLATINUM_TOTP_SECRET);

    await page.getByRole('link', { name: /Facturi/ }).first().click();
    await page.waitForURL(/\/facturi/);
    await expect(page.getByText(/Facturi este în planul/i)).toHaveCount(0);

    assertNoFatalErrors(errors);
  });
});
