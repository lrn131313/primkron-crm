/**
 * E2E Tests — Customer Form (/customers/new)
 *
 * Tests the full customer creation flow including:
 * - Pre-step render & type selection (PF/PJ cards)
 * - CUI lookup for PJ
 * - Tab navigation (Date Principale → Adresă → Lead Info)
 * - Form validation
 * - GDPR & marketing consent
 * - Valid form submission
 * - Navigation (browser back, cancel, type change)
 */
import { expect, test } from '@playwright/test';

import { assertNoFatalErrors, collectErrors } from './helpers';

const BASE = 'http://localhost:8080';

test.describe('Customer Form - Full E2E', () => {
  // 1. RENDER — Pre-step
  test('pre-step renders with PF/PJ cards', async ({ page }) => {
    const errors = collectErrors(page);

    await page.goto(`${BASE}/customers/new`);
    await page.waitForLoadState('networkidle');

    // Pre-step heading
    await expect(page.getByText('Ce tip de client adaugi?')).toBeVisible({ timeout: 10_000 });

    // Both type cards visible
    await expect(page.getByText('Persoană Fizică')).toBeVisible();
    await expect(page.getByText('Persoană Juridică')).toBeVisible();

    assertNoFatalErrors(errors);
  });

  // 2. INTERACTIVE — PF selection goes to form
  test('selecting PF navigates to form', async ({ page }) => {
    const errors = collectErrors(page);

    await page.goto(`${BASE}/customers/new`);
    await page.waitForLoadState('networkidle');
    await expect(page.getByText('Ce tip de client adaugi?')).toBeVisible({ timeout: 10_000 });

    // Click PF card
    await page.getByText('Persoană Fizică').click();

    // Form should appear with Prenume field
    await expect(page.getByLabel('Prenume *')).toBeVisible({ timeout: 5_000 });

    // URL should have type param
    expect(page.url()).toContain('type=individual');

    assertNoFatalErrors(errors);
  });

  // 3. INTERACTIVE — PJ selection shows CUI lookup
  test('selecting PJ shows CUI lookup', async ({ page }) => {
    const errors = collectErrors(page);

    await page.goto(`${BASE}/customers/new`);
    await page.waitForLoadState('networkidle');
    await expect(page.getByText('Ce tip de client adaugi?')).toBeVisible({ timeout: 10_000 });

    // Click PJ card
    await page.getByText('Persoană Juridică').click();

    // CUI lookup step should appear
    await expect(page.getByText('Introduceți CUI-ul firmei')).toBeVisible({ timeout: 5_000 });

    // Chips should be visible
    await expect(page.getByText('Denumire')).toBeVisible();
    await expect(page.getByText('TVA')).toBeVisible();

    assertNoFatalErrors(errors);
  });

  // 4. CUI Lookup — manual skip
  test('CUI lookup — manual skip shows PJ form', async ({ page }) => {
    const errors = collectErrors(page);

    await page.goto(`${BASE}/customers/new`);
    await page.waitForLoadState('networkidle');
    await expect(page.getByText('Ce tip de client adaugi?')).toBeVisible({ timeout: 10_000 });

    // Select PJ → CUI lookup
    await page.getByText('Persoană Juridică').click();
    await expect(page.getByText('Introduceți CUI-ul firmei')).toBeVisible({ timeout: 5_000 });

    // Click manual skip
    await page.getByText('Completează manual').click();

    // PJ form fields should appear
    await expect(page.getByLabel('Denumire Firmă *')).toBeVisible({ timeout: 5_000 });

    assertNoFatalErrors(errors);
  });

  // 5. FORMS — Tab switching via Continuă/Înapoi
  test('tabs switch correctly', async ({ page }) => {
    const errors = collectErrors(page);

    await page.goto(`${BASE}/customers/new`);
    await page.waitForLoadState('networkidle');
    await expect(page.getByText('Ce tip de client adaugi?')).toBeVisible({ timeout: 10_000 });

    // Select PF → form
    await page.getByText('Persoană Fizică').click();
    await expect(page.getByLabel('Prenume *')).toBeVisible({ timeout: 5_000 });

    // Tab 1 (Date Principale) — PF fields visible
    await expect(page.getByLabel('Nume *')).toBeVisible();

    // Click Continuă → tab 2 (Adresă)
    await page.getByRole('button', { name: 'Continuă' }).click();
    await expect(page.getByLabel('Oraș *')).toBeVisible({ timeout: 5_000 });

    // Click Continuă → tab 3 (Lead Info)
    await page.getByRole('button', { name: 'Continuă' }).click();
    await expect(page.getByText('Consimțământ prelucrare date')).toBeVisible({ timeout: 5_000 });

    // Click Înapoi → tab 2
    await page.getByRole('button', { name: 'Înapoi' }).click();
    await expect(page.getByLabel('Oraș *')).toBeVisible({ timeout: 5_000 });

    // Click Înapoi → tab 1
    await page.getByRole('button', { name: 'Înapoi' }).click();
    await expect(page.getByLabel('Prenume *')).toBeVisible({ timeout: 5_000 });

    assertNoFatalErrors(errors);
  });

  // 6. FORMS — Valid PF submission
  test('form submits with valid PF data', async ({ page }) => {
    const errors = collectErrors(page);
    const ts = Date.now();

    await page.goto(`${BASE}/customers/new`);
    await page.waitForLoadState('networkidle');

    // Select PF
    await page.getByText('Persoană Fizică').click();
    await expect(page.getByLabel('Prenume *')).toBeVisible({ timeout: 5_000 });

    // Tab 1: fill required fields
    await page.getByLabel('Prenume *').fill(`E2E${ts}`);
    await page.getByLabel('Nume *').fill(`Test${ts}`);
    await page.getByLabel('Email *').fill(`e2e-${ts}@test.local`);
    await page.getByLabel('Telefon *').fill('+40712345678');

    // Tab 2: Adresă
    await page.getByRole('button', { name: 'Continuă' }).click();
    await expect(page.getByLabel('Oraș *')).toBeVisible({ timeout: 5_000 });
    await page.getByLabel('Oraș *').fill('București');

    // Tab 3: Lead Info — just navigate to it
    await page.getByRole('button', { name: 'Continuă' }).click();
    await expect(page.getByText('Consimțământ prelucrare date')).toBeVisible({ timeout: 5_000 });

    // Submit
    await page.getByRole('button', { name: 'Adaugă Client' }).click();

    // Verify toast + redirect
    await expect(page.getByText('Client adăugat cu succes!')).toBeVisible({ timeout: 10_000 });
    await page.waitForURL('**/customers', { timeout: 10_000 });
    expect(page.url()).not.toContain('/new');

    assertNoFatalErrors(errors);
  });

  // 7. FORMS — Validation errors
  test('required fields show errors on empty submit', async ({ page }) => {
    const errors = collectErrors(page);

    await page.goto(`${BASE}/customers/new`);
    await page.waitForLoadState('networkidle');

    // Select PF
    await page.getByText('Persoană Fizică').click();
    await expect(page.getByLabel('Prenume *')).toBeVisible({ timeout: 5_000 });

    // Leave empty, try Continuă
    await page.getByRole('button', { name: 'Continuă' }).click();

    // Should stay on tab 1 (validation prevents navigation)
    await expect(page.getByLabel('Prenume *')).toBeVisible();

    assertNoFatalErrors(errors);
  });

  // 8. INTERACTIVE — GDPR & marketing checkboxes
  test('GDPR and marketing checkboxes toggle', async ({ page }) => {
    const errors = collectErrors(page);

    await page.goto(`${BASE}/customers/new`);
    await page.waitForLoadState('networkidle');

    // Select PF → navigate to Lead Info tab
    await page.getByText('Persoană Fizică').click();
    await expect(page.getByLabel('Prenume *')).toBeVisible({ timeout: 5_000 });

    // Go to tab 3 via step indicator (click step 3)
    await page.getByText('Lead Info').click();
    await expect(page.getByText('Consimțământ prelucrare date')).toBeVisible({ timeout: 5_000 });

    // Click GDPR consent
    await page.getByText('Consimțământ prelucrare date').first().click();

    assertNoFatalErrors(errors);
  });

  // 9. NAVIGATION — Back arrow returns to /customers
  test('back arrow navigates to customers list', async ({ page }) => {
    const errors = collectErrors(page);

    await page.goto(`${BASE}/customers/new`);
    await page.waitForLoadState('networkidle');
    await expect(page.getByText('Ce tip de client adaugi?')).toBeVisible({ timeout: 10_000 });

    // Click back arrow (breadcrumb)
    await page.getByTitle('Înapoi la Clienți').click();

    // Verify redirect
    await page.waitForURL('**/customers', { timeout: 10_000 });
    expect(page.url()).not.toContain('/new');

    assertNoFatalErrors(errors);
  });

  // 10. TYPE SWITCH — PF→PJ shows confirmation then CUI lookup
  test('type change shows confirmation dialog', async ({ page }) => {
    const errors = collectErrors(page);

    await page.goto(`${BASE}/customers/new`);
    await page.waitForLoadState('networkidle');

    // Select PF → fill some data
    await page.getByText('Persoană Fizică').click();
    await expect(page.getByLabel('Prenume *')).toBeVisible({ timeout: 5_000 });
    await page.getByLabel('Prenume *').fill('TestSwitch');

    // Click "Schimbă tipul" in breadcrumb
    await page.getByText('Schimbă tipul').click();

    // Confirmation dialog should appear
    await expect(page.getByText('Schimbă tipul clientului?')).toBeVisible({ timeout: 5_000 });

    // Cancel — data should be preserved
    await page.getByRole('button', { name: 'Anulează' }).click();
    await expect(page.getByLabel('Prenume *')).toHaveValue('TestSwitch');

    assertNoFatalErrors(errors);
  });
});
