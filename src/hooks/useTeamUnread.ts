import { useEffect } from 'react';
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
      const { data, error } = await supabase.rpc('get_unread_counts', {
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
    staleTime: 3_000,
    refetchInterval: 30_000,
  });

  // Realtime: listen on dealership-wide broadcast (bypasses RLS — SECURITY DEFINER trigger)
  useEffect(() => {
    if (!dealershipId || !profile?.id) return;

    const channel = supabase
      .channel(`dealership_msgs_${dealershipId}`)
      .on('broadcast', { event: 'new_message' }, (payload) => {
        const msg = payload.payload;
        if (typeof msg !== 'object' || msg === null) return;
        if ((msg as Record<string, unknown>).sender_id === profile.id) return;
        queryClient.invalidateQueries({
          queryKey: queryKeys.teamUnread(dealershipId),
        });
        queryClient.invalidateQueries({
          queryKey: queryKeys.teamChannels(dealershipId),
        });
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [dealershipId, profile?.id, queryClient]);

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
