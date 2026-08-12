/**
 * Câte locuri de agent are dealerul, după planul lui.
 *
 * De ce un tip separat şi nu un simplu `number | null`: `null` ar fi însemnat
 * DOUĂ lucruri diferite — „planul nu pune limită" (Platinum) şi „nu ştim, că
 * n-avem abonament". Prima variantă se afişează, a doua se tace. Un singur
 * `null` pentru amândouă ar fi afişat „fără limită" tocmai dealerului fără plan.
 *
 * Măsurat 2026-07-28 în `subscription_plans`: Silver `max_agents` = 2, Gold = 5,
 * Platinum = NULL. Până azi interfaţa scria „3 total" — o valoare scrisă de mână
 * (`const totalSeats = 3; // placeholder until Stripe`) care nu se potrivea cu
 * NICIUNUL dintre cele trei planuri.
 */

export type SeatLimit =
  /** Planul nu pune limită de agenţi (`subscription_plans.max_agents` e NULL). */
  | { kind: 'unlimited' }
  /** Planul permite exact `max` agenţi. */
  | { kind: 'limited'; max: number }
  /** N-avem abonament din care să citim — nu afirmăm nimic. */
  | { kind: 'unknown' };

/**
 * @param maxAgents `subscription_plans.max_agents` al planului curent.
 * @param hasPlan   dacă abonamentul chiar a adus un plan (join-ul poate fi gol).
 */
export function seatLimitFromPlan(
  maxAgents: number | null | undefined,
  hasPlan: boolean
): SeatLimit {
  if (!hasPlan) return { kind: 'unknown' };
  if (maxAgents === null || maxAgents === undefined) return { kind: 'unlimited' };
  return { kind: 'limited', max: maxAgents };
}

export interface SeatsDisplay {
  /** Textul de sub titlul „Locuri". */
  text: string;
  /** Procentul barei, sau `null` când nu există un total faţă de care să umpli. */
  progress: number | null;
}

/**
 * Câte locuri sunt luate, scris românește.
 *
 * Româna cere acord: 1 loc folosit · 2–19 locuri folosite · 20 de locuri
 * folosite. „1 locuri folosite” era ce se vedea pe ecran la un dealer cu un
 * singur agent — adică la aproape toți.
 */
function locuri(n: number): string {
  if (n === 1) return '1 loc folosit';
  if (n < 20) return `${n} locuri folosite`;
  return `${n} de locuri folosite`;
}

function membri(n: number): string {
  return n === 1 ? '1 membru activ' : n < 20 ? `${n} membri activi` : `${n} de membri activi`;
}

export function describeSeats(activeCount: number, seats: SeatLimit): SeatsDisplay {
  if (seats.kind === 'unknown') {
    return { text: membri(activeCount), progress: null };
  }
  if (seats.kind === 'unlimited') {
    return { text: `${locuri(activeCount)} · fără limită`, progress: null };
  }
  return {
    text: `${locuri(activeCount)} / ${seats.max} total`,
    progress: seats.max > 0 ? Math.min((activeCount / seats.max) * 100, 100) : 100,
  };
}
