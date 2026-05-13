import { useInfiniteQuery } from '@tanstack/react-query';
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

const PAGE_SIZE = 50;

/** Infinite-scroll activity log for a service order. Page size = 50, ordered
 *  by created_at DESC, key-set paginated on (created_at, id) to keep the
 *  page boundary stable across writes (SVC-Q4). */
export function useServiceActivityLog(serviceOrderId: string | null | undefined) {
  return useInfiniteQuery<
    {
      rows: ServiceActivityLogEntry[];
      nextCursor: { created_at: string; id: string } | null;
    },
    Error
  >({
    queryKey: ['service-activity-log', serviceOrderId],
    enabled: !!serviceOrderId,
    initialPageParam: null,
    queryFn: async ({ pageParam }) => {
      if (!serviceOrderId) return { rows: [], nextCursor: null };
      let query = supabase
        .from('activity_log')
        .select('id, action_type, entity_type, entity_id, description, user_name, created_at')
        .eq('entity_id', serviceOrderId)
        .eq('entity_type', 'service_orders')
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .limit(PAGE_SIZE);

      if (pageParam) {
        const cursor = pageParam as { created_at: string; id: string };
        // (created_at, id) < (cursor.created_at, cursor.id)
        query = query.or(
          `created_at.lt.${cursor.created_at},and(created_at.eq.${cursor.created_at},id.lt.${cursor.id})`
        );
      }

      const { data, error } = await query;
      if (error) throw error;
      const rows = (data || []) as ServiceActivityLogEntry[];
      const last = rows[rows.length - 1];
      const nextCursor =
        rows.length === PAGE_SIZE && last?.created_at && last?.id
          ? { created_at: last.created_at, id: last.id }
          : null;
      return { rows, nextCursor };
    },
    getNextPageParam: (lastPage) => lastPage.nextCursor,
  });
}
