import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';

export interface TeamMessage {
  id: string;
  channel_id: string;
  sender_id: string | null;
  dealership_id: string;
  content: string;
  reply_to_id: string | null;
  attachment_url: string | null;
  attachment_type: string | null;
  attachment_name: string | null;
  attachment_size_bytes: number | null;
  created_at: string;
  updated_at: string | null;
  deleted_at: string | null;
  sender?: {
    id: string;
    full_name: string;
    avatar_url: string | null;
  };
  reply_to?: {
    id: string;
    content: string;
    sender_id: string | null;
  } | null;
}

const PAGE_SIZE = 50;

export function useTeamMessages(channelId: string | null) {
  const { profile, dealershipId } = useAuth();
  const queryClient = useQueryClient();
  const isEnabled = !!channelId && !!profile?.id;

  const { data, isLoading, fetchNextPage, hasNextPage, isFetchingNextPage } = useInfiniteQuery({
    queryKey: queryKeys.teamMessages(channelId || ''),
    queryFn: async ({ pageParam }: { pageParam: string | null }) => {
      let query = (supabase as any)
        .from('team_messages')
        .select(`
          *,
          sender:profiles!team_messages_sender_id_fkey(id, full_name, avatar_url),
          reply_to:team_messages!team_messages_reply_to_id_fkey(id, content, sender_id)
        `)
        .eq('channel_id', channelId!)
        .is('deleted_at', null)
        .order('created_at', { ascending: false })
        .limit(PAGE_SIZE);

      if (pageParam) {
        query = query.lt('created_at', pageParam);
      }

      const { data: messages, error } = await query;
      if (error) throw error;
      return (messages || []) as TeamMessage[];
    },
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage: TeamMessage[]) => {
      if (lastPage.length < PAGE_SIZE) return undefined;
      return lastPage[lastPage.length - 1]?.created_at || undefined;
    },
    enabled: isEnabled,
    staleTime: 30_000,
  });

  // Flatten pages into single array, reversed for chronological display
  const messages: TeamMessage[] = (data?.pages || []).flat().reverse();

  // Subscribe to realtime broadcasts for this channel
  useEffect(() => {
    if (!channelId) return;

    const channel = supabase.channel(`team_channel_${channelId}`);
    channel
      .on('broadcast', { event: 'new_message' }, () => {
        queryClient.invalidateQueries({
          queryKey: queryKeys.teamMessages(channelId),
        });
        queryClient.invalidateQueries({
          queryKey: queryKeys.teamUnread(dealershipId || ''),
        });
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [channelId, queryClient, dealershipId]);

  // Mark channel as read
  const markAsRead = useCallback(async () => {
    if (!channelId || messages.length === 0) return;
    const lastMessage = messages[messages.length - 1];
    if (!lastMessage) return;

    await (supabase as any).rpc('mark_channel_read', {
      p_channel_id: channelId,
      p_last_message_id: lastMessage.id,
    });

    queryClient.invalidateQueries({
      queryKey: queryKeys.teamUnread(dealershipId || ''),
    });
  }, [channelId, messages, queryClient, dealershipId]);

  return {
    messages,
    isLoading,
    hasMore: !!hasNextPage,
    loadMore: fetchNextPage,
    isLoadingMore: isFetchingNextPage,
    markAsRead,
  };
}
