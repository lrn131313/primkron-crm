import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

import type { Json } from '@/integrations/supabase/types';
import { queryKeys } from '@/lib/queryKeys';

export interface DealActivityLogEntry {
  id: string;
  action_type: string;
  entity_type: string | null;
  entity_id: string | null;
  description: string | null;
  user_name: string | null;
  created_at: string | null;
  metadata: Json | null;
}

export function useDealActivityLog(dealId: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.dealActivityLog(dealId),
    queryFn: async () => {
      if (!dealId) return [];

      const { data, error } = await supabase
        .from('activity_log')
        .select(
          'id, action_type, entity_type, entity_id, description, user_name, created_at, metadata'
        )
        .eq('entity_id', dealId)
        .eq('entity_type', 'sales_pipeline')
        .order('created_at', { ascending: false })
        .limit(50);

      if (error) throw error;
      return (data || []) as DealActivityLogEntry[];
    },
    enabled: !!dealId,
  });
}
