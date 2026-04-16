/**
 * Round 8 — Task form stepper parity + Recurență removal.
 * Verifies:
 *  - /sarcini/nou shows exactly 2 stepper circles (Detalii, Legături)
 *  - labels are single-line (no sublabel)
 *  - no 'Recurență' tab or label anywhere
 *  - stepper outer container has no 'overflow-x-auto'
 *  - connector div has no 'min-w-[24px]' class
 *  - On step 2 (tab=legaturi), submit button reads "Adaugă Task" (create) or "Salvează" (edit)
 *  - On step 2, Înapoi button is visible
 *  - /sarcini/<id>/editare loads without errors
 *  - /sarcini/<id> (info) has no Recurență DetailRow
 *  - zero console errors across all three views
 */
import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const BASE = 'http://localhost:8080';

function collectErrors(page: import('@playwright/test').Page) {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(`[pageerror] ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`[console.error] ${msg.text()}`);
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

const SHOT_DIR = '/tmp/round8-task-form';

test.beforeAll(() => {
  fs.mkdirSync(SHOT_DIR, { recursive: true });
});

test.describe('Round 8 — Task form', () => {
  test('create step 1: /sarcini/nou — 2-step stepper, single-line labels, no Recurență', async ({
    page,
  }) => {
    const errors = collectErrors(page);

    await page.goto(`${BASE}/sarcini/nou`);
    await page.waitForLoadState('networkidle');

    await expect(page.getByText('Adaugă Task Nou')).toBeVisible({ timeout: 10000 });

    await page.screenshot({ path: path.join(SHOT_DIR, 'new-step1.png'), fullPage: true });

    const html = await page.content();
    expect(html).not.toContain('Recurență');
    expect(html).not.toContain('recurenta');
    expect(html).not.toContain('și asignare');
    expect(html).not.toContain('client și mașină');
    expect(html).not.toContain('opțional');

    // 2 step labels visible
    await expect(page.getByText('Detalii', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('Legături', { exact: true }).first()).toBeVisible();

    // Stepper outer container should NOT have overflow-x-auto / scrollbar-primary
    const hasOverflowX = await page.evaluate(() => {
      const tabs = document.querySelector('[data-radix-collection-item], [role="tablist"]');
      // Find the stepper container: flex items-start justify-between
      const container = document.querySelector('.flex.items-start.justify-between');
      if (!container) return null;
      return {
        classList: Array.from(container.classList),
      };
    });
    expect(hasOverflowX).not.toBeNull();
    expect(hasOverflowX!.classList).not.toContain('overflow-x-auto');
    expect(hasOverflowX!.classList).not.toContain('scrollbar-primary');

    // Connector between step 1 and step 2 — should NOT have min-w-[24px]
    const connector = await page.evaluate(() => {
      // Connector: div with class "flex-1 h-px mt-4 mx-3"
      const divs = Array.from(document.querySelectorAll('div.flex-1.h-px'));
      return divs.map((d) => Array.from(d.classList));
    });
    expect(connector.length).toBeGreaterThanOrEqual(1);
    for (const cls of connector) {
      expect(cls).not.toContain('min-w-[24px]');
    }

    // Continuă button present on step 1
    await expect(page.getByRole('button', { name: 'Continuă' })).toBeVisible();
    // URL reflects active tab
    expect(page.url()).toContain('tab=detalii');

    const fatal = fatalErrors(errors);
    expect(fatal, `JS errors on /sarcini/nou:\n${fatal.join('\n')}`).toHaveLength(0);
  });

  test('create step 2: /sarcini/nou?tab=legaturi — submit button says "Adaugă Task"', async ({
    page,
  }) => {
    const errors = collectErrors(page);

    await page.goto(`${BASE}/sarcini/nou?tab=legaturi`);
    await page.waitForLoadState('networkidle');
    await expect(page.getByText('Adaugă Task Nou')).toBeVisible({ timeout: 10000 });
    await page.screenshot({ path: path.join(SHOT_DIR, 'new-step2.png'), fullPage: true });

    // Submit button
    await expect(page.getByRole('button', { name: 'Adaugă Task' })).toBeVisible();
    // Back button
    await expect(page.getByRole('button', { name: 'Înapoi' })).toBeVisible();
    // Continuă should NOT be visible (we're on the last tab)
    await expect(page.getByRole('button', { name: 'Continuă' })).not.toBeVisible();

    const html = await page.content();
    expect(html).not.toContain('Recurență');
    expect(html).not.toContain('recurenta');

    const fatal = fatalErrors(errors);
    expect(fatal, `JS errors on step 2:\n${fatal.join('\n')}`).toHaveLength(0);
  });

  test('edit + info: existing task editare + info — no Recurență UI', async ({ page }) => {
    const errors = collectErrors(page);

    // Use any existing task id from the currently-logged-in dealership.
    await page.goto(`${BASE}/sarcini`);
    await page.waitForLoadState('networkidle');

    // Known task id from this dealership (visible on /sarcini after login).
    const id = '4a48009c-4ab2-4143-8319-53e7ea013080';

    // --- INFO PAGE ---
    await page.goto(`${BASE}/sarcini/${id}`);
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: path.join(SHOT_DIR, 'info-detail.png'), fullPage: true });
    const infoHtml = await page.content();
    expect(infoHtml).not.toContain('Recurență');

    // --- EDITARE PAGE ---
    await page.goto(`${BASE}/sarcini/${id}/editare`);
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: path.join(SHOT_DIR, 'edit-step1.png'), fullPage: true });
    const editHtml = await page.content();
    expect(editHtml).not.toContain('Recurență');
    expect(editHtml).not.toContain('recurenta');
    expect(editHtml).not.toContain('Fără recurență');
    expect(editHtml).not.toContain('și asignare');
    expect(editHtml).not.toContain('client și mașină');

    // Edit: navigate to tab=legaturi for submit button "Salvează"
    await page.goto(`${BASE}/sarcini/${id}/editare?tab=legaturi`);
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: path.join(SHOT_DIR, 'edit-step2.png'), fullPage: true });
    await expect(page.getByRole('button', { name: 'Salvează' })).toBeVisible();

    const fatal = fatalErrors(errors);
    expect(fatal, `JS errors on edit/info:\n${fatal.join('\n')}`).toHaveLength(0);
  });
});
