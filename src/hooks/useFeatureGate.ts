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
  reason: 'allowed' | 'plan_required' | 'disabled_by_override' | 'loading' | 'no_subscription';
  minPlan?: 'Gold' | 'Platinum';
  isLoading: boolean;
};

const PLAN_CODES: PlanCode[] = ['basic', 'premium', 'enterprise'];

function isValidPlanCode(value: unknown): value is PlanCode {
  return typeof value === 'string' && (PLAN_CODES as string[]).includes(value);
}

export function useFeatureGate(key: FeatureKey): FeatureGateResult {
  const { dealershipId, role } = useAuth();
  const { data: subscription, isLoading: subLoading } = useSubscriptionStatus();

  // saas_admin bypass — matches the convention in useFeature + useSubscriptionStatus
  const isAdmin = role === 'saas_admin';

  const {
    data: override,
    isLoading: overrideLoading,
    isError: overrideError,
  } = useQuery({
    queryKey: ['dealership-feature-override', dealershipId, key],
    queryFn: async (): Promise<boolean | null> => {
      if (!dealershipId) return null;
      const { data, error } = await supabase
        .from('dealership_features')
        .select('enabled')
        .eq('dealership_id', dealershipId)
        .eq('feature_code', key)
        .maybeSingle();
      // Don't swallow — let React Query retry + surface isError so the
      // hook can fail closed instead of silently allowing the feature
      // when an explicit `enabled=false` override exists.
      if (error) throw error;
      return data?.enabled ?? null;
    },
    enabled: !!dealershipId && !isAdmin,
    staleTime: 5 * 60_000,
    retry: 1,
  });

  if (isAdmin) {
    return { allowed: true, reason: 'allowed', isLoading: false };
  }

  // Auth still resolving — useSubscriptionStatus disables when dealershipId
  // is null, so without this guard we'd return no_subscription before auth
  // has even loaded the user's profile.
  if (!dealershipId) {
    return { allowed: false, reason: 'loading', isLoading: true };
  }

  // Fail closed on override fetch error — we don't know if the dealership
  // has an explicit `enabled=false` override, so don't risk falsely
  // allowing. UI shows skeleton via isLoading.
  if (overrideError) {
    return { allowed: false, reason: 'loading', isLoading: true };
  }

  if (subLoading || overrideLoading) {
    return { allowed: false, reason: 'loading', isLoading: true };
  }

  // Override beats plan baseline
  if (override === true) {
    return {
      allowed: true,
      reason: 'allowed',
      minPlan: FEATURE_LABELS[key]?.minPlan,
      isLoading: false,
    };
  }
  if (override === false) {
    return {
      allowed: false,
      reason: 'disabled_by_override',
      minPlan: FEATURE_LABELS[key]?.minPlan,
      isLoading: false,
    };
  }

  if (!subscription || !subscription.planCode) {
    return { allowed: false, reason: 'no_subscription', isLoading: false };
  }

  if (!isValidPlanCode(subscription.planCode)) {
    // Unknown plan code in DB (corrupted enum or unmigrated row). Fail
    // closed — a bad row must not accidentally grant access.
    console.error(
      `useFeatureGate: unexpected planCode "${subscription.planCode}" — failing closed`
    );
    return { allowed: false, reason: 'no_subscription', isLoading: false };
  }

  const allowed = planGrantsFeature(subscription.planCode, key);
  return {
    allowed,
    reason: allowed ? 'allowed' : 'plan_required',
    minPlan: FEATURE_LABELS[key]?.minPlan,
    isLoading: false,
  };
}
