import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import {
  FEATURE_LABELS,
  type FeatureKey,
  type PlanCode,
  planGrantsFeature,
} from '@/lib/featurePlans';
import { useAuth } from './useAuth';
import { useSubscriptionStatus } from './useSubscriptionStatus';

// Plan tier gating — typed hook that combines plan baseline + per-dealership
// override. Returns whether the current user's dealership unlocks `key`.
//
// For admin-defined arbitrary feature codes (override-only contract), use
// `useFeature` instead.
//
// Spec: docs/superpowers/specs/2026-05-18-plan-tier-gating-design.md

export type FeatureGateResult = {
  allowed: boolean;
  reason: 'allowed' | 'plan_required' | 'loading' | 'no_subscription';
  minPlan?: 'Gold' | 'Platinum';
  isLoading: boolean;
};

export function useFeatureGate(key: FeatureKey): FeatureGateResult {
  const { dealershipId, role } = useAuth();
  const { data: subscription, isLoading: subLoading } = useSubscriptionStatus();

  // saas_admin bypass — matches the convention in useFeature + useSubscriptionStatus
  const isAdmin = role === 'saas_admin';

  const { data: override, isLoading: overrideLoading } = useQuery({
    queryKey: ['dealership-feature-override', dealershipId, key],
    queryFn: async (): Promise<boolean | null> => {
      if (!dealershipId) return null;
      const { data, error } = await supabase
        .from('dealership_features')
        .select('enabled')
        .eq('dealership_id', dealershipId)
        .eq('feature_code', key)
        .maybeSingle();
      if (error) {
        console.error(`useFeatureGate: override fetch failed for ${key}`, error);
        return null;
      }
      return data?.enabled ?? null;
    },
    enabled: !!dealershipId && !isAdmin,
    staleTime: 5 * 60_000,
  });

  if (isAdmin) {
    return { allowed: true, reason: 'allowed', isLoading: false };
  }

  if (subLoading || overrideLoading) {
    return { allowed: false, reason: 'loading', isLoading: true };
  }

  // Override beats plan baseline
  if (override !== null && override !== undefined) {
    return {
      allowed: override,
      reason: override ? 'allowed' : 'plan_required',
      minPlan: FEATURE_LABELS[key].minPlan,
      isLoading: false,
    };
  }

  if (!subscription || !subscription.planCode) {
    return { allowed: false, reason: 'no_subscription', isLoading: false };
  }

  const allowed = planGrantsFeature(subscription.planCode as PlanCode, key);
  return {
    allowed,
    reason: allowed ? 'allowed' : 'plan_required',
    minPlan: FEATURE_LABELS[key].minPlan,
    isLoading: false,
  };
}
