/**
 * Seeds the `QA-` fixture matrix: customers and cars that are DELIBERATELY a mix
 * of complete and incomplete, plus a sale and a document package to exercise the
 * flows that need pre-existing state.
 *
 * Why a matrix and not "everything filled in": the guards this project added in
 * 2026-07 only fire on incomplete data — the hand-fill blanks in the buyer block
 * („CNP: ________"), the pre-generation completeness gate, and „Nu se aplică" for
 * structurally inapplicable car fields. A fully-populated seed exercises the
 * happy path and nothing else. The complete rows are the control group.
 *
 * ADDITIVE BY CONSTRUCTION. Every write is keyed on a `QA-`/`qa-` natural key
 * scoped to one dealership, so no pre-existing row can be updated or deleted —
 * the e2e suite depends on the current seeds (the package customer in
 * documente-default-templates, the tier accounts in plan-gating) and replacing
 * them would take the suite red.
 *
 * Idempotent: re-running updates the QA rows in place rather than duplicating.
 *
 * Usage:
 *   source .env.local && npx tsx scripts/seed-qa-fixtures.ts
 *   npx tsx scripts/seed-qa-fixtures.ts --dry-run            # plan only, no DB
 *   ... --dealership-name "Test Dealership SRL"              # default: Gold Test SRL
 *   ... --purge                                              # delete the QA rows again
 *
 * Relative imports only — scripts run under tsx, outside Vite.
 */
import { createClient } from '@supabase/supabase-js';
import { generateHTML } from '@tiptap/html';
import { buildEditorExtensions } from '../src/components/contracts/document-editor/editorExtensions';
import { freezeChips } from '../src/components/contracts/document-editor/freezeChips';
import { DEFAULT_TEMPLATES } from '../src/templates/defaults/index';

// ── CLI ────────────────────────────────────────────────────────────────
const argv = process.argv.slice(2);
const dryRun = argv.includes('--dry-run');
const purge = argv.includes('--purge');
const argValue = (flag: string): string | undefined => {
  const i = argv.indexOf(flag);
  return i === -1 ? undefined : argv[i + 1];
};
const dealershipName = argValue('--dealership-name') ?? 'Gold Test SRL';

// ── Fixture definitions ────────────────────────────────────────────────
// `note` is the scenario each row exists to prove. Keep it accurate — it is the
// only thing that explains why a fixture is missing a field on purpose.

interface CustomerFixture {
  email: string;
  note: string;
  row: Record<string, unknown>;
}

/** `chk_gdpr_consent_date` requires a date whenever consent is true. */
const GDPR_CONSENT = { gdpr_consent: true, gdpr_consent_date: '2026-01-15' };

const ADDRESS_FULL = {
  street: 'str. Lalelelor',
  street_number: '12',
  building: 'A2',
  staircase: '1',
  floor: '3',
  apartment: '14',
  city: 'Cluj-Napoca',
  county: 'Cluj',
  postal_code: '400117',
};

