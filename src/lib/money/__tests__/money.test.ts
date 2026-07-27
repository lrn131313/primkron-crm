import { describe, expect, it } from 'vitest';
import {
  convertAmount,
  eur,
  invoiceCurrency,
  marginPercent,
  marginRon,
  ron,
  toEur,
  toRon,
} from '../index';

/** Cursul BNR real din ziua în care s-a descoperit bug-ul. */
const CURS = 5.2348;

describe('convertAmount', () => {
  it('nu atinge suma când moneda e aceeași, chiar fără curs', () => {
    expect(convertAmount(1000, 'RON', 'RON', null)).toBe(1000);
    expect(convertAmount(1000, 'EUR', 'EUR', undefined)).toBe(1000);
  });

  it('înmulțește la EUR→RON și împarte la RON→EUR', () => {
    expect(convertAmount(100, 'EUR', 'RON', 5)).toBe(500);
    expect(convertAmount(500, 'RON', 'EUR', 5)).toBe(100);
  });

  it('e reversibilă', () => {
    const dus = convertAmount(18500, 'EUR', 'RON', CURS);
    expect(convertAmount(dus, 'RON', 'EUR', CURS)).toBeCloseTo(18500, 6);
  });

  it('refuză să inventeze o cifră fără curs', () => {
    expect(convertAmount(18500, 'EUR', 'RON', null)).toBeNull();
    expect(convertAmount(18500, 'EUR', 'RON', 0)).toBeNull();
    expect(convertAmount(18500, 'EUR', 'RON', -1)).toBeNull();
    expect(convertAmount(18500, 'EUR', 'RON', Number.NaN)).toBeNull();
  });

  it('întoarce null pentru sume lipsă, nu zero', () => {
    expect(convertAmount(null, 'EUR', 'RON', CURS)).toBeNull();
    expect(convertAmount(undefined, 'EUR', 'RON', CURS)).toBeNull();
    expect(convertAmount(Number.NaN, 'EUR', 'RON', CURS)).toBeNull();
  });

  it('păstrează zero ca zero — zero e o sumă, nu o lipsă', () => {
    expect(convertAmount(0, 'EUR', 'RON', CURS)).toBe(0);
  });

  it('reproduce bug-ul de afișare: euro tratat ca lei se împarte la curs', () => {
    // Ce se întâmpla înainte, când `sourceCurrency` cădea tăcut pe 'RON':
    // valoarea în euro intra pe ramura RON→EUR și se împărțea.
    const gresit = convertAmount(17250, 'RON', 'EUR', CURS);
    expect(Math.round(gresit as number)).toBe(3295); // exact cifra văzută pe ecran

    // Cu moneda declarată corect, suma rămâne neatinsă.
    expect(convertAmount(17250, 'EUR', 'EUR', CURS)).toBe(17250);
  });
});

describe('toRon / toEur', () => {
  it('aduc în moneda cerută', () => {
    expect(toRon(100, 'EUR', 5)).toBe(500);
    expect(toRon(100, 'RON', 5)).toBe(100);
    expect(toEur(500, 'RON', 5)).toBe(100);
    expect(toEur(100, 'EUR', 5)).toBe(100);
  });
});

