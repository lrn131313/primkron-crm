import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { mentiuneaEFactura, titlulFoii } from '@/components/admin/SablonFacturaAbonament';
import { INVOICE_TYPES } from '@/hooks/useInvoices';

/**
 * Hârtia îşi spune numele adevărat, şi nu afirmă ce nu poate dovedi.
 *
 * ## Ce se vedea
 *
 * 1. În capul foii scria FIX „FACTURĂ", pe orice act. Un storno — hârtia care
 *    anulează o factură — ieşea cu acelaşi cuvânt.
 * 2. Reparat pe jumătate: am scris o ramură cu DOUĂ valori peste o coloană care
 *    are PATRU (`invoices_invoice_type_check`: standard, advance, storno,
 *    proforma). O **proformă** — care NU e act fiscal — se tipărea „FACTURĂ" cu
 *    litere de 26pt. Iar prima versiune a probei ăsteia CERTIFICA greşeala,
 *    sub eticheta „un tip necunoscut": proforma nu e necunoscută, e una din
 *    patru, şi există 7 rânduri în bază chiar acum.
 * 3. În subsol scria, necondiţionat, „Factură transmisă în sistemul naţional RO
 *    e-Factura… disponibil în SPV". Facturile de abonament se emit cu
 *    `anaf_status = 'draft'` şi nimic nu le trimite. Măsurat: ZERO facturi de
 *    platformă cu altă stare.
 *
 * Comparaţie pentru a treia: pe colet scrie „predat curierului" din tipografie.
 * Scrie la fel şi când coletul e încă pe masă.
 *
 * ## De ce contează de-abia acum
 *
 * Până pe 23 aug 2026 foaia o vedea doar staff-ul Primkron, care ştie ce a
 * apăsat. De acum o vede DEALERUL — iar el o duce la contabil, care se duce să
 * caute în SPV un fişier care nu există.
 */

describe('titlulFoii', () => {
  it('factura obişnuită rămâne „FACTURĂ"', () => {
    expect(titlulFoii('standard')).toBe('FACTURĂ');
  });

  it('🟥 storno-ul îşi spune numele', () => {
    expect(titlulFoii('storno')).toBe('FACTURĂ STORNO');
  });

  it('🟥 proforma NU se dă drept factură — nu e act fiscal', () => {
    expect(titlulFoii('proforma')).toBe('PROFORMĂ');
    expect(titlulFoii('proforma')).not.toBe('FACTURĂ');
  });

  it('🟥 avansul e, în lege, propriul lui act', () => {
    expect(titlulFoii('advance')).toBe('FACTURĂ DE AVANS');
    expect(titlulFoii('advance')).not.toBe('FACTURĂ');
  });

  it('🟥 fiecare tip pe care-l ştie baza are titlul LUI, distinct', () => {
    /* Harta e un `Record<InvoiceType, …>`, deci un al cincilea tip n-ar trece
       de `tsc`. Proba de aici păzeşte altceva: ca două tipuri diferite să nu
       ajungă să se tipărească la fel — aşa a început tot bugul. */
    const titluri = INVOICE_TYPES.map((t) => titlulFoii(t.value));
    expect(new Set(titluri).size).toBe(INVOICE_TYPES.length);
  });
});

describe('mentiuneaEFactura', () => {
  it('🟥 ciorna NU pretinde că a ajuns la ANAF', () => {
    expect(mentiuneaEFactura('draft')).toBeNull();
  });

  it('nici XML-ul doar generat, nici respinsul, nici anulatul', () => {
    for (const stare of ['xml_generated', 'rejected', 'error', 'cancelled'] as const) {
      expect(mentiuneaEFactura(stare)).toBeNull();
    }
  });

  it('doar ce a plecat chiar la ANAF poartă menţiunea', () => {
    for (const stare of ['sent', 'accepted'] as const) {
      expect(mentiuneaEFactura(stare)).toContain('RO e-Factura');
      expect(mentiuneaEFactura(stare)).toContain('SPV');
    }
  });
});

describe('foaia chiar citeşte actul, nu presupune', () => {
  const sursa = readFileSync(
    join(process.cwd(), 'src/components/admin/SablonFacturaAbonament.tsx'),
    'utf8'
  );
  /* Comentariile POVESTESC textele vechi; paza n-are voie să se sperie de
     descrierea hoţului. Se verifică ce RULEAZĂ. */
  const cod = sursa
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .map((r) => r.replace(/\/\/.*$/, ''))
    .join('\n');

  it('🟥 titlul nu mai e scris de mână în JSX', () => {
    expect(cod).toContain('{titlulFoii(factura.invoice_type)}');
    expect(cod).not.toMatch(/>\s*FACTURĂ\s*</);
  });

  it('🟥 menţiunea e-Factura trece prin poartă, nu stă tipărită în JSX', () => {
    expect(cod).toContain('mentiuneaEFactura(factura.anaf_status)');
    // Textul apare O SINGURĂ dată, în funcţia care hotărăşte, nu în pagină.
    expect(cod.match(/RO e-Factura/g)?.length).toBe(1);
  });

  it('🟥 capitalul social se ia de pe ACT, nu din firma de azi', () => {
    expect(cod).toContain('factura.supplier_capital_social');
    expect(cod).not.toMatch(/lei\(capital_social\)/);
  });

  it('🟥 cota de TVA se citeşte din linii, nu se presupune 21', () => {
    expect(cod).not.toMatch(/\?\?\s*21/);
    expect(cod).toContain('linii.map((l) => l.vat_rate)');
  });
});