const CUSTOMERS: CustomerFixture[] = [
  {
    email: 'qa-pf-complet@primkron-test.local',
    note: 'PF complet — control: documentul iese fără niciun blanc, poarta tace',
    row: {
      customer_type: 'individual',
      first_name: 'Andrei',
      last_name: 'Complet',
      phone: '+40 700 000 001',
      cnp: '1900101123456',
      id_series: 'CJ',
      id_number: '100001',
      id_issued_by: 'SPCLEP Cluj',
      ...ADDRESS_FULL,
      ...GDPR_CONSENT,
    },
  },
  {
    email: 'qa-pf-fara-cnp@primkron-test.local',
    note: 'PF fără CNP — „CNP: ________" + poarta listează „lipsește: CNP"',
    row: {
      customer_type: 'individual',
      first_name: 'Bianca',
      last_name: 'FaraCnp',
      phone: '+40 700 000 002',
      cnp: null,
      id_series: 'CJ',
      id_number: '100002',
      ...ADDRESS_FULL,
      ...GDPR_CONSENT,
    },
  },
  {
    email: 'qa-pf-fara-ci@primkron-test.local',
    note: 'PF fără C.I. și fără domiciliu — blancul NElipit de etichetă („C.I.: seria ___ nr. ___")',
    row: {
      customer_type: 'individual',
      first_name: 'Cristian',
      last_name: 'FaraCi',
      phone: '+40 700 000 003',
      cnp: '1900303123456',
      id_series: null,
      id_number: null,
      id_issued_by: null,
      street: null,
      street_number: null,
      building: null,
      staircase: null,
      floor: null,
      apartment: null,
      city: 'Cluj-Napoca', // NOT NULL in schema — the address still resolves to the locality
      county: null,
      postal_code: null,
      ...GDPR_CONSENT,
    },
  },
  {
    email: 'qa-pj-complet@primkron-test.local',
    note: 'PJ complet — control pentru blocul „reprezentată prin …, în calitate de …"',
    row: {
      customer_type: 'business',
      company_name: 'QA Complet Auto SRL',
      first_name: 'Dan',
      last_name: 'Reprezentant',
      phone: '+40 700 000 004',
      cui: 'RO40000001',
      reg_commerce: 'J12/1000/2020',
      representative_first_name: 'Dan',
      representative_last_name: 'Reprezentant',
      representative_position: 'Administrator',
      representative_cnp: '1900404123456',
      representative_id_series: 'CJ',
      representative_id_number: '100004',
      ...ADDRESS_FULL,
      ...GDPR_CONSENT,
    },
  },
  {
    email: 'qa-pj-incomplet@primkron-test.local',
    note: 'PJ fără Nr. Reg. Com. și fără reprezentant — „reprezentant: ________"',
    row: {
      customer_type: 'business',
      company_name: 'QA Incomplet Auto SRL',
      phone: '+40 700 000 005',
      cui: 'RO40000002',
      reg_commerce: null,
      representative_first_name: null,
      representative_last_name: null,
      representative_position: null,
      city: 'Cluj-Napoca',
      ...GDPR_CONSENT,
    },
  },
];

interface CarFixture {
  stock_number: string;
  note: string;
  row: Record<string, unknown>;
}

