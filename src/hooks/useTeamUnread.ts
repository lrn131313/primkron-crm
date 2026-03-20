import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';

interface UnreadCounts {
  [channelId: string]: number;
}

export function useTeamUnread() {
  const { dealershipId, profile } = useAuth();
  const queryClient = useQueryClient();
  const isEnabled = !!dealershipId && !!profile?.id;

  const { data: channelUnread = {} as UnreadCounts, isLoading } = useQuery({
    queryKey: queryKeys.teamUnread(dealershipId || ''),
    queryFn: async (): Promise<UnreadCounts> => {
      if (!dealershipId) return {};
      const { data, error } = await (supabase.rpc as any)('get_unread_counts', {
        p_dealership_id: dealershipId,
      });
      if (error) throw error;
      const counts: UnreadCounts = {};
      for (const row of data || []) {
        counts[row.channel_id] = Number(row.unread_count);
      }
      return counts;
    },
    enabled: isEnabled,
    staleTime: 30_000,
    refetchInterval: 60_000,
  });

  const totalUnread = Object.values(channelUnread).reduce((sum, c) => sum + c, 0);

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: queryKeys.teamUnread(dealershipId || '') });
  };

  return {
    channelUnread,
    totalUnread,
    isLoading,
    invalidate,
  };
}
