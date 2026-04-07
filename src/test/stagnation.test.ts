import { describe, expect, it } from 'vitest';
import {
  DEFAULT_STAGNATION_THRESHOLDS,
  getDaysInStage,
  getStageIndex,
  isRegression,
  isStagnant,
  mergeThresholds,
} from '@/lib/stagnation';

describe('DEFAULT_STAGNATION_THRESHOLDS', () => {
  it('defines thresholds for all 5 active stages', () => {
    expect(DEFAULT_STAGNATION_THRESHOLDS).toEqual({
      nou: 3,
      contactat: 5,
      interesat: 7,
      oferta_trimisa: 7,
      negociere: 10,
    });
  });

  it('does not define thresholds for closed stages', () => {
    expect(DEFAULT_STAGNATION_THRESHOLDS).not.toHaveProperty('castigat');
    expect(DEFAULT_STAGNATION_THRESHOLDS).not.toHaveProperty('pierdut');
  });
});

describe('mergeThresholds', () => {
  it('returns defaults when custom is null', () => {
    expect(mergeThresholds(null)).toEqual(DEFAULT_STAGNATION_THRESHOLDS);
  });

  it('returns defaults when custom is undefined', () => {
    expect(mergeThresholds(undefined)).toEqual(DEFAULT_STAGNATION_THRESHOLDS);
  });

  it('merges partial overrides with defaults', () => {
    const result = mergeThresholds({ nou: 5, negociere: 14 });
    expect(result).toEqual({
      nou: 5,
      contactat: 5,
      interesat: 7,
      oferta_trimisa: 7,
      negociere: 14,
    });
  });

  it('full override replaces all defaults', () => {
    const custom = { nou: 1, contactat: 2, interesat: 3, oferta_trimisa: 4, negociere: 5 };
    expect(mergeThresholds(custom)).toEqual(custom);
  });
});

describe('getDaysInStage', () => {
  it('returns 0 for today', () => {
    expect(getDaysInStage(new Date().toISOString())).toBe(0);
  });

  it('returns correct days for past date', () => {
    const fiveDaysAgo = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString();
    expect(getDaysInStage(fiveDaysAgo)).toBe(5);
  });

  it('returns 0 for null', () => {
    expect(getDaysInStage(null)).toBe(0);
  });
});

describe('isStagnant', () => {
  const thresholds = DEFAULT_STAGNATION_THRESHOLDS;

  it('returns false for closed stages', () => {
    const old = new Date(Date.now() - 100 * 24 * 60 * 60 * 1000).toISOString();
    expect(isStagnant('castigat', old, thresholds)).toBe(false);
    expect(isStagnant('pierdut', old, thresholds)).toBe(false);
  });

  it('returns false when under threshold', () => {
    const twoDaysAgo = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
    expect(isStagnant('nou', twoDaysAgo, thresholds)).toBe(false);
  });

  it('returns true when over threshold', () => {
    const tenDaysAgo = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString();
    expect(isStagnant('nou', tenDaysAgo, thresholds)).toBe(true);
  });

  it('returns false when exactly at threshold', () => {
    const threeDaysAgo = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString();
    expect(isStagnant('nou', threeDaysAgo, thresholds)).toBe(false);
  });

  it('returns false for null stage_changed_at', () => {
    expect(isStagnant('nou', null, thresholds)).toBe(false);
  });
});

describe('getStageIndex', () => {
  it('returns correct index for known stages', () => {
    expect(getStageIndex('nou')).toBe(0);
    expect(getStageIndex('castigat')).toBe(5);
    expect(getStageIndex('pierdut')).toBe(6);
  });

  it('returns -1 for unknown stage', () => {
    expect(getStageIndex('unknown')).toBe(-1);
  });
});

describe('isRegression', () => {
  it('returns false when moving forward', () => {
    expect(isRegression('nou', 'contactat')).toBe(false);
    expect(isRegression('interesat', 'negociere')).toBe(false);
  });

  it('returns true when moving backward', () => {
    expect(isRegression('negociere', 'interesat')).toBe(true);
    expect(isRegression('oferta_trimisa', 'contactat')).toBe(true);
  });

  it('returns true when reopened from pierdut', () => {
    expect(isRegression('pierdut', 'negociere')).toBe(true);
    expect(isRegression('pierdut', 'nou')).toBe(true);
  });

  it('returns true when reopened from castigat', () => {
    expect(isRegression('castigat', 'negociere')).toBe(true);
  });

  it('returns false for same stage', () => {
    expect(isRegression('interesat', 'interesat')).toBe(false);
  });

  it('returns false when previous is null (first entry)', () => {
    expect(isRegression(null, 'nou')).toBe(false);
  });
});
