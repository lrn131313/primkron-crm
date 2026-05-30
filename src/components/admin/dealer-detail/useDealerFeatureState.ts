import { useMemo } from 'react';
import { useDealershipFeatures } from '@/hooks/useAdminData';
import { useSubscriptionPlans } from '@/hooks/useSubscriptionPlans';

/** Per-(dealer, feature) entitlement state. Grant-extra-only model: no blocking. */
export type FeatureState = 'plan' | 'granted' | 'available';

/**
 * Resolves a dealer's entitlement for any feature code, shared across the admin
 * dealer-detail tabs (Module, Integrări, Documente). A feature is:
 * - `plan`: included by the dealer's subscription plan → locked ON, cannot disable
 * - `granted`: enabled by an explicit per-dealer override (dealership_features row)
 * - `available`: neither → admin may grant it
 */
export function useDealerFeatureState(dealershipId: string, planCode: string | null) {
  const { data: plans = [], isLoading: plansLoading } = useSubscriptionPlans();
  const { data: dealershipFeatures = [], isLoading: dfLoading } = useDealershipFeatures();

  const planFeatures = useMemo(() => {
    const plan = plans.find((p) => p.code === planCode);
    return new Set(plan?.features ?? []);
  }, [plans, planCode]);

  const overrideMap = useMemo(() => {
    const m = new Map<string, boolean>();
    for (const df of dealershipFeatures) {
      if (df.dealership_id === dealershipId) m.set(df.feature_code, !!df.enabled);
    }
    return m;
  }, [dealershipFeatures, dealershipId]);

  const stateOf = useMemo(
    () =>
      (code: string): FeatureState => {
        if (planFeatures.has(code)) return 'plan';
        if (overrideMap.get(code) === true) return 'granted';
        return 'available';
      },
    [planFeatures, overrideMap]
  );

  return { stateOf, isLoading: plansLoading || dfLoading };
}
