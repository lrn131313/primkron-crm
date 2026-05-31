import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export interface SubscriptionPlanRow {
  id: string;
  code: string;
  name: string;
  features: string[];
  priceRon: number;
  priceEur: number;
  billingInterval: string;
}

/**
 * All subscription plans with their plan-granted feature codes + list pricing.
 * Used by the dealer feature-access state (plan grant ∪ explicit override) and
 * by the Dashboard "Rapoarte" tab to estimate MRR (price × active dealers/plan).
 */
export function useSubscriptionPlans() {
  return useQuery({
    queryKey: ['admin', 'subscription-plans'],
    queryFn: async (): Promise<SubscriptionPlanRow[]> => {
      const { data, error } = await supabase
        .from('subscription_plans')
        .select('id, code, name, features, price_ron, price_eur, billing_interval');
      if (error) throw error;
      return (data ?? []).map((p) => ({
        id: p.id,
        code: p.code as string, // code is the subscription_plan_type enum; widen for the map key
        name: p.name,
        // features is jsonb (Json | null); narrow via Array.isArray then cast
        features: Array.isArray(p.features) ? (p.features as unknown as string[]) : [],
        // numeric columns arrive as strings from PostgREST; coerce to number
        priceRon: Number(p.price_ron ?? 0),
        priceEur: Number(p.price_eur ?? 0),
        billingInterval: p.billing_interval ?? 'monthly',
      }));
    },
    staleTime: 60_000,
  });
}
