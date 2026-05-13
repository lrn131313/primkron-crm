import { describe, expect, it } from 'vitest';
import { computeRangeForPreset } from '../DatePresetButton';

describe('computeRangeForPreset', () => {
  const reference = new Date('2026-05-14T15:00:00');

  it('returns null/null for "all"', () => {
    expect(computeRangeForPreset('all', reference)).toEqual({ from: null, to: null });
  });

  it('returns today 00:00 → today 23:59 for "today"', () => {
    const { from, to } = computeRangeForPreset('today', reference);
    expect(from?.toISOString()).toMatch(/^2026-05-14T00:00:00/);
    expect(to?.toISOString()).toMatch(/^2026-05-14T23:59:59/);
  });

  it('returns the last 7 days for "7d"', () => {
    const { from, to } = computeRangeForPreset('7d', reference);
    expect(from?.toISOString().slice(0, 10)).toBe('2026-05-07');
    expect(to?.toISOString().slice(0, 10)).toBe('2026-05-14');
  });

  it('returns this month for "mtd"', () => {
    const { from, to } = computeRangeForPreset('mtd', reference);
    expect(from?.toISOString().slice(0, 10)).toBe('2026-05-01');
    expect(to?.toISOString().slice(0, 10)).toBe('2026-05-14');
  });

  it('returns YTD for "ytd"', () => {
    const { from, to } = computeRangeForPreset('ytd', reference);
    expect(from?.toISOString().slice(0, 10)).toBe('2026-01-01');
    expect(to?.toISOString().slice(0, 10)).toBe('2026-05-14');
  });
});
