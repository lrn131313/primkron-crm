import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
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
      let query = supabase
        .from('team_messages')
        .select(`
          *,
          sender:profiles!team_messages_sender_profile_fkey(id, full_name, avatar_url)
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

      // Resolve reply_to references from the same result set
      const messageMap = new Map((messages || []).map((m: any) => [m.id, m]));
      return (messages || []).map((m: any) => {
        let reply_to = null;
        if (m.reply_to_id && messageMap.has(m.reply_to_id)) {
          const ref = messageMap.get(m.reply_to_id);
          reply_to = { id: ref.id, content: ref.content, sender_id: ref.sender_id };
        }
        return { ...m, reply_to } as TeamMessage;
      });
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

  // Get last_read_message_id for this channel to show "new messages" separator
  const { data: lastReadMessageId } = useQuery({
    queryKey: ['last-read', channelId, profile?.id],
    queryFn: async () => {
      if (!channelId || !profile?.id) return null;
      const { data: row, error } = await supabase
        .from('team_channel_members')
        .select('last_read_message_id')
        .eq('channel_id', channelId)
        .eq('user_id', profile.id)
        .maybeSingle();
      if (error) return null;
      return row?.last_read_message_id as string | null;
    },
    enabled: !!channelId && !!profile?.id,
    staleTime: Infinity, // Only fetch once per channel visit
  });

  // Subscribe to realtime postgres_changes for this channel
  useEffect(() => {
    if (!channelId) return;

    const channel = supabase
      .channel(`team_messages_${channelId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'team_messages',
          filter: `channel_id=eq.${channelId}`,
        },
        () => {
          queryClient.invalidateQueries({
            queryKey: queryKeys.teamMessages(channelId),
          });
          // teamUnread invalidation handled by useTeamUnread broadcast listener
        }
      )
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

    await supabase.rpc('mark_channel_read', {
      p_channel_id: channelId,
      p_last_message_id: lastMessage.id,
    });

    queryClient.invalidateQueries({
      queryKey: queryKeys.teamUnread(dealershipId || ''),
    });
    // Update last-read pointer so "Mesaje noi" divider disappears
    queryClient.setQueryData(['last-read', channelId, profile?.id], lastMessage.id);
  }, [channelId, messages, queryClient, dealershipId, profile?.id]);

  // Find first unread message
  const lastReadIndex = lastReadMessageId
    ? messages.findIndex((m) => m.id === lastReadMessageId)
    : -1;
  const firstUnreadIdx =
    lastReadIndex === -1
      ? lastReadMessageId
        ? -1
        : messages.length > 0
          ? 0
          : -1 // No pointer found: all unread if no lastRead, none if lastRead not in current page
      : lastReadIndex + 1 < messages.length
        ? lastReadIndex + 1
        : -1;

  return {
    messages,
    isLoading,
    hasMore: !!hasNextPage,
    loadMore: fetchNextPage,
    isLoadingMore: isFetchingNextPage,
    markAsRead,
    firstUnreadMessageId: firstUnreadIdx >= 0 ? (messages[firstUnreadIdx]?.id ?? null) : null,
    lastReadMessageId: lastReadMessageId ?? null,
  };
}
