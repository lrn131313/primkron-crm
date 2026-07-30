/**
 * E2E — Documente: cele 7 șabloane default (Task 21).
 *
 * Acoperă:
 *   - selectorul registry-driven arată exact cele 7 tipuri default
 *   - crearea standalone (oferta, cvc_national, test_drive) montează
 *     editorul cu conținutul șablonului + chips rezolvate din date reale
 *   - cvc_cadru cu bifele „Generează și:" creează pachetul complet
 *     (3 anexe legate prin parent_contract_id)
 *   - anexa deschisă arată „Anexă la contractul" + șablonul propriu
 *   - garda de duplicat: a doua anexă de același tip pe același contract
 *     cadru → toast de eroare în română
 *
 * Precondiții de date (contul TEST_GOLD, dealership „Gold Test SRL"):
 *   - șabloanele globale seed-uite (scripts/seed-default-templates.ts)
 *   - registry document_types = cele 7 tipuri default active
 *   - cel puțin un client + o mașină cu marcă/model completate
 *
 * Idempotent la re-rulare: pachetul creează un parent NOU la fiecare
 * rulare (nu există gardă de duplicat pe contracte cadru), iar testul de
 * duplicat țintește același client, deci auto-link-ul găsește mereu
 * parent-ul proaspăt creat — care are deja anexa GDPR din pachet.
 *
 * Rulare:
 *   set -a && source .env.local && set +a && \
 *     npx playwright test tests/e2e/documente-default-templates.spec.ts
 */
import { expect, type Page, test } from '@playwright/test';

import { assertNoFatalErrors, BASE, collectErrors } from './helpers';

const GOLD_EMAIL = process.env.TEST_GOLD_EMAIL;
const GOLD_PASSWORD = process.env.TEST_GOLD_PASSWORD;

/** Etichetele registry (migration 20260611120100) — sursa selectorului. */
const TYPE_LABELS = {
  oferta: 'Ofertă Autorulat',
  cvc_cadru: 'Contract Vânzare-Cumpărare cadru',
  anexa_spec: 'Anexa 1 — Specificație autoturism',
  gdpr: 'Anexa 2 — Acord prelucrare date (GDPR)',
  pvr: 'Anexa 3 — Proces Verbal Predare-Primire',
  cvc_national: 'Contract Înstrăinare-Dobândire (național)',
  test_drive: 'Formular Test Drive',
} as const;

/** Frază distinctivă per șablon (src/templates/defaults/*) — dovada că
 * editorul a montat conținutul default, nu un body gol.
 *
 * ⚠️ Fraza trebuie să încapă pe UN SINGUR rând al documentului. Verificarea
 * citește textul editorului dintr-o bucată, fără să pună nimic între blocuri:
 * trei rânduri centrate ies lipite („CONTRACT DEÎNSTRĂINARE - DOBÂNDIREA UNUI
 * MIJLOC…"). Formularul ITL 054 potrivea până acum doar fiindcă rândurile lui
 * de titlu începeau cu spații — centrare făcută cu mâna în draft, scoasă pe
 * 30 iulie când titlul a intrat în casetă. Pe hârtie titlul e neschimbat: tot
 * trei rânduri centrate. */
const TEMPLATE_PHRASES = {
  oferta: 'Ofertă Autoturism Rulat',
  cvc_cadru: 'CONTRACT DE VÂNZARE-CUMPĂRARE A UNUI AUTOVEHICUL RULAT',
  gdpr: 'Regulamentul (UE) 2016/679',
  cvc_national: 'A UNUI MIJLOC DE TRANSPORT',
  test_drive: 'test de conducere (test drive)',
} as const;

const DOCUMENT_DETAIL_URL = /\/documente\/[0-9a-f]{8}-[0-9a-f-]{27}$/;

async function login(page: Page) {
  await page.goto(BASE);
  await page.waitForLoadState('networkidle');
  const emailInput = page.getByRole('textbox', { name: 'Email' });
  await emailInput.waitFor({ timeout: 10_000 });
  await emailInput.fill(GOLD_EMAIL!);
  await page.getByRole('textbox', { name: 'Parolă' }).fill(GOLD_PASSWORD!);
  await page.getByRole('button', { name: 'Intră în cont' }).click();
  await page.getByRole('button', { name: 'Toggle Sidebar' }).waitFor({ timeout: 25_000 });
}

