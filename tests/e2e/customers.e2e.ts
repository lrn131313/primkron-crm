/**
 * E2E Tests — Customer Form
 *
 * Targets the real Romanian routes (`/clienti/nou`, `/clienti/:id/editare`)
 * and tab labels (Contact, Documente, Marketing). Focused on protecting the
 * staff-polish refactor's regression surfaces:
 *
 * - F5 — RHF `isDirty` Proxy subscription (beforeunload + close guard)
 * - F2 — CnpField clears derived birth date on any non-valid CNP
 * - A3 — `<CnpField>` derived status via useMemo over useWatch
 * - Submit happy path through the 3-tab FSM + duplicate dialog handling
 */
import { expect, test } from '@playwright/test';

import { assertNoFatalErrors, collectErrors } from './helpers';

const BASE = 'http://localhost:8080';

/**
 * Known PF test customer kept intentionally in the dev DB. Referenced by
 * the edit-mode dirty-close test. If you delete it, that test will fail
 * with a clear 'Clientul nu a fost găsit' landing and you'll need to
 * update this UUID or recreate the customer.
 */
const PF_FIXTURE_ID = '2fd5edd6-b8f8-4f53-8422-ffc6595dd07f';

/** A CNP with a valid checksum — 1985-06-12, used for birth-date derivation. */
const VALID_CNP = '1850612123458';
/** Same date prefix, wrong checksum — fails the strict CNP check. */
const INVALID_CNP = '1850612123457';

