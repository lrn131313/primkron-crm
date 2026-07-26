import { describe, expect, it } from 'vitest';
import { formatContractPriceEUR } from '@/lib/contractFieldFormat';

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
