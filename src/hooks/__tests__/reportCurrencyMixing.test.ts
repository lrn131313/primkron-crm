import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Gardă împotriva revenirii scăderilor între monede în rapoarte.
 *
 * `cars.list_price` și `contracts.sale_price` sunt în EURO; `cars.total_cost`
 * și `contracts.cost_at_signing` sunt în LEI. Nouă locuri din `useReportData.ts`
 * le scădeau direct, iar rezultatul se numea „marjă". Nimic nu semnala:
 * `numeric - numeric` e valid în TypeScript, în SQL și pentru orice recenzent
 * care nu știe pe dinafară ce unitate are fiecare coloană.
 *
 * Testul citește sursa, fiindcă asta e proprietatea de apărat: nu „funcția X
 * întoarce Y", ci „nicăieri în fișierul ăsta nu se scade lei din euro". Un test
 * de comportament ar acoperi o formulă; ăsta le acoperă pe toate, inclusiv pe
 * cele care vor fi scrise mâine.
 */

const SURSA = readFileSync(join(process.cwd(), 'src/hooks/useReportData.ts'), 'utf-8');

/** Elimină comentariile, ca un exemplu explicativ să nu pice testul. */
function faraComentarii(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
}

const COD = faraComentarii(SURSA);

describe('rapoartele nu scad lei din euro', () => {
  it('sursa e citită cu adevărat (altfel testul nu verifică nimic)', () => {
    expect(COD.length).toBeGreaterThan(10_000);
    expect(COD).toContain('useInventoryReport');
    expect(COD).toContain('useFinancialReport');
  });

  it('cursul valutar e disponibil în hook — înainte nu era deloc', () => {
    // Cauza structurală: fără `useCurrency` nu exista curs, deci conversia era
    // imposibilă, deci scăderea directă era singura variantă scrisă.
    expect(COD).toContain("from '@/contexts/CurrencyContext'");
    expect(COD).toContain('useCurrency()');
    expect(COD).toContain("from '@/lib/money'");
  });

  const TIPARE_INTERZISE: Array<{ nume: string; tipar: RegExp }> = [
    {
      nume: 'list_price minus total_cost (euro − lei)',
      tipar: /list_price[^\n;]{0,40}\)\s*-\s*\(?[^\n;]{0,20}total_cost/,
    },
    {
      nume: 'listPrice minus totalCost (euro − lei)',
      tipar: /\blistPrice\b\s*-\s*\btotalCost\b/,
    },
    {
      nume: 'sale_price minus cost_at_signing (euro − lei)',
      tipar: /sale_price[^\n;]{0,40}\)\s*-\s*\(?[^\n;]{0,20}cost(_at_signing|Ron|\b)/,
    },
    {
      nume: 'salePrice minus totalCost (euro − lei)',
      tipar: /\bsalePrice\b\s*-\s*\btotalCost\b/,
    },
  ];

  for (const { nume, tipar } of TIPARE_INTERZISE) {
    it(`nu conține „${nume}"`, () => {
      const potrivire = COD.match(tipar);
      expect(
        potrivire?.[0] ?? null,
        `scădere între monede diferite găsită în useReportData.ts — folosește toRon(x, 'EUR', exchangeRate) înainte de scădere`
      ).toBeNull();
    });
  }

  it('câmpurile în lei își poartă unitatea în nume', () => {
    // Numele e singura documentație pe care n-o poate ignora cineva grăbit.
    for (const camp of ['totalCostRon', 'listPriceRon', 'marginRon', 'salePriceRon']) {
      expect(COD, `câmpul ${camp} lipsește — unitatea a ieșit din nume`).toContain(camp);
    }
  });

  it('conversia trece prin toRon cu moneda sursă scrisă explicit', () => {
    const conversii = COD.match(/toRon\(/g) ?? [];
    expect(conversii.length, 'nicio conversie — formulele au rămas nereparate').toBeGreaterThan(5);

    // Moneda de plecare e fie un literal (`'EUR'` / `'RON'`), fie o variabilă
    // care o poartă de pe rând — cazul comenzilor de service, unde moneda stă
    // în `service_orders.currency` și diferă de la o comandă la alta. A doua
    // formă e mai corectă decât un literal, nu mai puțin: prima versiune a
    // testului cerea literal `'EUR'` și respingea tocmai singurul loc care
    // citește moneda din date.
    const declarate = COD.match(/toRon\([^,]+,\s*(?:'(?:EUR|RON)'|moneda\w*)\s*,/g) ?? [];
    expect(
      declarate.length,
      'un apel toRon fără monedă sursă recognoscibilă — scrie literalul sau o variabilă `moneda…`'
    ).toBe(conversii.length);
  });
});
