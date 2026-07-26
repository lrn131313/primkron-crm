import { describe, expect, it } from 'vitest';
import { formatContractPriceEUR } from '@/lib/contractFieldFormat';
import { priceCurrencyStyleFor } from '@/lib/documentTypeGroups';

/**
 * Formatul sumelor pe documente, măsurat pe drafturile partenerului
 * (2026-07-26): punct la mii, ZERO zecimale, peste tot — „17.950 euro"
 * (Contract Cadru p059), „21.900€" / „21.600€" (Ofertă p013/p015).
 *
 * ⚠️ Aserțiunile pe cifre se fac pe CIFRE, nu pe șirul întreg cu monedă: `Intl`
 * pune U+00A0 (spațiu insecabil) între număr și monedă, iar un test scris cu
 * spațiu normal trece drept eșec fără ca formatarea să fie greșită.
 */

const digits = (s: string) => s.replace(/[^\d.,]/g, '');

describe('formatContractPriceEUR', () => {
  it('grupează miile cu punct și nu pune zecimale', () => {
    expect(digits(formatContractPriceEUR(17950))).toBe('17.950');
    expect(digits(formatContractPriceEUR(21600))).toBe('21.600');
    expect(digits(formatContractPriceEUR(0))).toBe('0');
  });

  it('rotunjește sumele nerotunde în loc să scape o zecimală pe document', () => {
    // Regresia reparată: `minimumFractionDigits: 0` singur ascundea zecimalele
    // doar la valori întregi, deci 17.950,50 ieșea „17.950,5 EUR" — format care
    // nu apare în niciun draft al partenerului.
    expect(digits(formatContractPriceEUR(17950.5))).toBe('17.951');
    expect(digits(formatContractPriceEUR(21600.49))).toBe('21.600');
    expect(formatContractPriceEUR(17950.5)).not.toContain(',');
  });

  it('fără valoare redă linia de dialog, nu zero', () => {
    // „—" înseamnă „nu se aplică / nu există", nu „zero lei" — un 0 tipărit ar fi
    // o afirmație despre bani.
    expect(formatContractPriceEUR(null)).toBe('—');
    expect(formatContractPriceEUR(undefined)).toBe('—');
  });

  it('separă suma de monedă prin spațiu insecabil, ca să nu se rupă rândul', () => {
    expect(formatContractPriceEUR(17950)).toContain(' ');
  });
});

/**
 * Fiecare document își scrie moneda cum o scrie draftul lui. „EUR" — ce tipăream
 * până pe 26.07.2026 — nu apare în NICIUNUL din cele 6 drafturi.
 */
describe('stilul monedei, pe document', () => {
  it('contractul cadru scrie cuvântul: „17.950 euro"', () => {
    expect(formatContractPriceEUR(17950, 'euro')).toBe('17.950\u00A0euro');
  });

  it('oferta și anexa scriu simbolul LIPIT: „21.900€"', () => {
    expect(formatContractPriceEUR(21900, 'symbol')).toBe('21.900€');
    expect(formatContractPriceEUR(300, 'symbol')).toBe('300€');
  });

  it('niciun stil nu mai produce „EUR"', () => {
    expect(formatContractPriceEUR(21600, 'euro')).not.toContain('EUR');
    expect(formatContractPriceEUR(21600, 'symbol')).not.toContain('EUR');
  });

  it('implicit e cuvântul — se citește natural în frază', () => {
    expect(formatContractPriceEUR(17950)).toBe(formatContractPriceEUR(17950, 'euro'));
  });

  it('linia de dialog rămâne aceeași în ambele stiluri', () => {
    expect(formatContractPriceEUR(null, 'symbol')).toBe('—');
  });
});

describe('priceCurrencyStyleFor — care document primește ce', () => {
  it('cadru → cuvânt; ofertă și Anexa 1 → simbol', () => {
    expect(priceCurrencyStyleFor('cvc_cadru')).toBe('euro');
    expect(priceCurrencyStyleFor('oferta')).toBe('symbol');
    expect(priceCurrencyStyleFor('anexa_spec')).toBe('symbol');
  });

  it('tipurile fără preț în euro și slugurile custom cad pe cuvânt', () => {
    // cvc_national tipărește în LEI (`sale.price_lei`), deci nu-l atinge.
    expect(priceCurrencyStyleFor('cvc_national')).toBe('euro');
    expect(priceCurrencyStyleFor('sablon-propriu-dealer')).toBe('euro');
    expect(priceCurrencyStyleFor(undefined)).toBe('euro');
  });
});
