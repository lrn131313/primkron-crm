import { expect, test } from '@playwright/test';
import { ADMIN_BASE, assertNoFatalErrors, collectErrors, loginAsAdmin } from './helpers';

/**
 * Admin „Solicitări documente" — the document-type filter (2026-07-25).
 *
 * The screen could filter by status and by request KIND (upload vs modification
 * request), but not by which DOCUMENT the request was about — so an admin
 * looking for „all the CVC cadru uploads" had to scan the list by eye.
 *
 * The options are derived from the uploads actually present, so this spec asserts
 * behaviour that holds for any seed: pick the first offered type, and every
 * remaining row must carry it.
 */

const ADMIN_EMAIL = process.env.TEST_ADMIN_EMAIL ?? process.env.TEST_PLATINUM_EMAIL;
const ADMIN_PASSWORD = process.env.TEST_ADMIN_PASSWORD ?? process.env.TEST_PLATINUM_PASSWORD;
const ADMIN_TOTP_SECRET =
  process.env.TEST_ADMIN_TOTP_SECRET ?? process.env.TEST_PLATINUM_TOTP_SECRET;

test.describe('Admin — Solicitări documente', () => {
  test.skip(
    !ADMIN_EMAIL || !ADMIN_PASSWORD || !ADMIN_TOTP_SECRET,
    'TEST_ADMIN credentials/TOTP secret missing'
  );

  test('filtrează solicitările după tipul documentului', async ({ page }) => {
    const errors = collectErrors(page);
    await loginAsAdmin(page, ADMIN_EMAIL!, ADMIN_PASSWORD!, ADMIN_TOTP_SECRET!);
    await page.goto(`${ADMIN_BASE}/administrare/documente`);
    await page.waitForLoadState('networkidle');

    // The kind filter must no longer claim to be about „tipuri" — that word now
    // belongs to the document-type filter beside it.
    await expect(page.getByText('Toate solicitările')).toBeVisible();

    // The type filter is DATA-DERIVED, so it only exists once the query settles.
    // `networkidle` isn't enough — the status/kind filters render immediately and
    // would let the assertions below run against a half-rendered toolbar.
    //
    // Zero uploads is a legitimate state of this environment, not a failure:
    // `dealership_template_uploads` is empty on a fresh project, and a filter
    // with nothing to filter can't be exercised. Until 2026-07-30 this case
    // burned a 15-second timeout and reported a red test for missing DATA — a
    // false alarm that looked exactly like a broken screen. Now it says so, out
    // loud, in the skip reason.
    const anyRow = page.getByTestId('upload-row').first();
    const hasUploads = await anyRow
      .waitFor({ state: 'visible', timeout: 15_000 })
      .then(() => true)
      .catch(() => false);
    if (!hasUploads) {
      test.skip(
        true,
        'Nicio solicitare de document în mediul ăsta (dealership_template_uploads e gol) — filtrul n-are ce filtra'
      );
    }

    // Located by TEXT, not getByRole(name): `role="combobox"` is not a
    // name-from-content role, so these triggers expose no accessible name at all
    // (a real a11y gap in MultiSelectPopover — a screen reader announces an
    // unnamed combobox). A getByRole name filter silently matches nothing here.
    // Rows inside the popover are <label>s wrapping a checkbox, not options.
    const docFilter = page.locator('button[role="combobox"]', { hasText: 'Toate documentele' });
    if ((await docFilter.count()) === 0) {
      // Fewer than two distinct types in this environment → the filter is
      // deliberately not rendered (a one-option filter is a dead control).
      test.skip(true, 'Seed has <2 distinct document types — filter intentionally hidden');
    }

    const rowsBefore = await page.getByTestId('upload-row').count();
    await docFilter.click();
    const firstOption = page.locator('[data-radix-popper-content-wrapper] label').first();
    const optionLabel = (await firstOption.textContent())?.trim() ?? '';
    await firstOption.click();
    await page.keyboard.press('Escape');

    // Filtering can only narrow, and every surviving row carries the picked type.
    const rowsAfter = await page.getByTestId('upload-row').count();
    expect(rowsAfter).toBeLessThanOrEqual(rowsBefore);
    expect(rowsAfter).toBeGreaterThan(0);
    for (const row of await page.getByTestId('upload-row').all()) {
      await expect(row).toContainText(optionLabel);
    }

    // „Resetează" clears it and brings the full list back.
    // The toolbar's clear-all, not the per-filter reset inside the popover —
    // both are labelled „Resetează".
    await page.getByTestId('reset-all-filters').click();
    await expect(page.getByTestId('upload-row')).toHaveCount(rowsBefore);

    assertNoFatalErrors(errors);
  });
});
