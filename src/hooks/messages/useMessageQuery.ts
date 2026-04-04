import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';
import { type TeamMessage, PAGE_SIZE } from './types';

/**
 * Fetches paginated messages for a channel + last-read pointer.
 * READ only — no mutations, no realtime.
 */
export function useMessageQuery(channelId: string | null) {
  const { profile } = useAuth();
  const isEnabled = !!channelId && !!profile?.id;

  const { data, isLoading, fetchNextPage, hasNextPage, isFetchingNextPage } = useInfiniteQuery({
    queryKey: queryKeys.teamMessages(channelId || ''),
    queryFn: async ({ pageParam }: { pageParam: string | null }) => {
      let query = supabase
        .from('team_messages')
        .select('*')
        .eq('channel_id', channelId!)
        .is('deleted_at', null)
        .order('created_at', { ascending: false })
        .limit(PAGE_SIZE);

      if (pageParam) {
        query = query.lt('created_at', pageParam);
      }

      const { data: messages, error } = await query;
      if (error) throw error;

      // Fetch sender profiles separately (no PostgREST embed)
      const senderIds = [
        ...new Set(
          (messages || []).map((m) => m.sender_id as string | null).filter(Boolean) as string[]
        ),
      ];
      let senderMap = new Map<
        string,
        { id: string; full_name: string; avatar_url: string | null }
      >();
      if (senderIds.length > 0) {
        const { data: profiles } = await supabase
          .from('profiles')
          .select('id, full_name, avatar_url')
          .in('id', senderIds);
        if (profiles) {
          senderMap = new Map(profiles.map((p) => [p.id, p]));
        }
      }

      // Resolve reply_to references
      const messageMap = new Map(
        (messages || []).map((m: Record<string, unknown>) => [m.id as string, m])
      );
      const missingReplyIds = (messages || [])
        .map((m) => m.reply_to_id as string | null)
        .filter((id): id is string => !!id && !messageMap.has(id));

      let replyMap = new Map<string, { id: string; content: string; sender_id: string | null }>();
      if (missingReplyIds.length > 0) {
        const { data: replyMsgs } = await supabase
          .from('team_messages')
          .select('id, content, sender_id')
          .in('id', [...new Set(missingReplyIds)]);
        if (replyMsgs) {
          replyMap = new Map(replyMsgs.map((r) => [r.id, r]));
        }
      }

      return (messages || []).map((m: Record<string, unknown>) => {
        let reply_to = null;
        if (m.reply_to_id) {
          const replyId = m.reply_to_id as string;
          if (messageMap.has(replyId)) {
            const ref = messageMap.get(replyId) as Record<string, unknown>;
            reply_to = { id: ref.id, content: ref.content, sender_id: ref.sender_id };
          } else if (replyMap.has(replyId)) {
            reply_to = replyMap.get(replyId)!;
          }
        }
        const sender = m.sender_id ? senderMap.get(m.sender_id as string) || undefined : undefined;
        return { ...m, reply_to, sender } as TeamMessage;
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

  // Flatten + reverse for chronological display
  const messages: TeamMessage[] = (data?.pages || []).flat().reverse();

  // Last-read pointer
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
    enabled: isEnabled,
    staleTime: Infinity,
  });

  return {
    messages,
    isLoading,
    hasMore: !!hasNextPage,
    loadMore: fetchNextPage,
    isLoadingMore: isFetchingNextPage,
    lastReadMessageId: lastReadMessageId ?? null,
  };
}
