import { describe, expect, it } from 'vitest';
import {
  COTA_TVA_STANDARD,
  COTE_TVA,
  descompuneDinTotal,
  esteCotaTvaValida,
  recalculeazaLinieLaCotaNoua,
  totaluriDinLinii,
} from '../cotaTva';

describe('cota standard', () => {
  it('e 21% — Legea 141/2025, de la 1 august 2025', () => {
    expect(COTA_TVA_STANDARD).toBe(21);
  });

  it('lista de cote conține 21 și o oferă prima', () => {
    expect(COTE_TVA[0].valoare).toBe(21);
    expect(esteCotaTvaValida(21)).toBe(true);
  });

  it('păstrează cotele istorice — o ciornă poate corecta o factură veche', () => {
    expect(esteCotaTvaValida(19)).toBe(true);
    expect(esteCotaTvaValida(9)).toBe(true);
    expect(esteCotaTvaValida(5)).toBe(true);
    expect(esteCotaTvaValida(0)).toBe(true);
  });

  it('refuză o cotă inventată', () => {
    expect(esteCotaTvaValida(23)).toBe(false);
    expect(esteCotaTvaValida(-1)).toBe(false);
  });
});

describe('descompuneDinTotal', () => {
  it('baza + tva dau EXACT totalul — regula BR-CO-15 a ANAF verifică asta', () => {
    // Sume alese ca să pice pe rotunjiri urâte dacă taxa s-ar calcula separat.
    for (const total of [100000, 45000, 17250.55, 3, 119, 0.03, 89999.99]) {
      for (const cota of [21, 19, 11, 9, 5, 0]) {
        const r = descompuneDinTotal(total, cota);
        expect(r.baza + r.tva).toBeCloseTo(r.total, 10);
      }
    }
  });

  it('la cota 0 nu există taxă', () => {
    expect(descompuneDinTotal(1000, 0)).toEqual({ baza: 1000, tva: 0, total: 1000 });
  });

  it('cifre concrete la 21%', () => {
    // 100.000 / 1,21 = 82.644,628… → 82.644,63; taxa e restul.
    expect(descompuneDinTotal(100000, 21)).toEqual({
      baza: 82644.63,
      tva: 17355.37,
      total: 100000,
    });
  });
});

describe('recalculeazaLinieLaCotaNoua', () => {
  it('PĂSTREAZĂ totalul cu TVA — prețul negociat cu clientul nu se mișcă', () => {
    const linie = { quantity: 1, line_total: 37815.13, vat_amount: 7184.87 }; // 45.000 la 19%
    const nou = recalculeazaLinieLaCotaNoua(linie, 21);
    expect(nou.line_total + nou.vat_amount).toBeCloseTo(45000, 2);
    // Împărțirea internă se schimbă, totalul nu.
    expect(nou.line_total).toBeLessThan(linie.line_total);
    expect(nou.vat_amount).toBeGreaterThan(linie.vat_amount);
  });

  it('prețul unitar se împarte la cantitate', () => {
    const linie = { quantity: 4, line_total: 400, vat_amount: 84 }; // 484 la 21%
    const nou = recalculeazaLinieLaCotaNoua(linie, 21);
    expect(nou.unit_price).toBeCloseTo(nou.line_total / 4, 2);
  });

  it('cantitatea zero nu produce împărțire la zero', () => {
    const nou = recalculeazaLinieLaCotaNoua({ quantity: 0, line_total: 100, vat_amount: 21 }, 21);
    expect(Number.isFinite(nou.unit_price)).toBe(true);
  });

  it('trecerea la 0% mută tot în bază', () => {
    const nou = recalculeazaLinieLaCotaNoua({ quantity: 1, line_total: 100, vat_amount: 21 }, 0);
    expect(nou).toEqual({ unit_price: 121, line_total: 121, vat_amount: 0 });
  });

  it('e reversibilă: 21 → 19 → 21 readuce aceleași cifre', () => {
    const start = { quantity: 1, line_total: 82644.63, vat_amount: 17355.37 };
    const dus = recalculeazaLinieLaCotaNoua(start, 19);
    const intors = recalculeazaLinieLaCotaNoua({ quantity: 1, ...dus }, 21);
    expect(intors.line_total).toBeCloseTo(start.line_total, 2);
    expect(intors.vat_amount).toBeCloseTo(start.vat_amount, 2);
  });
});

describe('totaluriDinLinii', () => {
  it('antetul e suma liniilor — BR-CO-10 și BR-CO-15', () => {
    const linii = [
      { line_total: 82644.63, vat_amount: 17355.37 },
      { line_total: 1000, vat_amount: 210 },
    ];
    expect(totaluriDinLinii(linii)).toEqual({
      total_without_vat: 83644.63,
      vat_total: 17565.37,
      total_with_vat: 101210,
    });
  });

  it('fără linii, totul e zero — nu NaN', () => {
    expect(totaluriDinLinii([])).toEqual({
      total_without_vat: 0,
      vat_total: 0,
      total_with_vat: 0,
    });
  });

  it('cote mixte pe aceeași factură se însumează corect', () => {
    const linii = [
      { line_total: 100, vat_amount: 21 },
      { line_total: 100, vat_amount: 11 },
      { line_total: 100, vat_amount: 0 },
    ];
    const t = totaluriDinLinii(linii);
    expect(t.total_without_vat).toBe(300);
    expect(t.vat_total).toBe(32);
    expect(t.total_with_vat).toBe(332);
  });
});