test.describe('Customer Form — Full E2E', () => {
  test('pre-step renders with PF/PJ cards and PF leads to form', async ({ page }) => {
    const errors = collectErrors(page);

    await page.goto(`${BASE}/clienti/nou`);
    await page.waitForLoadState('networkidle');

    await expect(page.getByRole('heading', { name: 'Ce tip de client adaugi?' })).toBeVisible({
      timeout: 10_000,
    });
    await expect(page.getByRole('button', { name: /Persoană Fizică/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Persoană Juridică/ })).toBeVisible();

    await page.getByRole('button', { name: /Persoană Fizică/ }).click();

    // Tab 1 (Contact) — Prenume field visible, URL carries type param
    await expect(page.getByRole('textbox', { name: 'Prenume *' })).toBeVisible({
      timeout: 5_000,
    });
    expect(page.url()).toContain('type=individual');

    assertNoFatalErrors(errors);
  });

  test('PF submit end-to-end navigates to customer detail page', async ({ page }) => {
    const errors = collectErrors(page);
    // Timestamp-suffixed phone makes the field unique enough to usually
    // skip the duplicate dialog, but we still handle it if it appears.
    const ts = Date.now().toString().slice(-6);
    const phone = `0799${ts}`;

    await page.goto(`${BASE}/clienti/nou`);
    await page.waitForLoadState('networkidle');
    await page.getByRole('button', { name: /Persoană Fizică/ }).click();
    await expect(page.getByRole('textbox', { name: 'Prenume *' })).toBeVisible({
      timeout: 5_000,
    });

    // Contact tab
    await page.getByRole('textbox', { name: 'Prenume *' }).fill(`E2E${ts}`);
    await page.getByRole('textbox', { name: 'Nume *', exact: true }).fill('PlaywrightRun');
    await page.getByRole('textbox', { name: 'Email *' }).fill(`e2e-${ts}@test.local`);
    await page.getByRole('textbox', { name: 'Telefon *' }).fill(phone);
    await page.getByRole('textbox', { name: 'Oraș *' }).fill('Cluj-Napoca');

    // Județ combobox
    await page.getByRole('combobox', { name: 'Județ *' }).click();
    await page.getByRole('option', { name: 'Cluj', exact: true }).click();

    // GDPR consent
    await page.getByRole('checkbox', { name: /Consimțământ prelucrare date/ }).click();

    // Contact → Documente
    await page.getByRole('button', { name: 'Continuă' }).click();
    await expect(page.getByText('Date de Identificare')).toBeVisible({ timeout: 5_000 });

    // Documente → Marketing (no CNP needed; the field is optional)
    await page.getByRole('button', { name: 'Continuă' }).click();
    await expect(page.getByText('Preferințe Marketing')).toBeVisible({ timeout: 5_000 });

    // Submit
    await page.getByRole('button', { name: 'Adaugă Client' }).click();

    // If blur-time duplicate check or submit-time dedupe found a match,
    // the "Posibile duplicate gasite" dialog appears — bypass with
    // "Creeaza oricum".
    const dupDialog = page.getByRole('alertdialog', { name: /Posibile duplicate/ });
    if (await dupDialog.isVisible().catch(() => false)) {
      await page.getByRole('button', { name: 'Creeaza oricum' }).click();
    }

    // Expect to land on customer detail page under /clienti/:id
    await page.waitForURL(/\/clienti\/[0-9a-f-]{36}/, { timeout: 10_000 });
    expect(page.url()).toMatch(/\/clienti\/[0-9a-f-]{36}/);

    assertNoFatalErrors(errors);
  });

  test('edit mode warns on dirty close (F5 guard)', async ({ page }) => {
    const errors = collectErrors(page);

    await page.goto(`${BASE}/clienti/${PF_FIXTURE_ID}/editare`);
    await page.waitForLoadState('networkidle');

    // Wait for Contact tab to render with its form
    const firstName = page.getByRole('textbox', { name: 'Prenume *' });
    await expect(firstName).toBeVisible({ timeout: 10_000 });

    // Dirty the form — append a single char to Prenume
    await firstName.click();
    await page.keyboard.press('End');
    await page.keyboard.press('X');

    // Trigger close via the "Anulează" button in the footer action bar
    await page.getByRole('button', { name: 'Anulează' }).click();

    // Guard dialog must appear — this is the F5 regression surface
    const closeDialog = page.getByRole('alertdialog', { name: /Închizi formularul/ });
    await expect(closeDialog).toBeVisible({ timeout: 5_000 });
    await expect(page.getByText(/nu au fost salvate/)).toBeVisible();

    // Click "Continuă editarea" — user stays on the edit page
    await page.getByRole('button', { name: 'Continuă editarea' }).click();
    await expect(closeDialog).not.toBeVisible({ timeout: 5_000 });
    expect(page.url()).toContain('/editare');

    assertNoFatalErrors(errors);
  });

  test('CNP derives birth date and clears it on invalid edit (F2 guard)', async ({ page }) => {
    const errors = collectErrors(page);

    await page.goto(`${BASE}/clienti/nou`);
    await page.waitForLoadState('networkidle');
    await page.getByRole('button', { name: /Persoană Fizică/ }).click();
    await expect(page.getByRole('textbox', { name: 'Prenume *' })).toBeVisible({
      timeout: 5_000,
    });

    // Navigate Contact → Documente. Required contact fields must be filled
    // first, otherwise the tab FSM blocks navigation.
    await page.getByRole('textbox', { name: 'Prenume *' }).fill('E2E-CNP');
    await page.getByRole('textbox', { name: 'Nume *', exact: true }).fill('Test');
    await page.getByRole('textbox', { name: 'Email *' }).fill('e2e-cnp@test.local');
    await page.getByRole('textbox', { name: 'Telefon *' }).fill('0799111222');
    await page.getByRole('textbox', { name: 'Oraș *' }).fill('Cluj-Napoca');
    await page.getByRole('combobox', { name: 'Județ *' }).click();
    await page.getByRole('option', { name: 'Cluj', exact: true }).click();

    await page.getByRole('button', { name: 'Continuă' }).click();
    await expect(page.getByText('Date de Identificare')).toBeVisible({ timeout: 5_000 });

    // Fill CNP one char at a time so RHF's onChange fires per-keystroke.
    // Playwright's `.fill()` sets value directly and bypasses React synthetic
    // events, which is why we use pressSequentially here.
    const cnp = page.getByRole('textbox', { name: 'CNP' });
    await cnp.click();
    await cnp.pressSequentially(VALID_CNP);

    // Birth date button should now display the derived value
    const birthDateButton = page.getByRole('button', {
      name: /12 iunie 1985|iunie 1985/,
    });
    await expect(birthDateButton).toBeVisible({ timeout: 3_000 });

    // Mutate the CNP to a 13-char INVALID value — birth date must clear
    await cnp.click();
    await page.keyboard.press('End');
    await page.keyboard.press('Backspace');
    await page.keyboard.press('7'); // 458 → 457, fails checksum

    // Placeholder label reappears once the derived field is cleared
    await expect(page.getByRole('button', { name: 'Selectează data' })).toBeVisible({
      timeout: 3_000,
    });

    assertNoFatalErrors(errors);
  });
});