/** /documente/nou → selectează tipul → tab „Părți". */
async function startDocument(page: Page, typeLabel: string) {
  await page.goto(`${BASE}/documente/nou`);
  // Heading-ul cardului (h3) — textul „Tip Document" apare și în stepper.
  await page
    .getByRole('heading', { name: 'Tip Document', level: 3 })
    .waitFor({ timeout: 15_000 });
  // Titlul cardului (h4) — eticheta tipului preselectat apare și în
  // breadcrumb-ul shell-ului, deci getByText ar fi ambiguu.
  await page.getByRole('heading', { level: 4, name: typeLabel, exact: true }).click();
  await page.getByRole('button', { name: 'Continuă', exact: true }).click();
}

/** Selectează primul client din combobox; întoarce numele afișat. */
async function pickFirstCustomer(page: Page): Promise<string> {
  const combo = page.getByRole('combobox', { name: 'Client *' });
  await combo.click();
  const option = page.getByRole('option').first();
  await option.waitFor({ timeout: 10_000 });
  await option.click();
  return (await combo.textContent())?.trim() ?? '';
}

/** Selectează un client anume prin căutarea server-side a combobox-ului. */
async function pickCustomerByName(page: Page, name: string) {
  const combo = page.getByRole('combobox', { name: 'Client *' });
  await combo.click();
  await page.getByPlaceholder('Caută client...').fill(name);
  const option = page.getByRole('option').filter({ hasText: name }).first();
  await option.waitFor({ timeout: 10_000 });
  await option.click();
}

async function pickFirstCar(page: Page) {
  const combo = page.getByRole('combobox', { name: 'Mașină' });
  await combo.click();
  const option = page.getByRole('option').first();
  await option.waitFor({ timeout: 10_000 });
  await option.click();
}

/**
 * Completează „Preț Listă (EUR) *". Obligatoriu > 0 din 2026-07-25 pentru
 * tipurile care îl TIPĂRESC (oferta / cvc_cadru / cvc_national) — altfel
 * documentul ajungea la client cu „0 EUR". Nu se aplică la test_drive.
 *
 * ⚠️ Rubrica se numea „Preț Vânzare (EUR) *" până pe 27 iulie 2026, când
 * modelul de preț a devenit „Preț listă − Discount = Preț final calculat"
 * (`4b727315`). Prețul final nu se mai tastează, deci singurul câmp de bani
 * care se completează aici e cel de listă. Testul a rămas cu numele vechi și a
 * căzut în tăcere de atunci — vezi și
 * [[feedback-hand-written-field-lists-drift]].
 */
async function fillSalePrice(page: Page, value = '21900') {
  await page.getByLabel('Preț Listă (EUR) *').fill(value);
}

/** Tab „Părți" → „Date" → submit → pagina de detaliu a documentului. */
async function submitDocument(page: Page) {
  await page.getByRole('button', { name: 'Creează Document' }).click();
  await page.waitForURL(DOCUMENT_DETAIL_URL, { timeout: 30_000 });
}

/** Deschide tab-ul „Document" și așteaptă montarea editorului Tiptap. */
async function openEditorTab(page: Page) {
  await page.getByRole('button', { name: 'Document', exact: true }).first().click();
  const editor = page.locator('.ProseMirror').first();
  await editor.waitFor({ timeout: 15_000 });
  return editor;
}

