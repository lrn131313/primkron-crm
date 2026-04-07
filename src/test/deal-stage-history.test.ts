import { describe, expect, it } from 'vitest';
import { isRegression } from '@/lib/stagnation';
import { PIPELINE_STAGES } from '@/hooks/usePipeline';

describe('Timeline display logic', () => {
  it('detects regression when deal goes backward in pipeline', () => {
    expect(isRegression('negociere', 'interesat')).toBe(true);
  });

  it('does not flag forward movement as regression', () => {
    expect(isRegression('contactat', 'interesat')).toBe(false);
  });

  it('flags reopened deal from pierdut as regression', () => {
    expect(isRegression('pierdut', 'contactat')).toBe(true);
  });

  it('calculates correct duration text', () => {
    const formatDuration = (enteredAt: string, exitedAt: string | null): string => {
      const start = new Date(enteredAt);
      const end = exitedAt ? new Date(exitedAt) : new Date();
      const diffMs = end.getTime() - start.getTime();
      const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
      if (diffHours < 24) return `${diffHours} ore`;
      const diffDays = Math.floor(diffHours / 24);
      return diffDays === 1 ? '1 zi' : `${diffDays} zile`;
    };

    const now = new Date();
    const twoHoursAgo = new Date(now.getTime() - 2 * 60 * 60 * 1000).toISOString();
    expect(formatDuration(twoHoursAgo, null)).toBe('2 ore');

    const threeDaysAgo = new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000).toISOString();
    const oneDayAgo = new Date(now.getTime() - 1 * 24 * 60 * 60 * 1000).toISOString();
    expect(formatDuration(threeDaysAgo, oneDayAgo)).toBe('2 zile');
  });

  it('stage colors match PIPELINE_STAGES definitions', () => {
    const stage = PIPELINE_STAGES.find((s) => s.value === 'negociere');
    expect(stage?.color).toBe('amber');
  });
});