describe('marginRon — scăderea care amesteca unități', () => {
  it('convertește prețul în lei ÎNAINTE de scădere', () => {
    // 15.500 € × 5 = 77.500 lei, minus 70.000 lei cost = 7.500 lei marjă
    expect(marginRon({ salePriceEur: 15500, totalCostRon: 70000, rate: 5 })).toBe(7500);
  });

  it('nu mai declară pierdere o mașină profitabilă — bug-ul din scorul de risc', () => {
    // Cazul real: preț 18.500 €, cost 90.000 lei.
    // Vechea formulă: 18500 − 90000 = −71.500 ⇒ „marjă negativă" ⇒ risc maxim.
    const vechi = 18500 - 90000;
    expect(vechi).toBeLessThan(0);

    // Corect: 18.500 € valorează ~96.844 lei, deci marja e POZITIVĂ.
    const corect = marginRon({ salePriceEur: 18500, totalCostRon: 90000, rate: CURS });
    expect(corect).toBeGreaterThan(0);
    expect(Math.round(corect as number)).toBe(6844);
  });

  it('fără curs nu există marjă — null, nu o pierdere inventată', () => {
    expect(marginRon({ salePriceEur: 18500, totalCostRon: 90000, rate: null })).toBeNull();
    expect(marginRon({ salePriceEur: 18500, totalCostRon: 90000, rate: 0 })).toBeNull();
  });

  it('fără preț sau fără cost nu există marjă', () => {
    expect(marginRon({ salePriceEur: null, totalCostRon: 90000, rate: CURS })).toBeNull();
    expect(marginRon({ salePriceEur: 18500, totalCostRon: null, rate: CURS })).toBeNull();
  });

  it('raportează pierdere reală când chiar e pierdere', () => {
    // 10.000 € = 52.348 lei, cost 60.000 lei ⇒ pierdere adevărată.
    const m = marginRon({ salePriceEur: 10000, totalCostRon: 60000, rate: CURS });
    expect(m).toBeLessThan(0);
    expect(Math.round(m as number)).toBe(-7652);
  });
});

describe('marginPercent', () => {
  it('raportează marja la prețul de vânzare, ambele în lei', () => {
    // 15.500 € × 5 = 77.500 lei; marjă 7.500 ⇒ 9,68%
    const p = marginPercent({ salePriceEur: 15500, totalCostRon: 70000, rate: 5 });
    expect(p).toBeCloseTo((7500 / 77500) * 100, 6);
  });

  it('nu împarte la zero', () => {
    expect(marginPercent({ salePriceEur: 0, totalCostRon: 70000, rate: 5 })).toBeNull();
  });

  it('fără curs, null', () => {
    expect(marginPercent({ salePriceEur: 15500, totalCostRon: 70000, rate: null })).toBeNull();
  });
});

describe('invoiceCurrency', () => {
  it('acceptă cele două monede permise de CHECK', () => {
    expect(invoiceCurrency('RON')).toBe('RON');
    expect(invoiceCurrency('EUR')).toBe('EUR');
  });

  it('ARUNCĂ la orice altceva, în loc să presupună lei', () => {
    // Presupunerea „lei" e exact bug-ul reparat: o factură de 17.250 € afișată
    // ca 17.250 lei arată perfect normal — nimic pe ecran n-o dă de gol.
    expect(() => invoiceCurrency('USD')).toThrow(/Monedă necunoscută/);
    expect(() => invoiceCurrency('ron')).toThrow(/Monedă necunoscută/);
    expect(() => invoiceCurrency('')).toThrow(/Monedă necunoscută/);
  });
});

describe('constructorii marchează unitatea', () => {
  it('ron() și eur() lipesc moneda de sumă', () => {
    expect(ron(100)).toEqual({ amount: 100, currency: 'RON' });
    expect(eur(100)).toEqual({ amount: 100, currency: 'EUR' });
  });
});

describe('costul zero nu e cost', () => {
  it('marja e null când total_cost = 0 — fișă necompletată, nu mașină gratis', () => {
    expect(marginRon({ salePriceEur: 39500, totalCostRon: 0, rate: 5.2348 })).toBeNull();
    expect(marginPercent({ salePriceEur: 39500, totalCostRon: 0, rate: 5.2348 })).toBeNull();
  });

  it('cost negativ e tot date invalide', () => {
    expect(marginRon({ salePriceEur: 39500, totalCostRon: -1, rate: 5.2348 })).toBeNull();
  });

  it('un cost real, oricât de mic, produce marjă', () => {
    expect(marginRon({ salePriceEur: 100, totalCostRon: 1, rate: 5 })).toBe(499);
  });
});
