import { describe, expect, it } from 'vitest';
import { deriveSubscriptionDisplay } from '../deriveSubscriptionDisplay';

const NOW = new Date('2026-05-30T12:00:00Z').getTime();
const DAY = 24 * 60 * 60 * 1000;

describe('deriveSubscriptionDisplay', () => {
  it('active subscription with a future period end', () => {
    const end = new Date(NOW + 10 * DAY).toISOString();
    const r = deriveSubscriptionDisplay({ current_period_end: end, status: 'active' }, NOW);
    expect(r.daysRemaining).toBe(10);
    expect(r.isInGrace).toBe(false);
    expect(r.isExpired).toBe(false);
    expect(r.graceDaysRemaining).toBeNull();
  });

  it('period ended 3 days ago → inside the 7-day grace window', () => {
    const end = new Date(NOW - 3 * DAY).toISOString();
    const r = deriveSubscriptionDisplay({ current_period_end: end, status: 'active' }, NOW);
    expect(r.isInGrace).toBe(true);
    expect(r.isExpired).toBe(false);
    expect(r.graceDaysRemaining).toBe(4);
    expect(r.daysRemaining).toBe(-3);
  });

  it('period ended 10 days ago → fully expired (past grace)', () => {
    const end = new Date(NOW - 10 * DAY).toISOString();
    const r = deriveSubscriptionDisplay({ current_period_end: end, status: 'active' }, NOW);
    expect(r.isExpired).toBe(true);
    expect(r.isInGrace).toBe(false);
    expect(r.graceDaysRemaining).toBeNull();
  });

  it("status 'expired' is expired even with a future end date", () => {
    const end = new Date(NOW + 5 * DAY).toISOString();
    const r = deriveSubscriptionDisplay({ current_period_end: end, status: 'expired' }, NOW);
    expect(r.isExpired).toBe(true);
    expect(r.isInGrace).toBe(false);
  });

  it('null period end → no remaining/grace, expired only when status says so', () => {
    expect(deriveSubscriptionDisplay({ current_period_end: null, status: 'active' }, NOW)).toEqual({
      daysRemaining: null,
      isExpired: false,
      isInGrace: false,
      graceDaysRemaining: null,
    });
    expect(deriveSubscriptionDisplay(null, NOW).isExpired).toBe(false);
    expect(
      deriveSubscriptionDisplay({ current_period_end: null, status: 'expired' }, NOW).isExpired
    ).toBe(true);
  });
});
