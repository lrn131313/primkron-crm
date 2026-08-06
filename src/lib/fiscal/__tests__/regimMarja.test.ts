import { describe, expect, it } from 'vitest';
import { COTA_TVA_STANDARD } from '../cotaTva';
import { MENTIUNE_MARJA, tvaLaMarja } from '../regimMarja';

/**
 * Regimul marjei schimbă cu cât se datorează statul, nu cu câțiva lei — cu
 * multiplu.
 *
 * Mașină cumpărată cu 100.000 lei, vândută cu 120.000:
 *   - regim normal:  TVA = 120.000 × 21/121 = 20.826 lei
 *   - regimul marjei: TVA =  20.000 × 21/121 =  3.471 lei
 *
 * De șase ori diferență. De-aia bifa greșită nu e o scăpare de afișare.
 */

const COTA = COTA_TVA_STANDARD; // 21

describe('tvaLaMarja', () => {
  it('mașina nebifată rămâne pe regimul obișnuit', () => {
    expect(
      tvaLaMarja({ laMarja: false, pretVanzareRon: 120000, pretAchizitieRon: 100000, cota: COTA })
    ).toEqual({ fel: 'regim-normal' });
    expect(
      tvaLaMarja({ laMarja: null, pretVanzareRon: 120000, pretAchizitieRon: 100000, cota: COTA })
    ).toEqual({ fel: 'regim-normal' });
  });

  it('taxa se scoate DIN marjă, cu cota recalculată', () => {
    const r = tvaLaMarja({
      laMarja: true,
      pretVanzareRon: 120000,
      pretAchizitieRon: 100000,
      cota: COTA,
    });
    expect(r.fel).toBe('marja');
    if (r.fel === 'marja') {
      expect(r.marjaRon).toBe(20000);
      // 20.000 × 21 / 121 = 3.471,07
      expect(r.tvaRon).toBeCloseTo(3471.07, 2);
    }
  });

  it('e de ~6 ori mai puțin decât pe tot prețul — diferența care contează', () => {
    const r = tvaLaMarja({
      laMarja: true,
      pretVanzareRon: 120000,
      pretAchizitieRon: 100000,
      cota: COTA,
    });
    const peTotPretul = (120000 * COTA) / (100 + COTA);
    if (r.fel === 'marja') {
      expect(peTotPretul / r.tvaRon).toBeGreaterThan(5.9);
      expect(peTotPretul / r.tvaRon).toBeLessThan(6.1);
    }
  });

  it('vândută în pierdere: nu se colectează taxă', () => {
    const r = tvaLaMarja({
      laMarja: true,
      pretVanzareRon: 90000,
      pretAchizitieRon: 100000,
      cota: COTA,
    });
    expect(r.fel).toBe('marja-negativa');
    if (r.fel === 'marja-negativa') expect(r.marjaRon).toBe(-10000);
  });

  it('vândută exact pe cât a costat: marjă zero, fără taxă', () => {
    const r = tvaLaMarja({
      laMarja: true,
      pretVanzareRon: 100000,
      pretAchizitieRon: 100000,
      cota: COTA,
    });
    expect(r.fel).toBe('marja-negativa');
  });

  it('fără preț de achiziție NU presupune zero', () => {
    // Zero ar declara toată suma drept câștig, adică taxă de șase ori prea mare.
    for (const achizitie of [null, undefined, 0, Number.NaN]) {
      const r = tvaLaMarja({
        laMarja: true,
        pretVanzareRon: 120000,
        pretAchizitieRon: achizitie,
        cota: COTA,
      });
      expect(r.fel, `preț de achiziție ${String(achizitie)}`).toBe('lipseste-pretul-achizitie');
    }
  });

  it('fără preț de vânzare nu se poate calcula nimic', () => {
    expect(
      tvaLaMarja({ laMarja: true, pretVanzareRon: null, pretAchizitieRon: 100000, cota: COTA }).fel
    ).toBe('lipseste-pretul-achizitie');
  });

  it('respectă cota primită, nu una fixă', () => {
    // O ciornă poate corecta o factură din perioada cu 19%.
    const r = tvaLaMarja({
      laMarja: true,
      pretVanzareRon: 119000,
      pretAchizitieRon: 100000,
      cota: 19,
    });
    if (r.fel === 'marja') {
      expect(r.cota).toBe(19);
      expect(r.tvaRon).toBeCloseTo((19000 * 19) / 119, 2);
    }
  });

  it('mențiunea citează articolul — ANAF o cere în XML, nu doar pe hârtie', () => {
    expect(MENTIUNE_MARJA).toContain('312');
    expect(MENTIUNE_MARJA).toContain('second-hand');
  });
});
