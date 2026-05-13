/**
 * Pure helpers shared by every report hook. Framework-agnostic — no React,
 * no Supabase. Anything stateful belongs in a hook; anything that can be
 * derived from arguments alone belongs here.
 */

/** Whole-day difference between two ISO date strings, normalized at UTC midnight. */
export function daysBetween(a: string, b: string): number {
  const d1 = new Date(a);
  const d2 = new Date(b);
  const utc1 = Date.UTC(d1.getFullYear(), d1.getMonth(), d1.getDate());
  const utc2 = Date.UTC(d2.getFullYear(), d2.getMonth(), d2.getDate());
  return Math.round((utc2 - utc1) / 86_400_000);
}

/** Whole days from `date` (ISO) until "now", normalized at UTC midnight. */
export function daysAgo(date: string): number {
  const d = new Date(date);
  const now = new Date();
  const utcD = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  const utcNow = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((utcNow - utcD) / 86_400_000);
}

/** Two-decimal banker-friendly rounding for derived metrics. */
export const fmt = (n: number): number => Math.round(n * 100) / 100;

/**
 * Inclusive ISO-string-in-range check. `from` snaps to 00:00 local, `to` snaps
 * to 23:59:59.999 local — matches the date-preset semantics in ReportsIndex.
 * Null `dateStr` is treated as out-of-range (excluded from filtered metrics).
 */
export const inDateRange = (
  dateStr: string | null,
  from: Date | null,
  to: Date | null
): boolean => {
  if (!dateStr) return false;
  const d = new Date(dateStr);
  if (from) {
    const start = new Date(from);
    start.setHours(0, 0, 0, 0);
    if (d < start) return false;
  }
  if (to) {
    const end = new Date(to);
    end.setHours(23, 59, 59, 999);
    if (d > end) return false;
  }
  return true;
};

/**
 * Cap on Supabase report queries. A query that returns exactly this many rows
 * is almost certainly truncated; warnIfCapped surfaces it via Sentry so reports
 * stop silently dropping data once a dealership crosses the cap.
 */
export const LIMIT_CAP = 10000;

export const warnIfCapped = (table: string, data: unknown[] | null | undefined): void => {
  if (!data || data.length < LIMIT_CAP) return;
  const err = new Error(
    `Report query hit ${LIMIT_CAP}-row cap on ${table} — results truncated, paginate or filter`
  );
  if (typeof window !== 'undefined' && window.Sentry?.captureException) {
    window.Sentry.captureException(err, { extra: { table, cap: LIMIT_CAP } });
  }
  // RAPO-Q5: no console fallback. If Sentry isn't initialized (test env, SSR),
  // the warning is silently dropped — preferable to spamming stdout in CI/tests
  // and forbidden by the project's "no console.* in app code" rule.
};
