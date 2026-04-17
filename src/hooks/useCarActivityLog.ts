import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';
import type { ActivityLogEntry } from './useCustomerActivityLog';

// Mirror of useCustomerActivityLog — kept API-identical so CarActivityTab
// can share the same component pattern as Customer ActivityTab.
// Diff: filters activity_log by car_id (not customer_id).
const PAGE_SIZE = 50;

export function useCarActivityLog(
  carId: string | null | undefined,
  enabled = true,
  limit = PAGE_SIZE,
  entityTypes?: string[]
) {
  const queryClient = useQueryClient();

  // Realtime subscription — auto-refresh on new activity from other users
  useEffect(() => {
    if (!carId || !enabled) return;
    let cancelled = false;

    const channel = supabase
      .channel(`car-activity-log-${carId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'activity_log',
          filter: `car_id=eq.${carId}`,
        },
        () => {
          if (cancelled) return;
          queryClient.invalidateQueries({
            queryKey: queryKeys.carActivityLog(carId),
          });
        }
      )
      .subscribe();

    return () => {
      cancelled = true;
      supabase.removeChannel(channel);
    };
  }, [carId, enabled, queryClient]);

  return useQuery({
    queryKey: [...queryKeys.carActivityLog(carId), limit, entityTypes],
    queryFn: async ({ signal }) => {
      if (!carId) return { items: [] as ActivityLogEntry[], hasMore: false };

      let query = supabase
        .from('activity_log')
        .select(
          'id, action_type, entity_type, entity_id, description, user_name, created_at, metadata'
        )
        .eq('car_id', carId)
        .abortSignal(signal)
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
    enabled: !!carId && enabled,
    staleTime: 30_000,
    placeholderData: (prev) => prev,
  });
}

export { PAGE_SIZE };
