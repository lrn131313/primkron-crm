import { describe, expect, it } from 'vitest';
import { COTA_TVA_STANDARD, cotaFacturii, linieNoua, totaluriDinLinii } from '../cotaTva';

/**
 * O linie nouă pe factură: cine îi dă cota, şi ce se întâmplă cu antetul.
 *
 * # Ce se vedea
 *
 * 🟥 Fila „Linii factură" era doar de citit. Se putea schimba DOAR cota de TVA a
 * unei linii existente — nu se putea adăuga nimic şi nu se putea şterge nimic.
 * Pe o factură reală mai apar transport, un set de chei, un covoraş; dealerul
 * fie le lăsa pe dinafară, fie umfla preţul maşinii ca să iasă totalul.
 *
 * # De ce cota NU se alege
 *
 * Vine de pe FACTURĂ. O linie cu 21% pe o factură în regim de marjă (art. 312)
 * sau emisă de o firmă neplătitoare de TVA (art. 310) ar contrazice documentul
 * pe el însuşi — iar cifra ar pleca aşa la ANAF.
 *
 * Diferenţa se vede în bani: pe o maşină de 120.000 lei, un „21%" pus greşit pe
 * o factură fără TVA scoate 20.826 lei din nimic.
 *
 * # Antetul e suma liniilor
 *
 * `total_without_vat` / `vat_total` / `total_with_vat` nu sunt valori
 * independente: ANAF verifică exact egalitatea asta (`BR-CO-10`, `BR-CO-15`).
 */

describe('cota unei linii noi', () => {
  it('o ia de la liniile care există deja', () => {
    expect(cotaFacturii({ invoice_lines: [{ vat_rate: 19 }], vat_total: 100 })).toBe(19);
  });

  it('🟥 zero, dacă factura are linii fără TVA (marjă / neplătitor)', () => {
    // Cazul care conta: aici o linie nouă cu 21% ar rupe documentul.
    expect(cotaFacturii({ invoice_lines: [{ vat_rate: 0 }], vat_total: 0 })).toBe(0);
  });

  it('🟥 zero, chiar dacă factura n-are încă nicio linie, dar n-are TVA în antet', () => {
    // `vat_total = 0` pe o factură CU valoare înseamnă că a fost emisă fără TVA.
    expect(cotaFacturii({ invoice_lines: [], vat_total: 0, total_with_vat: 58000 })).toBe(0);
  });

  it('cota standard doar când factura chiar are TVA şi n-are linii', () => {
    expect(cotaFacturii({ invoice_lines: [], vat_total: 7184.87, total_with_vat: 45000 })).toBe(
      COTA_TVA_STANDARD
    );
  });

  it('nu se încurcă în linii cu cote amestecate — ia prima cu TVA', () => {
    expect(
      cotaFacturii({ invoice_lines: [{ vat_rate: 0 }, { vat_rate: 21 }], vat_total: 210 })
    ).toBe(21);
  });
});

describe('socoteala unei linii noi', () => {
  it('cantitate × preţ, plus TVA din cotă', () => {
    // Exact cifrele probate pe ecran: 2 × 150,50.
    expect(linieNoua({ cantitate: 2, pretUnitar: 150.5, cota: 21 })).toEqual({
      quantity: 2,
      unit_price: 150.5,
      line_total: 301,
      vat_rate: 21,
      vat_amount: 63.21,
    });
  });

  it('🟥 la cotă 0 nu apare TVA de nicăieri', () => {
    expect(linieNoua({ cantitate: 2, pretUnitar: 150.5, cota: 0 })).toEqual({
      quantity: 2,
      unit_price: 150.5,
      line_total: 301,
      vat_rate: 0,
      vat_amount: 0,
    });
  });

  it('rotunjeşte la bani, nu lasă cozi de zecimale', () => {
    // 3 × 33,333 = 99,999 → 100,00; TVA 21% din el = 21,00.
    const l = linieNoua({ cantitate: 3, pretUnitar: 33.333, cota: 21 });
    expect(l.line_total).toBe(100);
    expect(l.vat_amount).toBe(21);
    expect(l.unit_price).toBe(33.33);
  });

  it('antetul iese exact suma liniilor', () => {
    const masina = linieNoua({ cantitate: 1, pretUnitar: 58000, cota: 0 });
    const transport = linieNoua({ cantitate: 2, pretUnitar: 150.5, cota: 0 });
    expect(totaluriDinLinii([masina, transport])).toEqual({
      total_without_vat: 58301,
      vat_total: 0,
      total_with_vat: 58301,
    });
  });

  it('şi cu TVA, bază + taxă = total, fără abateri de un ban', () => {
    const a = linieNoua({ cantitate: 1, pretUnitar: 82644.63, cota: 21 });
    const b = linieNoua({ cantitate: 4, pretUnitar: 12.5, cota: 21 });
    const t = totaluriDinLinii([a, b]);
    expect(t.total_with_vat).toBe(Number((t.total_without_vat + t.vat_total).toFixed(2)));
  });
});