const CARS: CarFixture[] = [
  {
    stock_number: 'QA-CAR-DIESEL-FULL',
    note: 'Diesel complet — fără liniuțe în document; „Baterie" ascunsă în formular',
    row: {
      vin: 'QA0000000DIESELFU',
      year: 2021,
      make: 'Skoda',
      model: 'Octavia',
      trim: 'Style',
      vehicle_condition: 'used',
      fuel_type: 'Diesel',
      engine: '2.0 TDI',
      engine_serial: 'QA-DIESEL-ENG-01',
      engine_capacity_cc: 1968,
      battery: null,
      horsepower: 150,
      mileage: 62000,
      transmission: 'automatic',
      drivetrain: 'fwd',
      body_type: 'Break',
      color_exterior: 'Gri Quartz',
      color_type: 'Metalizat',
      doors: 5,
      seats: 5,
      emission_standard: 'Euro 6d',
      co2_emissions: 118,
      first_registration_date: '2021-04-12',
      registration_number: 'CJ01QAD',
      civ_series: 'K123456',
      num_keys: 2,
      list_price: 18500,
      price_ron: 97_000,
      invoice_date: '2026-05-14',
      status: 'available',
    },
  },
  {
    stock_number: 'QA-CAR-ELECTRIC',
    note: 'Electric pur — capacitate ascunsă în formular, „Nu se aplică" în document',
    row: {
      vin: 'QA0000000ELECTRIC',
      year: 2023,
      make: 'Tesla',
      model: 'Model 3',
      trim: 'Standard Range',
      vehicle_condition: 'used',
      fuel_type: 'Electric',
      engine: 'Motor electric',
      engine_serial: 'QA-EV-ENG-01',
      engine_capacity_cc: null,
      battery: 'LFP 60 kWh',
      horsepower: 283,
      mileage: 21000,
      transmission: 'automatic',
      drivetrain: 'rwd',
      body_type: 'Sedan',
      color_exterior: 'Alb Perlat',
      doors: 4,
      seats: 5,
      first_registration_date: '2023-02-01',
      list_price: 29900,
      price_ron: 156_700,
      invoice_date: '2026-06-02',
      status: 'available',
    },
  },
  {
    stock_number: 'QA-CAR-HIBRID',
    note: 'Hibrid — formularul cere AMBELE (are și motor termic, și baterie)',
    row: {
      vin: 'QA00000000HIBRID1',
      year: 2022,
      make: 'Toyota',
      model: 'Corolla',
      vehicle_condition: 'used',
      fuel_type: 'Hybrid',
      engine: '1.8 Hybrid',
      engine_capacity_cc: 1798,
      battery: 'NiMH 1.3 kWh',
      horsepower: 122,
      mileage: 38000,
      transmission: 'automatic',
      body_type: 'Hatchback',
      color_exterior: 'Roșu Emotion',
      first_registration_date: '2022-06-20',
      list_price: 21500,
      price_ron: 112_700,
      invoice_date: '2026-04-21',
      status: 'available',
    },
  },
  {
    stock_number: 'QA-CAR-HIDROGEN',
    note: 'Combustibil nerecunoscut — nu se ascunde nimic, nu se afirmă nimic',
    row: {
      vin: 'QA000000HIDROGEN1',
      year: 2022,
      make: 'Toyota',
      model: 'Mirai',
      vehicle_condition: 'used',
      fuel_type: 'Hidrogen',
      engine: 'Pilă de combustie',
      engine_capacity_cc: null,
      battery: null,
      mileage: 15000,
      body_type: 'Sedan',
      list_price: 34000,
      price_ron: 178_200,
      invoice_date: '2026-03-08',
      status: 'available',
    },
  },
  {
    stock_number: 'QA-CAR-MINIMA',
    note: 'Doar câmpurile obligatorii — poarta de completitudine enumeră tot ce lipsește',
    row: {
      vin: 'QA0000000MINIMA01',
      year: 2019,
      make: 'Dacia',
      model: 'Logan',
      vehicle_condition: 'used',
      // „Minim" înseamnă acum minimul pe care-l cere BAZA, nu zero. Cele trei
      // câmpuri de mai jos sunt obligatorii pentru rândurile noi din `cars`
      // (preţurile de pe 4 aug, data de achiziţie de pe 18 aug). Restul rămân
      // goale ANUME — poarta de completitudine trebuie să aibă ce enumera.
      list_price: 6_900,
      price_ron: 36_200,
      invoice_date: '2026-02-17',
      status: 'available',
    },
  },
];

// ── Plan output (dry-run prints exactly this) ──────────────────────────
const plan = [
  ...CUSTOMERS.map((c) => `customer ${c.email} — ${c.note}`),
  ...CARS.map((c) => `car      ${c.stock_number} — ${c.note}`),
  'sale     QA-PF-complet × QA-CAR-DIESEL-FULL, cu contract cvc_cadru GENERAT (chips înghețate) — sincronizare vânzare→PDF',
  'package  cvc_cadru + anexă GDPR pe QA-PJ-complet — calea „anexă duplicată → Deschide"',
  'draft    QA-DOC-PF-FARA-CI / QA-DOC-PJ-INCOMPLET / QA-DOC-MASINA-MINIMA — ciorne pentru blancuri + poarta de completitudine',
];

if (dryRun) {
  console.log(`[dry-run] dealership: ${dealershipName}`);
  for (const line of plan) console.log(`[dry-run] ${line}`);
  console.log(`[dry-run] ${plan.length} fixtures — no DB writes.`);
  process.exit(0);
}

