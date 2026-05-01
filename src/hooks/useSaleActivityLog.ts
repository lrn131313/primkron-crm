import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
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

const PAGE_SIZE = 50;

export function useSaleActivityLog(
  saleId: string | null | undefined,
  enabled = true,
  limit = PAGE_SIZE,
  entityTypes?: string[]
) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!saleId || !enabled) return;
    let cancelled = false;

    const channel = supabase
      .channel(`sale-activity-log-${saleId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'activity_log',
          filter: `sale_id=eq.${saleId}`,
        },
        () => {
          if (cancelled) return;
          queryClient.invalidateQueries({
            queryKey: queryKeys.saleActivityLog(saleId),
          });
        }
      )
      .subscribe();

    return () => {
      cancelled = true;
      supabase.removeChannel(channel);
    };
  }, [saleId, enabled, queryClient]);

  return useQuery({
    queryKey: [...queryKeys.saleActivityLog(saleId), limit, entityTypes],
    queryFn: async () => {
      if (!saleId) return { items: [] as ActivityLogEntry[], hasMore: false };

      let query = supabase
        .from('activity_log')
        .select(
          'id, action_type, entity_type, entity_id, description, user_name, created_at, metadata'
        )
        .eq('sale_id', saleId)
        .order('created_at', { ascending: false })
        .limit(limit + 1);

      if (entityTypes && entityTypes.length > 0) {
        query = query.in('entity_type', entityTypes);
      }

      const { data, error } = await query;

      if (error) throw error;
      const rows = (data || []) as ActivityLogEntry[];
      return { items: rows.slice(0, limit), hasMore: rows.length > limit };
    },
    enabled: !!saleId && enabled,
    staleTime: 30_000,
    placeholderData: (prev) => prev,
  });
}

export { PAGE_SIZE };
