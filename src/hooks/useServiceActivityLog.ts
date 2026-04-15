import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export interface ServiceActivityLogEntry {
  id: string;
  action_type: string;
  entity_type: string | null;
  entity_id: string | null;
  description: string | null;
  user_name: string | null;
  created_at: string | null;
}

export function useServiceActivityLog(serviceOrderId: string | null | undefined) {
  return useQuery({
    queryKey: ['service-activity-log', serviceOrderId],
    queryFn: async () => {
      if (!serviceOrderId) return [];

      const { data, error } = await supabase
        .from('activity_log')
        .select('id, action_type, entity_type, entity_id, description, user_name, created_at')
        .eq('entity_id', serviceOrderId)
        .eq('entity_type', 'service_orders')
        .order('created_at', { ascending: false })
        .limit(50);

      if (error) throw error;
      return (data || []) as ServiceActivityLogEntry[];
    },
    enabled: !!serviceOrderId,
  });
}
