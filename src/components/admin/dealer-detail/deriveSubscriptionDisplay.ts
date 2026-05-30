/**
 * Derives the display state of a dealer's subscription period, including the
 * 7-day grace window that mirrors `useSubscriptionStatus.ts` (full access for
 * 7 days past `current_period_end`). Pure function — `now` is injected so it is
 * deterministic and testable. Do NOT import the CRM hook here; this is the
 * admin-side read-only mirror of the same rule.
 */
const GRACE_MS = 7 * 24 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface SubDisplay {
  /** Whole days until `current_period_end` (negative once past it). null if no end date. */
  daysRemaining: number | null;
  /** Past `current_period_end` + 7-day grace, or status already 'expired'. */
  isExpired: boolean;
  /** Past `current_period_end` but still inside the 7-day grace window. */
  isInGrace: boolean;
  /** Whole days left in the grace window; null unless `isInGrace`. */
  graceDaysRemaining: number | null;
}

export function deriveSubscriptionDisplay(
  sub: { current_period_end: string | null; status: string } | null | undefined,
  now: number
): SubDisplay {
  if (!sub?.current_period_end) {
    return {
      daysRemaining: null,
      isExpired: sub?.status === 'expired',
      isInGrace: false,
      graceDaysRemaining: null,
    };
  }
  const end = new Date(sub.current_period_end).getTime();
  const graceEnd = end + GRACE_MS;
  const isExpired = sub.status === 'expired' || now >= graceEnd;
  const isInGrace = !isExpired && now >= end;
  return {
    daysRemaining: Math.ceil((end - now) / DAY_MS),
    isExpired,
    isInGrace,
    graceDaysRemaining: isInGrace ? Math.ceil((graceEnd - now) / DAY_MS) : null,
  };
}