// ── DB ─────────────────────────────────────────────────────────────────
const url = process.env.VITE_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) {
  console.error(
    'Missing env vars. Need VITE_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY — run `source .env.local` first.'
  );
  process.exit(2);
}
const db = createClient(url, serviceKey);

const { data: dealership, error: dealershipError } = await db
  .from('dealerships')
  .select('id, company_name')
  .eq('company_name', dealershipName)
  .maybeSingle();
if (dealershipError) throw dealershipError;
if (!dealership) {
  console.error(`Dealership „${dealershipName}" not found.`);
  process.exit(2);
}
const dealershipId = dealership.id as string;
console.log(`Dealership: ${dealership.company_name} (${dealershipId})`);

// A sale needs an agent from THIS dealership — enforced by a trigger, not just
// a foreign key („agent_id <NULL> nu aparține dealership-ului …").
const { data: agent, error: agentError } = await db
  .from('profiles')
  .select('id, full_name')
  .eq('dealership_id', dealershipId)
  .limit(1)
  .maybeSingle();
if (agentError) throw agentError;
if (!agent) {
  console.error(`Dealership „${dealershipName}" has no profile to act as the sale's agent.`);
  process.exit(2);
}
const agentId = agent.id as string;

const QA_EMAILS = CUSTOMERS.map((c) => c.email);
const QA_STOCKS = CARS.map((c) => c.stock_number);

// ── Purge (reverse order of dependencies) ──────────────────────────────
if (purge) {
  const { data: qaCustomers } = await db
    .from('customers')
    .select('id')
    .eq('dealership_id', dealershipId)
    .in('email', QA_EMAILS);
  const customerIds = (qaCustomers ?? []).map((c) => c.id as string);

  if (customerIds.length > 0) {
    // Contracts and sales hang off the QA customers — remove them first so the
    // customer delete cannot be blocked by a reference.
    await db
      .from('contracts')
      .delete()
      .eq('dealership_id', dealershipId)
      .in('customer_id', customerIds);
    await db
      .from('sales')
      .delete()
      .eq('dealership_id', dealershipId)
      .in('customer_id', customerIds);
    await db.from('customers').delete().eq('dealership_id', dealershipId).in('id', customerIds);
  }
  await db.from('cars').delete().eq('dealership_id', dealershipId).in('stock_number', QA_STOCKS);
  console.log(
    `Purged QA fixtures (${customerIds.length} customers, ${QA_STOCKS.length} car keys).`
  );
  process.exit(0);
}

/** Insert-or-update keyed on a natural key, scoped to this dealership. */
async function upsertBy<T extends Record<string, unknown>>(
  table: string,
  keyColumn: string,
  keyValue: string,
  row: T
): Promise<string> {
  const { data: existing, error: selectError } = await db
    .from(table)
    .select('id')
    .eq('dealership_id', dealershipId)
    .eq(keyColumn, keyValue)
    .maybeSingle();
  if (selectError) throw selectError;

  if (existing) {
    const { error } = await db.from(table).update(row).eq('id', existing.id);
    if (error) throw error;
    return existing.id as string;
  }
  const { data, error } = await db
    .from(table)
    .insert({ ...row, dealership_id: dealershipId, [keyColumn]: keyValue })
    .select('id')
    .single();
  if (error) throw error;
  return data.id as string;
}

const customerIds = new Map<string, string>();
for (const fixture of CUSTOMERS) {
  const id = await upsertBy('customers', 'email', fixture.email, fixture.row);
  customerIds.set(fixture.email, id);
  console.log(`  customer ${fixture.email} → ${id}`);
}

const carIds = new Map<string, string>();
for (const fixture of CARS) {
  const id = await upsertBy('cars', 'stock_number', fixture.stock_number, fixture.row);
  carIds.set(fixture.stock_number, id);
  console.log(`  car      ${fixture.stock_number} → ${id}`);
}

