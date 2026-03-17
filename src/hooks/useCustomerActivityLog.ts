import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';

export interface ActivityLogEntry {
  id: string;
  action_type: string;
  entity_type: string | null;
  entity_id: string | null;
  description: string | null;
  user_name: string | null;
  created_at: string | null;
  metadata: Record<string, unknown> | null;
}

export function useCustomerActivityLog(customerId: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.customerActivityLog(customerId),
    queryFn: async () => {
      if (!customerId) return [];

      const { data, error } = await supabase
        .from('activity_log')
        .select(
          'id, action_type, entity_type, entity_id, description, user_name, created_at, metadata'
        )
        .eq('customer_id', customerId)
        .order('created_at', { ascending: false })
        .limit(50);

      if (error) throw error;
      return (data || []) as ActivityLogEntry[];
    },
    enabled: !!customerId,
  });
}
