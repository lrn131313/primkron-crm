import { describe, expect, it } from 'vitest';
import { describeSeats, seatLimitFromPlan } from '@/lib/subscription/seats';

describe('seatLimitFromPlan', () => {
  it('fără plan ⇒ „unknown", niciodată „fără limită"', () => {
    // Diferenţa contează: un dealer fără abonament nu are locuri nelimitate.
    expect(seatLimitFromPlan(null, false)).toEqual({ kind: 'unknown' });
    expect(seatLimitFromPlan(5, false)).toEqual({ kind: 'unknown' });
  });

  it('plan cu max_agents NULL ⇒ nelimitat (cazul Platinum)', () => {
    expect(seatLimitFromPlan(null, true)).toEqual({ kind: 'unlimited' });
    expect(seatLimitFromPlan(undefined, true)).toEqual({ kind: 'unlimited' });
  });

  it('planurile reale îşi păstrează numărul lor', () => {
    // Valorile din `subscription_plans` la 2026-07-28.
    expect(seatLimitFromPlan(2, true)).toEqual({ kind: 'limited', max: 2 }); // Silver
    expect(seatLimitFromPlan(5, true)).toEqual({ kind: 'limited', max: 5 }); // Gold
  });
});

describe('describeSeats', () => {
  it('limitat ⇒ „folosite / total" şi bară', () => {
    expect(describeSeats(2, { kind: 'limited', max: 5 })).toEqual({
      text: '2 locuri folosite / 5 total',
      progress: 40,
    });
  });

  it('depăşirea planului nu trece bara de 100%', () => {
    // Se poate întâmpla la downgrade: 3 agenţi activi pe un plan de 2 locuri.
    expect(describeSeats(3, { kind: 'limited', max: 2 })).toEqual({
      text: '3 locuri folosite / 2 total',
      progress: 100,
    });
  });

  it('nelimitat ⇒ fără numitor şi fără bară', () => {
    // O bară fără total n-ar avea ce să arate; goală ar sugera fals „mai ai loc
    // puţin", plină ar sugera fals „ai atins limita".
    expect(describeSeats(2, { kind: 'unlimited' })).toEqual({
      text: '2 locuri folosite · fără limită',
      progress: null,
    });
  });

  it('necunoscut ⇒ doar câţi membri sunt, fără să inventăm un total', () => {
    expect(describeSeats(2, { kind: 'unknown' })).toEqual({
      text: '2 membri activi',
      progress: null,
    });
  });
});
