import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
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

interface UseDealActivityLogOptions {
  enabled?: boolean;
}

export function useDealActivityLog(
  dealId: string | null | undefined,
  options: UseDealActivityLogOptions = {}
) {
  const { profile } = useAuth();

  return useQuery({
    queryKey: queryKeys.dealActivityLog(dealId),
    queryFn: async () => {
      if (!dealId || !profile?.dealership_id) return [];

      const { data, error } = await supabase
        .from('activity_log')
        .select(
          'id, action_type, entity_type, entity_id, description, user_name, created_at, metadata'
        )
        .eq('entity_id', dealId)
        .eq('entity_type', 'sales_pipeline')
        .eq('dealership_id', profile.dealership_id)
        .order('created_at', { ascending: false })
        .limit(50);

      if (error) throw error;
      return (data || []) as DealActivityLogEntry[];
    },
    enabled: !!dealId && !!profile?.dealership_id && (options.enabled ?? true),
    // F5: activity log is append-only — every mutation that writes a new
    // entry already invalidates this key, so stale-time can be longer
    // without risking out-of-date UI.
    staleTime: 30_000,
  });
}