// ── Sale + GENERATED contract ──────────────────────────────────────────
// The reason this fixture exists: the sale→contract sync only touches contracts
// in generated/trimis/signed, and no such pair existed anywhere, so the
// „does the PDF refresh after a sync?" fix could not be exercised through the UI.

const SALE_PRICE = 18500;
const saleCustomerId = customerIds.get('qa-pf-complet@primkron-test.local')!;
const saleCarId = carIds.get('QA-CAR-DIESEL-FULL')!;

const cadruTemplate = DEFAULT_TEMPLATES.find((t) => t.documentType === 'cvc_cadru');
if (!cadruTemplate) throw new Error('cvc_cadru default template missing');

/**
 * Minimal resolver over the fixture's own data. Fields it does not know resolve
 * to null and freeze as „—", which is exactly what a real half-filled document
 * looks like — the point of the fixture.
 */
const fixtureResolver = (table: string, field: string): string | null => {
  const map: Record<string, string> = {
    'customer.full_name': 'Andrei Complet',
    'customer.party_identity':
      'Andrei Complet, CNP: 1900101123456, C.I.: seria CJ nr. 100001, domiciliul: str. Lalelelor, nr. 12, Cluj-Napoca, jud. Cluj',
    'car.make': 'Skoda',
    'car.model': 'Octavia',
    'car.vin': 'QA0000000DIESELFU',
    'car.year': '2021',
    'sale.sale_price': `${SALE_PRICE} EUR`,
    'contract.sale_price': `${SALE_PRICE} EUR`,
  };
  return map[`${table}.${field}`] ?? null;
};

const frozenBody = freezeChips(cadruTemplate.body, fixtureResolver);
const frozenHtml = generateHTML(frozenBody, buildEditorExtensions());

const cadruId = await upsertBy('contracts', 'document_number', 'QA-CADRU-GENERAT', {
  customer_id: saleCustomerId,
  car_id: saleCarId,
  document_type: 'cvc_cadru',
  sale_price: SALE_PRICE,
  status: 'generated',
  signed_date: null,
  body_json: frozenBody,
  body_html: frozenHtml,
  lei_rate_mode: 'bnr',
});
console.log(`  contract cvc_cadru GENERAT → ${cadruId}`);

const { data: existingSale } = await db
  .from('sales')
  .select('id')
  .eq('dealership_id', dealershipId)
  .eq('customer_id', saleCustomerId)
  .eq('car_id', saleCarId)
  .maybeSingle();
if (existingSale) {
  await db
    .from('sales')
    .update({ sale_price: SALE_PRICE, contract_id: cadruId })
    .eq('id', existingSale.id);
  console.log(`  sale (existing)    → ${existingSale.id}`);
} else {
  const { data: sale, error } = await db
    .from('sales')
    .insert({
      dealership_id: dealershipId,
      customer_id: saleCustomerId,
      car_id: saleCarId,
      contract_id: cadruId,
      agent_id: agentId,
      sale_price: SALE_PRICE,
      // sales_status_check accepts only the Romanian FSM values; „negociere"
      // keeps the sale live and editable, which is what the sync flow needs.
      status: 'negociere',
      notes: 'QA fixture — sincronizare vânzare→contract',
    })
    .select('id')
    .single();
  if (error) throw error;
  console.log(`  sale               → ${sale.id}`);
}

// ── cvc_cadru + GDPR annex on the PJ, for the duplicate-annex path ─────
const pjCustomerId = customerIds.get('qa-pj-complet@primkron-test.local')!;
const pjCarId = carIds.get('QA-CAR-HIBRID')!;

const pjCadruId = await upsertBy('contracts', 'document_number', 'QA-CADRU-PJ', {
  customer_id: pjCustomerId,
  car_id: pjCarId,
  document_type: 'cvc_cadru',
  sale_price: 21500,
  status: 'draft',
  body_json: cadruTemplate.body,
  body_html: generateHTML(cadruTemplate.body, buildEditorExtensions()),
  lei_rate_mode: 'bnr',
});

