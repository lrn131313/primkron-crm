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
    // Valorile din `subscription_plans` la 2026-08-12, după alinierea la oferta
    // publică: Silver şi Gold vând amândouă „5 utilizatori incluşi", Platinum
    // nelimitat. (Până atunci baza spunea Silver = 2 — vezi migrarea
    // `20260812213645` şi `scripts/verifica-plafoanele-planurilor.py`.)
    expect(seatLimitFromPlan(5, true)).toEqual({ kind: 'limited', max: 5 }); // Silver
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

  it('🟥 un singur loc se scrie la singular — „1 locuri folosite" era pe ecran', () => {
    // Cazul cel mai des întâlnit: dealerul cu UN agent. Văzut pe
    // localhost:8080/setari/echipa înainte de reparaţie.
    expect(describeSeats(1, { kind: 'unlimited' }).text).toBe('1 loc folosit · fără limită');
    expect(describeSeats(1, { kind: 'limited', max: 5 }).text).toBe('1 loc folosit / 5 total');
    expect(describeSeats(1, { kind: 'unknown' }).text).toBe('1 membru activ');
  });

  it('peste 19, româna cere „de": 20 DE locuri', () => {
    expect(describeSeats(20, { kind: 'unlimited' }).text).toBe(
      '20 de locuri folosite · fără limită'
    );
    expect(describeSeats(19, { kind: 'unlimited' }).text).toBe('19 locuri folosite · fără limită');
  });

  it('zero locuri nu se scrie la singular', () => {
    expect(describeSeats(0, { kind: 'limited', max: 5 }).text).toBe('0 locuri folosite / 5 total');
  });
});
