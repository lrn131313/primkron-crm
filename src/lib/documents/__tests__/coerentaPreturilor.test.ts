import { describe, expect, it } from 'vitest';
import {
  type PreturiDocument,
  pretFinalAsteptat,
  preturileSeContrazic,
} from '../coerentaPreturilor';

function doc(peste: Partial<PreturiDocument> = {}): PreturiDocument {
  return {
    status: 'generated',
    list_price_at_signing: 31000,
    discount: 5000,
    sale_price: 26000,
    ...peste,
  };
}

describe('cazurile reale din bază', () => {
  it('OFR-2026-000010: 31.000 − 5.000 tipărit ca 35.000', () => {
    // Oferta care a pornit toată treaba: prețul „redus" era mai mare decât cel
    // de listă, pe un document deja trimisibil clientului.
    const d = doc({ sale_price: 35000 });
    expect(preturileSeContrazic(d)).toBe(true);
    expect(pretFinalAsteptat(d)).toBe(26000);
  });

  it('OFR-2026-000024: preț final 0 pe un document generat', () => {
    expect(
      preturileSeContrazic(doc({ list_price_at_signing: 15500, discount: 0, sale_price: 0 }))
    ).toBe(true);
  });

  it('CC-2026-000047: reducere NULL, nu 0', () => {
    // `discount` e nullable; un `+ discount` fără `?? 0` ar da NaN, iar NaN nu e
    // niciodată > toleranță, deci avertismentul ar tăcea exact aici.
    expect(
      preturileSeContrazic(doc({ list_price_at_signing: 21500, discount: null, sale_price: 19900 }))
    ).toBe(true);
  });

  it('CC-2026-000052: 18.500 − 1.250 = 17.250 se leagă', () => {
    expect(
      preturileSeContrazic(doc({ list_price_at_signing: 18500, discount: 1250, sale_price: 17250 }))
    ).toBe(false);
  });
});

describe('ciornele nu se avertizează', () => {
  it('o ciornă incoerentă tace — formularul o reconciliază la deschidere', () => {
    expect(preturileSeContrazic(doc({ status: 'draft', sale_price: 35000 }))).toBe(false);
  });

  it('dar aceleași cifre pe un document generat vorbesc', () => {
    expect(preturileSeContrazic(doc({ status: 'generated', sale_price: 35000 }))).toBe(true);
  });

  it('și pe unul deja trimis', () => {
    expect(preturileSeContrazic(doc({ status: 'trimis', sale_price: 35000 }))).toBe(true);
  });
});

describe('relația nu se aplică peste tot', () => {
  it('fără preț de listă nu există ce verifica', () => {
    // Unele tipuri de document tipăresc doar prețul final.
    expect(preturileSeContrazic(doc({ list_price_at_signing: null }))).toBe(false);
    expect(pretFinalAsteptat(doc({ list_price_at_signing: null }))).toBeNull();
  });

  it('fără preț final, la fel', () => {
    expect(preturileSeContrazic(doc({ sale_price: null }))).toBe(false);
    expect(pretFinalAsteptat(doc({ sale_price: null }))).toBeNull();
  });

  it('documentul lipsă nu e o incoerență', () => {
    expect(preturileSeContrazic(null)).toBe(false);
    expect(preturileSeContrazic(undefined)).toBe(false);
  });
});

describe('toleranța e de un ban, ca în trigger', () => {
  it('o diferență de un ban trece', () => {
    expect(
      preturileSeContrazic(doc({ list_price_at_signing: 26000, discount: 0, sale_price: 26000.01 }))
    ).toBe(false);
  });

  it('doi bani nu mai trec', () => {
    expect(
      preturileSeContrazic(doc({ list_price_at_signing: 26000, discount: 0, sale_price: 26000.02 }))
    ).toBe(true);
  });
});
