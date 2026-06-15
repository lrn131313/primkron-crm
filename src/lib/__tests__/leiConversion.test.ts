import { describe, expect, it } from 'vitest';
import { effectiveLeiRate, leiFromEur } from '../leiConversion';

describe('effectiveLeiRate', () => {
  it('returns the raw BNR rate in bnr mode', () => {
    expect(effectiveLeiRate({ mode: 'bnr', bnrRate: 4.9714, manualRate: null })).toBe(4.9714);
  });
  it('applies +1% in bnr_plus1 mode', () => {
    expect(effectiveLeiRate({ mode: 'bnr_plus1', bnrRate: 5, manualRate: null })).toBeCloseTo(
      5.05,
      10
    );
  });
  it('returns the manual rate in manual mode', () => {
    expect(effectiveLeiRate({ mode: 'manual', bnrRate: 4.97, manualRate: 5.1 })).toBe(5.1);
  });
  it('returns null when the BNR rate is missing (bnr / bnr_plus1)', () => {
    expect(effectiveLeiRate({ mode: 'bnr', bnrRate: null, manualRate: null })).toBeNull();
    expect(effectiveLeiRate({ mode: 'bnr_plus1', bnrRate: null, manualRate: 7 })).toBeNull();
  });
  it('returns null for manual mode without a positive manual rate', () => {
    expect(effectiveLeiRate({ mode: 'manual', bnrRate: 4.97, manualRate: null })).toBeNull();
    expect(effectiveLeiRate({ mode: 'manual', bnrRate: 4.97, manualRate: 0 })).toBeNull();
  });
});

describe('leiFromEur', () => {
  it('rounds to whole lei', () => {
    expect(leiFromEur(31000, 4.9714)).toBe(154113); // Math.round(154113.4)
  });
  it('rounds half up', () => {
    expect(leiFromEur(10, 5.05)).toBe(51); // 50.5 → 51
  });
});
