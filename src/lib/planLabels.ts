/**
 * Mapping from the canonical Stripe plan code (`basic`/`premium`/`enterprise`)
 * to the user-facing tier label used across the admin surface.
 *
 * Keep in sync with `subscriptions.plan_code` enum + `featurePlans.ts`.
 */
export const PLAN_LABEL: Record<string, string> = {
  basic: 'Silver',
  premium: 'Gold',
  enterprise: 'Platinum',
};
