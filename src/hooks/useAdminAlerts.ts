import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export type AlertCategory =
  | 'emailsBounced'
  | 'trialExpiringSoon'
  | 'pendingApproval'
  | 'templatesPending';

export function useAdminAlertDetail(category: AlertCategory | null) {
  return useQuery({
    queryKey: ['admin-alert-detail', category],
    queryFn: async () => {
      if (!category) return null;
      const { data, error } = await supabase.rpc('admin_alerts_detail', {
        p_category: category,
      });
      if (error) throw error;
      return data as unknown[];
    },
    enabled: !!category,
    staleTime: 30_000,
  });
}
