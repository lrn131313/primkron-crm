import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { columnCurrency, MONEY_COLUMNS } from '../currencyRegistry';

/**
 * Garda care face registrul să conteze.
 *
 * Un registru pe care nimeni nu e obligat să-l completeze e o listă care rămâne
 * în urmă. Testul ăsta citește tipurile generate din Supabase — adică schema
 * reală — și pică dacă apare o coloană de bani nedeclarată. Cine adaugă mâine
 * `cars.cost_vopsitorie` află din test că trebuie să-i spună unitatea, nu peste
 * șase luni dintr-un raport greșit.
 *
 * Sursa e fișierul generat, nu baza: testul rămâne determinist și fără rețea.
 */

// `buget` și `avans` sunt aici pentru că schema amestecă engleza cu româna:
// `customers.buget` a scăpat versiunii anterioare a tiparului, care căuta doar
// „budget". O gardă care nu prinde jumătate din convenția de denumire dă o
// siguranță falsă — mai rău decât lipsa ei.
const NUME_DE_BANI =
  /(price|cost|amount|value|total|fee|paid|discount|revenue|margin|profit|commission|budget|buget|avans|payment|rate|msrp)/i;

/**
 * Nu sunt sume, deși numele le prinde: numărători, procente și CURSURI.
 *
 * `lei_manual_rate` / `lei_rate_used` sunt lei-pentru-un-euro, nu sume în lei —
 * le declarasem greșit ca bani în prima versiune a registrului, iar testul ăsta
 * a prins-o. `monthly_rate`, în schimb, e rata lunară a clientului: chiar e bani.
 */
const NU_SUNT_SUME = new Set([
  'total_steps',
  'total_cars',
  'total_users',
  'vat_rate',
  'exchange_rate',
  'lei_manual_rate',
  'lei_rate_used',
  'exchange_rate_used',
  'fx_rate_at_signing',
  'price_alert_threshold',
  'target_count',
  'deal_probability',
  'payment_terms_days',
]);

function citesteColoaneleDeBaniDinSchema(): Array<{ table: string; column: string }> {
  const sursa = readFileSync(join(process.cwd(), 'src/integrations/supabase/types.ts'), 'utf-8');

  // Tabelele stau la 6 spații indentare, blocul `Row:` la 8. Luăm doar `Row`,
  // fiindcă `Insert`/`Update` repetă aceleași coloane.
  const rezultat: Array<{ table: string; column: string }> = [];
  const linii = sursa.split('\n');
  let tabelCurent: string | null = null;
  let inRow = false;

  for (const linie of linii) {
    const potrivireTabel = linie.match(/^ {6}(\w+): \{$/);
    if (potrivireTabel) {
      tabelCurent = potrivireTabel[1];
      inRow = false;
      continue;
    }
    if (linie === '        Row: {') {
      inRow = true;
      continue;
    }
    if (inRow && linie.match(/^ {8}(Insert|Update|Relationships): /)) {
      inRow = false;
      continue;
    }
    if (!inRow || !tabelCurent) continue;

    const potrivireColoana = linie.match(/^ {10}(\w+)\??: (number|number \| null)$/);
    if (!potrivireColoana) continue;

    const coloana = potrivireColoana[1];
    if (NU_SUNT_SUME.has(coloana)) continue;
    if (!NUME_DE_BANI.test(coloana)) continue;
    rezultat.push({ table: tabelCurent, column: coloana });
  }

  return rezultat;
}

describe('registrul de monedă', () => {
  const dinSchema = citesteColoaneleDeBaniDinSchema();

  it('găsește coloane de bani în schema generată (altfel testul nu verifică nimic)', () => {
    expect(dinSchema.length).toBeGreaterThan(30);
    expect(dinSchema).toContainEqual({ table: 'cars', column: 'list_price' });
    expect(dinSchema).toContainEqual({ table: 'cars', column: 'total_cost' });
  });

  it('fiecare coloană de bani din schemă își declară moneda', () => {
    const nedeclarate = dinSchema.filter(
      ({ table, column }) => MONEY_COLUMNS[table]?.[column] === undefined
    );

    expect(
      nedeclarate.map(({ table, column }) => `${table}.${column}`),
      'coloane de bani fără monedă declarată — adaugă-le în src/lib/money/currencyRegistry.ts'
    ).toEqual([]);
  });

  it('nu declară coloane care nu mai există în schemă', () => {
    const existente = new Set(dinSchema.map(({ table, column }) => `${table}.${column}`));
    const fantome: string[] = [];
    for (const [tabel, coloane] of Object.entries(MONEY_COLUMNS)) {
      for (const coloana of Object.keys(coloane)) {
        if (!existente.has(`${tabel}.${coloana}`)) fantome.push(`${tabel}.${coloana}`);
      }
    }
    expect(fantome, 'declarații pentru coloane care nu mai sunt în schemă').toEqual([]);
  });

  it('fiecare declarație are dovada unității, nu o presupunere', () => {
    for (const [tabel, coloane] of Object.entries(MONEY_COLUMNS)) {
      for (const [coloana, declaratie] of Object.entries(coloane)) {
        expect(declaratie.evidence.length, `${tabel}.${coloana} fără dovadă`).toBeGreaterThan(10);
      }
    }
  });

  it('costurile mașinii și prețul de vânzare sunt în unități DIFERITE — cauza bug-ului', () => {
    expect(columnCurrency('cars', 'price_ron')).toBe('RON');
    expect(columnCurrency('cars', 'total_cost')).toBe('RON');
    expect(columnCurrency('cars', 'list_price')).toBe('EUR');
    expect(columnCurrency('contracts', 'cost_at_signing')).toBe('RON');
    expect(columnCurrency('contracts', 'sale_price')).toBe('EUR');
  });

  it('service își poartă moneda pe rând, deci nu are una fixă', () => {
    expect(columnCurrency('service_orders', 'total_amount')).toBeNull();
  });

  it('o coloană necunoscută aruncă, în loc să presupună lei', () => {
    expect(() => columnCurrency('cars', 'cost_inventat')).toThrow(/nu e declarată/);
  });
});
