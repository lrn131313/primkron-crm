import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { type FeatureKey, PLAN_FEATURES, type PlanCode } from '@/lib/featurePlans';
import { useAuth } from './useAuth';
import { useSubscriptionStatus } from './useSubscriptionStatus';

// Plan tier gating — returns the full set of features the current
// dealership unlocks (plan baseline ± dealership_features overrides).
//
// Use this in places that need to filter many items by feature in a
// single render pass (sidebar, activity log, dashboard widgets) so we
// don't fire one override query per item.
//
// For single-feature checks (route guards, individual tabs) use
// `useFeatureGate(key)` instead — it's structured to return a
// per-feature reason and minPlan.

const ALL_KEYS: FeatureKey[] = [...PLAN_FEATURES.enterprise];

export function useAllowedFeatures(): {
  allowed: Set<FeatureKey>;
  isLoading: boolean;
} {
  const { dealershipId, role } = useAuth();
  const { data: subscription, isLoading: subLoading } = useSubscriptionStatus();
  const isAdmin = role === 'saas_admin';

  const { data: overrides, isLoading: overridesLoading } = useQuery({
    queryKey: ['dealership-features-all', dealershipId],
    queryFn: async (): Promise<Array<{ feature_code: string; enabled: boolean | null }>> => {
      if (!dealershipId) return [];
      const { data, error } = await supabase
        .from('dealership_features')
        .select('feature_code, enabled')
        .eq('dealership_id', dealershipId);
      if (error) {
        console.error('useAllowedFeatures: overrides fetch failed', error);
        return [];
      }
      return data ?? [];
    },
    enabled: !!dealershipId && !isAdmin,
    staleTime: 5 * 60_000,
  });

  if (isAdmin) {
    return { allowed: new Set(ALL_KEYS), isLoading: false };
  }

  if (subLoading || overridesLoading) {
    return { allowed: new Set(), isLoading: true };
  }

  const planCode = subscription?.planCode as PlanCode | undefined;
  const baseline: readonly FeatureKey[] = planCode ? PLAN_FEATURES[planCode] : [];
  const result = new Set<FeatureKey>(baseline);

  for (const row of overrides ?? []) {
    const key = row.feature_code as FeatureKey;
    // Only honor overrides for known FeatureKeys — `dealership_features`
    // can also hold admin-defined ad-hoc codes that aren't part of the
    // plan tier gating system.
    if (!ALL_KEYS.includes(key)) continue;
    if (row.enabled === true) result.add(key);
    else if (row.enabled === false) result.delete(key);
  }

  return { allowed: result, isLoading: false };
}
