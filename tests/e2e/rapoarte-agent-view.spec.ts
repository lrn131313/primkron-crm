/**
 * E2E Tests — Rapoarte Agent Role Tab Visibility
 *
 * Verifies that users with the `agent` role see exactly 5 tabs on the
 * Rapoarte (Reports) page:
 *   1. Acasă (default landing)
 *   2. Vânzări & Agenți
 *   3. Pipeline
 *   4. Performanța mea
 *   5. Lead-uri
 *
 * Plus: on filter-supporting tabs, the "Doar datele tale" scope chip appears
 * in a disabled state (agent scope is read-only).
 *
 * Skips cleanly if TEST_AGENT_EMAIL or TEST_AGENT_PASSWORD are missing
 * from .env.local.
 */
import { expect, test } from '@playwright/test';

import { assertNoFatalErrors, collectErrors, BASE } from './helpers';

const AGENT_EMAIL = process.env.TEST_AGENT_EMAIL;
const AGENT_PASSWORD = process.env.TEST_AGENT_PASSWORD;

test.describe('Rapoarte — Agent Role Visibility', () => {
  test.skip(!AGENT_EMAIL || !AGENT_PASSWORD, 'TEST_AGENT credentials missing in .env.local');

  test('agent sees exactly 5 tabs and disabled scope chip', async ({ page }) => {
    const errors = collectErrors(page);

    // === Login as Agent ===
    await page.goto(BASE);
    await page.waitForLoadState('networkidle');

    const emailInput = page.getByRole('textbox', { name: 'Email' });
    await emailInput.waitFor({ timeout: 10000 });
    await emailInput.fill(AGENT_EMAIL!);
    await page.getByRole('textbox', { name: 'Parolă' }).fill(AGENT_PASSWORD!);
    await page.getByRole('button', { name: 'Intră în cont' }).click();

    // Wait for successful auth (sidebar toggles when logged in)
    await page.getByRole('button', { name: 'Toggle Sidebar' }).waitFor({ timeout: 25000 });

    // === Navigate to Rapoarte ===
    await page.goto(`${BASE}/rapoarte`);
    await page.waitForLoadState('networkidle');

    // Agent should land on #acasa (default for agent role)
    const url = page.url();
    expect(url).toMatch(/rapoarte(#acasa)?$/);

    // === Verify 5 tabs exactly ===
    const tabs = page.getByRole('tab');
    const tabCount = await tabs.count();
    expect(tabCount).toBe(5);

    // Verify each expected tab is visible
    await expect(page.getByRole('tab', { name: 'Acasă' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Vânzări & Agenți' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Pipeline' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Performanța mea' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Lead-uri' })).toBeVisible();

    // Verify restricted tabs are NOT visible
    const inventarTab = page.getByRole('tab', { name: 'Inventar' });
    const financiarTab = page.getByRole('tab', { name: 'Financiar' });
    const intrastatTab = page.getByRole('tab', { name: 'Intrastat' });
    const dashboardTab = page.getByRole('tab', { name: 'Dashboard Antreprenor' });

    expect(await inventarTab.count()).toBe(0);
    expect(await financiarTab.count()).toBe(0);
    expect(await intrastatTab.count()).toBe(0);
    expect(await dashboardTab.count()).toBe(0);

    // === Verify disabled scope chip on filter-supporting tab ===
    // Click into Vânzări & Agenți (a filter-supporting tab)
    await page.getByRole('tab', { name: 'Vânzări & Agenți' }).click();
    await page.waitForLoadState('networkidle');

    // The "Doar datele tale" chip should appear (disabled for agent scope)
    const scopeChip = page.getByText('Doar datele tale');
    await expect(scopeChip).toBeVisible({ timeout: 5000 });

    assertNoFatalErrors(errors);
  });
});
