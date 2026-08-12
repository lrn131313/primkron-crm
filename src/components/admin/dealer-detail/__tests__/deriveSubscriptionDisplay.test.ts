import { describe, expect, it } from 'vitest';
import { deriveSubscriptionDisplay } from '../deriveSubscriptionDisplay';

const NOW = new Date('2026-05-30T12:00:00Z').getTime();
const DAY = 24 * 60 * 60 * 1000;

/**
 * Oglinda de administrare a regulii de acces.
 *
 * 🟥 Testele de aici probau o fereastră de graţie de 7 zile peste perioada
 * plătită. Scoasă pe 12 aug 2026: accesul se opreşte exact când se termină ce
 * s-a plătit. „Grace" înseamnă acum altceva — a ANULAT, dar îşi duce la capăt
 * zilele cumpărate.
 */
describe('deriveSubscriptionDisplay', () => {
  it('abonament activ, cu perioada încă în curs', () => {
    const end = new Date(NOW + 10 * DAY).toISOString();
    const r = deriveSubscriptionDisplay({ current_period_end: end, status: 'active' }, NOW);
    expect(r.daysRemaining).toBe(10);
    expect(r.isInGrace).toBe(false);
    expect(r.isExpired).toBe(false);
    expect(r.graceDaysRemaining).toBeNull();
  });

  it('perioada s-a terminat acum 3 zile → expirat, fără prelungire', () => {
    const end = new Date(NOW - 3 * DAY).toISOString();
    const r = deriveSubscriptionDisplay({ current_period_end: end, status: 'active' }, NOW);
    expect(r.isExpired).toBe(true);
    expect(r.isInGrace).toBe(false);
    expect(r.graceDaysRemaining).toBeNull();
    expect(r.daysRemaining).toBe(-3);
  });

  /* Graniţa exactă: în ziua în care se termină perioada plătită, accesul e gata. */
  it('chiar în clipa în care se încheie perioada → expirat', () => {
    const end = new Date(NOW).toISOString();
    const r = deriveSubscriptionDisplay({ current_period_end: end, status: 'active' }, NOW);
    expect(r.isExpired).toBe(true);
  });

  it('a anulat, dar mai are zile plătite → le duce la capăt', () => {
    const end = new Date(NOW + 4 * DAY).toISOString();
    const r = deriveSubscriptionDisplay({ current_period_end: end, status: 'cancelled' }, NOW);
    expect(r.isExpired).toBe(false);
    expect(r.isInGrace).toBe(true);
    expect(r.graceDaysRemaining).toBe(4);
  });

  it('a anulat şi zilele plătite s-au terminat → expirat', () => {
    const end = new Date(NOW - 1 * DAY).toISOString();
    const r = deriveSubscriptionDisplay({ current_period_end: end, status: 'cancelled' }, NOW);
    expect(r.isExpired).toBe(true);
    expect(r.isInGrace).toBe(false);
  });

  it('starea „expired" e expirată chiar cu o dată în viitor', () => {
    const end = new Date(NOW + 5 * DAY).toISOString();
    const r = deriveSubscriptionDisplay({ current_period_end: end, status: 'expired' }, NOW);
    expect(r.isExpired).toBe(true);
    expect(r.isInGrace).toBe(false);
  });

  it('fără dată de sfârşit → nu afirmăm nimic, doar starea scrisă', () => {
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
