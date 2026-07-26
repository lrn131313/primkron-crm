import { describe, expect, it } from 'vitest';
import { checkPriceArithmetic } from '@/features/document-form/components/PriceArithmeticWarning';

/**
 * Verificarea aritmetică între cele trei sume tipărite pe Ofertă / Anexa 1
 * (user 2026-07-26). Referința e draftul partenerului: 21.900 − 300 = 21.600.
 */
describe('checkPriceArithmetic', () => {
  it('tace când cele trei sume se închid, ca în draft', () => {
    expect(checkPriceArithmetic({ listPrice: 21900, discount: 300, salePrice: 21600 })).toBeNull();
  });

  it('tace când nu există reducere și prețul e chiar cel de listă', () => {
    expect(checkPriceArithmetic({ listPrice: 21900, discount: 0, salePrice: 21900 })).toBeNull();
  });

  it('semnalează cele trei cifre care nu se adună: 21.500 − 300 ≠ 21.600', () => {
    const issue = checkPriceArithmetic({ listPrice: 21500, discount: 300, salePrice: 21600 });
    expect(issue).not.toBeNull();
    expect(issue?.kind).toBe('mismatch');
    // Avertizarea citează valoarea implicată de listă − reducere, nu diferența.
    expect(issue?.implied).toBe(21200);
  });

  it('numește separat reducerea necompletată — pe document iese „Reducere: —"', () => {
    const issue = checkPriceArithmetic({ listPrice: 21500, discount: null, salePrice: 21200 });
    expect(issue?.kind).toBe('missing-discount');
    expect(issue?.implied).toBe(21500);
  });

  it('semnalează și prețul de vânzare peste cel de listă', () => {
    const issue = checkPriceArithmetic({ listPrice: 20000, discount: 0, salePrice: 22000 });
    expect(issue?.kind).toBe('mismatch');
  });

  it('compară sumele ROTUNJITE, fiindcă exact așa se tipăresc (zero zecimale)', () => {
    // 21.500,40 − 300 = 21.200,40; pe hârtie: 21.500 − 300 = 21.200. Nicio
    // nepotrivire vizibilă, deci nicio avertizare.
    expect(
      checkPriceArithmetic({ listPrice: 21500.4, discount: 300, salePrice: 21200.4 })
    ).toBeNull();
  });

  it('tace fără preț de listă pe mașină — lipsește al treilea termen', () => {
    expect(checkPriceArithmetic({ listPrice: null, discount: 300, salePrice: 21200 })).toBeNull();
  });

  it('tace fără preț de vânzare — schema oprește oricum formularul acolo', () => {
    expect(
      checkPriceArithmetic({ listPrice: 21500, discount: 300, salePrice: undefined })
    ).toBeNull();
  });
});
