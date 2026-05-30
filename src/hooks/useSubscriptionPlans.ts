import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export interface SubscriptionPlanRow {
  id: string;
  code: string;
  name: string;
  features: string[];
}

/**
 * All subscription plans with their plan-granted feature codes. Used by the
 * Funcționalități matrix to compute each dealer's EFFECTIVE feature access
 * (plan grant ∪ explicit dealership_features override), not just explicit rows.
 */
export function useSubscriptionPlans() {
  return useQuery({
    queryKey: ['admin', 'subscription-plans'],
    queryFn: async (): Promise<SubscriptionPlanRow[]> => {
      const { data, error } = await supabase
        .from('subscription_plans')
        .select('id, code, name, features');
      if (error) throw error;
      return (data ?? []).map((p) => ({
        id: p.id,
        code: p.code as string, // code is the subscription_plan_type enum; widen for the map key
        name: p.name,
        // features is jsonb (Json | null); narrow via Array.isArray then cast
        features: Array.isArray(p.features) ? (p.features as unknown as string[]) : [],
      }));
    },
    staleTime: 60_000,
  });
}