const gdprTemplate = DEFAULT_TEMPLATES.find((t) => t.documentType === 'gdpr');
if (!gdprTemplate) throw new Error('gdpr default template missing');
const gdprId = await upsertBy('contracts', 'document_number', 'QA-ANEXA-GDPR', {
  customer_id: pjCustomerId,
  car_id: null,
  parent_contract_id: pjCadruId,
  document_type: 'gdpr',
  sale_price: 0,
  status: 'draft',
  body_json: gdprTemplate.body,
  body_html: generateHTML(gdprTemplate.body, buildEditorExtensions()),
  lei_rate_mode: 'bnr',
});
console.log(`  contract cvc_cadru PJ → ${pjCadruId}`);
console.log(`  anexă GDPR (duplicat) → ${gdprId}`);

// ── Scenario drafts ────────────────────────────────────────────────────
// DRAFT on purpose: chips resolve LIVE while a document is a draft, so opening
// one of these shows what the incomplete data actually prints — and „Marchează
// generat" shows the completeness gate for it. Frozen documents would show a
// snapshot instead, which is not what these fixtures are for.
const SCENARIO_DRAFTS: {
  key: string;
  customer: string;
  car: string;
  note: string;
  /** Defaults to cvc_cadru. */
  documentType?: string;
}[] = [
  {
    key: 'QA-DOC-PF-FARA-CI',
    customer: 'qa-pf-fara-ci@primkron-test.local',
    car: 'QA-CAR-DIESEL-FULL',
    note: 'PF fără C.I. → „C.I.: seria ___ nr. ___"; poarta trebuie să numească „C.I."',
  },
  {
    key: 'QA-DOC-PJ-INCOMPLET',
    customer: 'qa-pj-incomplet@primkron-test.local',
    car: 'QA-CAR-ELECTRIC',
    note: 'PJ fără reprezentant + electric → blancuri PJ și „Nu se aplică" la cilindree',
  },
  {
    key: 'QA-DOC-MASINA-MINIMA',
    customer: 'qa-pf-complet@primkron-test.local',
    car: 'QA-CAR-MINIMA',
    note: 'client complet + mașină aproape goală → poarta enumeră câmpurile mașinii',
  },
  // „Nu se aplică" lives in the car spec TABLE (specBlocks: „Capacitate
  // cilindrică" + „Baterie"), which cvc_cadru does not carry — so these two need
  // an oferta to be visible at all.
  {
    key: 'QA-DOC-OFERTA-ELECTRIC',
    customer: 'qa-pf-complet@primkron-test.local',
    car: 'QA-CAR-ELECTRIC',
    documentType: 'oferta',
    note: 'electric → „Capacitate cilindrică: Nu se aplică", bateria completată',
  },
  {
    key: 'QA-DOC-OFERTA-DIESEL',
    customer: 'qa-pf-complet@primkron-test.local',
    car: 'QA-CAR-DIESEL-FULL',
    documentType: 'oferta',
    note: 'diesel → „Baterie: Nu se aplică", cilindreea completată (oglinda cazului electric)',
  },
];

for (const scenario of SCENARIO_DRAFTS) {
  const documentType = scenario.documentType ?? 'cvc_cadru';
  const template = DEFAULT_TEMPLATES.find((t) => t.documentType === documentType);
  if (!template) throw new Error(`${documentType} default template missing`);
  const id = await upsertBy('contracts', 'document_number', scenario.key, {
    customer_id: customerIds.get(scenario.customer)!,
    car_id: carIds.get(scenario.car)!,
    document_type: documentType,
    sale_price: 15000,
    status: 'draft',
    body_json: template.body,
    body_html: generateHTML(template.body, buildEditorExtensions()),
    lei_rate_mode: 'bnr',
  });
  console.log(`  ${scenario.key} → ${id}  (${scenario.note})`);
}

console.log('\nQA fixtures seeded. Purge with: npx tsx scripts/seed-qa-fixtures.ts --purge');
