import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';

/**
 * Returns whether the current dealership's active subscription includes
 * the `whatsapp_integration` feature flag.
 */
export const useWhatsAppFeatureAccess = () => {
  const { dealershipId } = useAuth();

  return useQuery({
    queryKey: queryKeys.whatsappFeatureAccess(dealershipId ?? undefined),
    queryFn: async () => {
      if (!dealershipId) return { enabled: false };

      const { data, error } = await supabase
        .from('subscriptions')
        .select('subscription_plans!inner(features, code)')
        .eq('dealership_id', dealershipId)
        .in('status', ['trial', 'active', 'suspended'])
        .order('current_period_end', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error) throw error;

      const plan = data?.subscription_plans;
      const features = Array.isArray(plan) ? plan[0]?.features : plan?.features;

      const enabled = Array.isArray(features) && features.includes('whatsapp_integration');
      return { enabled };
    },
    enabled: Boolean(dealershipId),
    staleTime: 5 * 60 * 1000,
  });
};
