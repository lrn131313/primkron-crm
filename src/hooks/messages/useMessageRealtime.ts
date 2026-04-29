import { type InfiniteData, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';
import { type TeamMessage } from './types';

/**
 * Push-model realtime: INSERT/UPDATE/DELETE → cache mutations.
 * Zero refetch — appends/removes directly in React Query cache.
 * Multi-device safe — deduplicates by ID + content match.
 */
export function useMessageRealtime(channelId: string | null) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!channelId) return;

    const channel = supabase
      .channel(`team_messages_${channelId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'team_messages',
          filter: `channel_id=eq.${channelId}`,
        },
        (payload) => {
          const newMsg = payload.new as Record<string, unknown>;
          const senderId = newMsg.sender_id as string | null;

          // Fetch only sender profile (use payload for message data)
          const fetchSender = senderId
            ? supabase
                .from('profiles')
                .select('id, full_name, avatar_url')
                .eq('id', senderId)
                .single()
            : Promise.resolve({ data: null });

          fetchSender.then((senderRes) => {
            const fullMsg: TeamMessage = {
              ...(newMsg as unknown as TeamMessage),
              sender: senderRes.data || undefined,
            };

            // Resolve reply_to from cache
            if (fullMsg.reply_to_id) {
              const cached = queryClient.getQueryData<InfiniteData<TeamMessage[]>>(
                queryKeys.teamMessages(channelId)
              );
              if (cached) {
                for (const page of cached.pages) {
                  const ref = page.find((m) => m.id === fullMsg.reply_to_id);
                  if (ref) {
                    fullMsg.reply_to = {
                      id: ref.id,
                      content: ref.content,
                      sender_id: ref.sender_id,
                    };
                    break;
                  }
                }
              }
            }

            queryClient.setQueryData<InfiniteData<TeamMessage[]>>(
              queryKeys.teamMessages(channelId),
              (old) => {
                if (!old) return old;
                // Deduplicate: by real ID or optimistic match (content + sender)
                const exists = old.pages.some((page) =>
                  page.some(
                    (m) =>
                      m.id === fullMsg.id ||
                      (m.id.startsWith('optimistic-') &&
                        m.sender_id === fullMsg.sender_id &&
                        m.content === fullMsg.content)
                  )
                );
                if (exists) return old;
                const newPages = [...old.pages];
                newPages[0] = [fullMsg, ...(newPages[0] || [])];
                return { ...old, pages: newPages };
              }
            );
          });
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: 'team_messages',
          filter: `channel_id=eq.${channelId}`,
        },
        (payload) => {
          const deletedId = (payload.old as Record<string, unknown>).id as string;
          queryClient.setQueryData<InfiniteData<TeamMessage[]>>(
            queryKeys.teamMessages(channelId),
            (old) => {
              if (!old) return old;
              return {
                ...old,
                pages: old.pages.map((page) => page.filter((m) => m.id !== deletedId)),
              };
            }
          );
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'team_messages',
          filter: `channel_id=eq.${channelId}`,
        },
        (payload) => {
          const updated = payload.new as Record<string, unknown>;
          const messageId = updated.id as string;

          // Soft-delete → drop from cache
          if (updated.deleted_at) {
            queryClient.setQueryData<InfiniteData<TeamMessage[]>>(
              queryKeys.teamMessages(channelId),
              (old) => {
                if (!old) return old;
                return {
                  ...old,
                  pages: old.pages.map((page) => page.filter((m) => m.id !== messageId)),
                };
              }
            );
            return;
          }

          // Content edit → patch the row in place. Without this, edits made by
          // other users stay invisible until the 30s staleTime expires.
          queryClient.setQueryData<InfiniteData<TeamMessage[]>>(
            queryKeys.teamMessages(channelId),
            (old) => {
              if (!old) return old;
              return {
                ...old,
                pages: old.pages.map((page) =>
                  page.map((m) =>
                    m.id === messageId
                      ? {
                          ...m,
                          content: (updated.content as string) ?? m.content,
                          updated_at: (updated.updated_at as string | null) ?? m.updated_at,
                        }
                      : m
                  )
                ),
              };
            }
          );
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [channelId, queryClient]);
}