/** Chip rezolvat = textul NU e fallback-ul „[Etichetă]" (VariableChip). */
async function expectChipResolved(page: Page, table: string, field: string) {
  const chip = page
    .locator(`[data-source-table="${table}"][data-source-field="${field}"]`)
    .first();
  await expect(chip).toBeVisible({ timeout: 10_000 });
  await expect(chip).not.toHaveText(/^\[/);
}

// Testele 4→5 (pachet → gardă duplicat) împart starea creată în rulare;
// serial oprește restul lanțului dacă un pas eșuează.
test.describe.configure({ mode: 'serial' });

test.describe('Documente — șabloane default', () => {
  test.skip(!GOLD_EMAIL || !GOLD_PASSWORD, 'TEST_GOLD credentials missing in .env.local');

  // Numele clientului folosit la pachet — reutilizat de testul de duplicat
  // ca auto-link-ul să găsească exact parent-ul creat mai sus.
  let packageCustomerName = '';

  test('selectorul arată exact cele 7 tipuri default', async ({ page }) => {
    const errors = collectErrors(page);
    await login(page);

    await page.goto(`${BASE}/documente/nou`);
    await page
      .getByRole('heading', { name: 'Tip Document', level: 3 })
      .waitFor({ timeout: 15_000 });

    for (const label of Object.values(TYPE_LABELS)) {
      await expect(page.getByRole('heading', { level: 4, name: label, exact: true })).toBeVisible();
    }
    // Cardurile au titlul pe <h4> (heading level 4) — fix 7, nimic vechi.
    await expect(page.getByRole('heading', { level: 4 })).toHaveCount(7);

    assertNoFatalErrors(errors);
  });

  test('oferta — editorul montează șablonul cu chips rezolvate', async ({ page }) => {
    const errors = collectErrors(page);
    await login(page);

    await startDocument(page, TYPE_LABELS.oferta);
    await pickFirstCustomer(page);
    await pickFirstCar(page);
    await page.getByRole('button', { name: 'Continuă', exact: true }).click();
    await fillSalePrice(page);
    await submitDocument(page);

    const editor = await openEditorTab(page);
    await expect(editor).toContainText(TEMPLATE_PHRASES.oferta, { timeout: 15_000 });
    await expectChipResolved(page, 'car', 'make');
    await expectChipResolved(page, 'car', 'model');

    assertNoFatalErrors(errors);
  });

  test('cvc_national — formularul oficial se montează', async ({ page }) => {
    const errors = collectErrors(page);
    await login(page);

    await startDocument(page, TYPE_LABELS.cvc_national);
    await pickFirstCustomer(page);
    await pickFirstCar(page);
    await page.getByRole('button', { name: 'Continuă', exact: true }).click();
    await fillSalePrice(page);
    await submitDocument(page);

    const editor = await openEditorTab(page);
    await expect(editor).toContainText(TEMPLATE_PHRASES.cvc_national, { timeout: 15_000 });
    await expectChipResolved(page, 'dealership', 'company_name');

    assertNoFatalErrors(errors);
  });

  test('test_drive — dată + traseu obligatorii, șablonul se montează', async ({ page }) => {
    const errors = collectErrors(page);
    await login(page);

    await startDocument(page, TYPE_LABELS.test_drive);
    await pickFirstCustomer(page);
    await pickFirstCar(page);
    await page.getByRole('button', { name: 'Continuă', exact: true }).click();

    // DateTimePicker: deschide popover-ul, alege o zi (ora default 10:00).
    await page.getByRole('button', { name: /Selectează data și ora/ }).click();
    await page.locator('table[role="grid"] button:not([disabled])').first().click();
    await page.keyboard.press('Escape');
    await page.getByLabel('Traseu').fill('Traseu test E2E');

    await submitDocument(page);

    const editor = await openEditorTab(page);
    await expect(editor).toContainText(TEMPLATE_PHRASES.test_drive, { timeout: 15_000 });
    await expectChipResolved(page, 'car', 'make');

    assertNoFatalErrors(errors);
  });

  test('cvc_cadru cu bifele „Generează și:" — pachet cu 3 anexe legate', async ({ page }) => {
    const errors = collectErrors(page);
    await login(page);

    await startDocument(page, TYPE_LABELS.cvc_cadru);
    packageCustomerName = await pickFirstCustomer(page);
    expect(packageCustomerName).not.toBe('');
    await pickFirstCar(page);
    await page.getByRole('button', { name: 'Continuă', exact: true }).click();
    await fillSalePrice(page);

    // Bifează toate cele 3 anexe din secțiunea „Generează și:".
    await page
      .getByRole('heading', { name: 'Generează și:', level: 3 })
      .waitFor({ timeout: 10_000 });
    await page.getByText('Anexa 1 — Specificație', { exact: true }).click();
    await page.getByText('Anexa 2 — Acord GDPR', { exact: true }).click();
    await page.getByText('Anexa 3 — PV Predare-Primire', { exact: true }).click();

    await submitDocument(page);

    // Aterizăm pe PARENT — tab-ul implicit e „Document" (primul din
    // sidebar): conținutul = șablonul cvc_cadru, cu chips dealer rezolvate.
    const editor = await openEditorTab(page);
    await expect(editor).toContainText(TEMPLATE_PHRASES.cvc_cadru, { timeout: 15_000 });
    await expectChipResolved(page, 'dealership', 'company_name');

    // Tab Info listează cele 3 anexe legate.
    await page.getByRole('button', { name: 'Info', exact: true }).first().click();
    await expect(page.getByText('Anexe (3)')).toBeVisible({ timeout: 15_000 });

    // Deschide anexa GDPR din lista de anexe.
    await page
      .locator('a[href^="/documente/"]')
      .filter({ hasText: /GDPR/i })
      .first()
      .click();
    await page.waitForURL(DOCUMENT_DETAIL_URL, { timeout: 15_000 });

    // Anexa montează propriul șablon (tab implicit „Document")...
    const annexEditor = await openEditorTab(page);
    await expect(annexEditor).toContainText(TEMPLATE_PHRASES.gdpr, { timeout: 15_000 });
    // ...și e legată de contractul cadru (linia „Anexă la contractul", tab Info).
    await page.getByRole('button', { name: 'Info', exact: true }).first().click();
    await expect(page.getByText('Anexă la contractul')).toBeVisible({ timeout: 15_000 });

    assertNoFatalErrors(errors);
  });

  /**
   * A doua anexă GDPR pentru un client ale cărui contracte cadru au deja una.
   *
   * Purtarea s-a schimbat de două ori, și testul rămăsese la prima:
   *
   *   1. 25 iul — mesaj de eroare „Există deja o anexă de acest tip";
   *   2. 25 iul, mai târziu — mesajul spunea CARE document și avea „Deschide";
   *   3. 28 iul (cuplarea anexă ↔ contract) — **o fereastră de alegere**, „La
   *      ce contract se atașează?", care le înșiră pe TOATE și scrie lângă
   *      fiecare de ce nu se poate: „Are deja «Anexa 2 …» — locul e ocupat."
   *
   * A treia e mai bună decât ce cerea testul: omul de la birou vede toate
   * contractele clientului, nu doar unul. Testul verifică acum purtarea reală —
   * fereastra apare, toate rândurile sunt ocupate, niciunul nu se poate alege,
   * iar documentul NU se creează.
   *
   * ⚠️ Testul depinde de starea bazei: dacă acel client are vreun contract
   * cadru FĂRĂ anexă GDPR, potrivirea găsește un loc liber și atașează acolo,
   * pe bună dreptate. S-a întâmplat pe 30 iulie, cu un contract rămas din
   * 25 iulie.
   */
  test('a doua anexă GDPR — fereastra de alegere arată toate locurile ocupate', async ({
    page,
  }) => {
    await login(page);

    // Același client ca la pachet: contractul proaspăt creat ARE deja anexa
    // GDPR, deci locul lui e ocupat.
    await startDocument(page, TYPE_LABELS.gdpr);
    await pickCustomerByName(page, packageCustomerName);
    await page.getByRole('button', { name: 'Continuă', exact: true }).click();
    await page.getByRole('button', { name: 'Creează Document' }).click();

    const fereastra = page.getByRole('alertdialog', { name: 'La ce contract se atașează?' });
    await expect(fereastra).toBeVisible({ timeout: 15_000 });
    // Fiecare contract al clientului e enumerat cu motivul, și niciunul nu se
    // poate alege.
    const ocupate = fereastra.getByText(/locul e ocupat/);
    expect(await ocupate.count()).toBeGreaterThan(0);
    await expect(fereastra.getByRole('button', { name: 'Atașează' })).toBeDisabled();
    // Rămânem pe formular — nu s-a creat nimic.
    await expect(page).toHaveURL(/\/documente\/nou/);
  });
});
