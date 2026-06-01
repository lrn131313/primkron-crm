/** Canonical Stripe plan codes. Keep in sync with `subscriptions.plan_code`. */
export type PlanCode = 'basic' | 'premium' | 'enterprise';

/**
 * Mapping from the canonical plan code to the user-facing tier label used across
 * the admin surface. Narrowed to `Record<PlanCode, string>` so the three tiers
 * are exhaustive at compile time. Keep in sync with `featurePlans.ts`.
 */
export const PLAN_LABEL: Record<PlanCode, string> = {
  basic: 'Silver',
  premium: 'Gold',
  enterprise: 'Platinum',
};

/**
 * Resolve a possibly-unknown / nullable plan code (e.g. straight from the DB) to
 * its tier label, falling back to the raw code, then '—'. Use this at call sites
 * that don't already have a `PlanCode`-typed value.
 */
export function planLabel(code: string | null | undefined): string {
  if (!code) return '—';
  return PLAN_LABEL[code as PlanCode] ?? code;
}
