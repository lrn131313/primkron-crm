import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';

/**
 * Returns the global set of user_ids that have the `owner` role.
 *
 * Note: `user_roles` has no `dealership_id` column — owner is a global flag.
 * Consumers should pair this with task.dealership_id elsewhere if they need
 * per-dealership context. The set is cached for 5 minutes (rarely changes).
 *
 * Extracted from three identical inline queries in `useTasks`,
 * `useTasksPaginated`, and `TaskDetailPage` so the cache key + staleTime
 * stay in lock-step.
 */
export function useOwnerIds() {
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;

  const { data: ownerIds = new Set<string>() } = useQuery({
    queryKey: ['owner-ids', dealershipId],
    queryFn: async ({ signal }) => {
      if (!dealershipId) return new Set<string>();
      const { data } = await supabase
        .from('user_roles')
        .select('user_id')
        .in('role', ['owner'])
        .abortSignal(signal);
      return new Set((data ?? []).map((r) => r.user_id));
    },
    enabled: !!dealershipId,
    staleTime: 5 * 60 * 1000,
  });

  return ownerIds;
}
