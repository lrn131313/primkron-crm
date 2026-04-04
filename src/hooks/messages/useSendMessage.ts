import { type InfiniteData, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';
import { type SendMessageParams, type TeamMessage } from './types';

/**
 * Optimistic message send via RPC.
 * Generates unique tempId per send (safe for concurrent sends).
 * Rolls back on error including last-read pointer.
 */
export function useSendMessage(channelId: string | null) {
  const { profile, dealershipId } = useAuth();
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: async (params: SendMessageParams) => {
      const { data: msg, error } = await supabase.rpc('send_team_message', {
        p_channel_id: params.channelId,
        p_content: params.content,
        p_reply_to_id: params.replyToId || null,
        p_attachment_url: params.attachmentUrl || null,
        p_attachment_type: params.attachmentType || null,
        p_attachment_name: params.attachmentName || null,
        p_attachment_size_bytes: params.attachmentSizeBytes || null,
        p_mention_user_ids: params.mentionUserIds || [],
        p_idempotency_key: crypto.randomUUID(),
      });
      if (error) throw error;
      return msg as unknown as TeamMessage;
    },

    onMutate: async (params) => {
      await queryClient.cancelQueries({
        queryKey: queryKeys.teamMessages(params.channelId),
      });

      const previous = queryClient.getQueryData<InfiniteData<TeamMessage[]>>(
        queryKeys.teamMessages(params.channelId)
      );

      // Resolve reply_to from cache
      let replyToObj: TeamMessage['reply_to'] = null;
      if (params.replyToId && previous) {
        for (const page of previous.pages) {
          const found = page.find((m) => m.id === params.replyToId);
          if (found) {
            replyToObj = {
              id: found.id,
              content: found.content,
              sender_id: found.sender_id,
            };
            break;
          }
        }
      }

      const tempId = `optimistic-${crypto.randomUUID()}`;
      const optimistic: TeamMessage = {
        id: tempId,
        channel_id: params.channelId,
        sender_id: profile?.id || null,
        dealership_id: dealershipId || '',
        content: params.content,
        reply_to_id: params.replyToId || null,
        reply_to: replyToObj,
        attachment_url: params.attachmentUrl || null,
        attachment_type: params.attachmentType || null,
        attachment_name: params.attachmentName || null,
        attachment_size_bytes: params.attachmentSizeBytes || null,
        created_at: new Date().toISOString(),
        updated_at: null,
        deleted_at: null,
        sender: profile
          ? {
              id: profile.id,
              full_name: profile.full_name || '',
              avatar_url: profile.avatar_url,
            }
          : undefined,
      };

      const previousLastRead = queryClient.getQueryData<string | null>([
        'last-read',
        params.channelId,
        profile?.id,
      ]);

      queryClient.setQueryData<InfiniteData<TeamMessage[]>>(
        queryKeys.teamMessages(params.channelId),
        (old) => {
          if (!old) return old;
          const newPages = [...old.pages];
          newPages[0] = [optimistic, ...(newPages[0] || [])];
          return { ...old, pages: newPages };
        }
      );

      queryClient.setQueryData(['last-read', params.channelId, profile?.id], optimistic.id);

      return { previous, tempId, previousLastRead };
    },

    onError: (_err, params, context) => {
      if (context?.previous) {
        queryClient.setQueryData(queryKeys.teamMessages(params.channelId), context.previous);
      }
      if (context?.previousLastRead !== undefined) {
        queryClient.setQueryData(
          ['last-read', params.channelId, profile?.id],
          context.previousLastRead
        );
      }
    },

    onSuccess: (serverMsg, params, context) => {
      queryClient.setQueryData<InfiniteData<TeamMessage[]>>(
        queryKeys.teamMessages(params.channelId),
        (old) => {
          if (!old) return old;
          return {
            ...old,
            pages: old.pages.map((page) =>
              page.map((m) =>
                m.id === context?.tempId
                  ? { ...serverMsg, sender: m.sender, reply_to: m.reply_to }
                  : m
              )
            ),
          };
        }
      );
      queryClient.setQueryData(['last-read', params.channelId, profile?.id], serverMsg.id);
      queryClient.invalidateQueries({
        queryKey: queryKeys.teamUnread(dealershipId || ''),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.teamChannels(dealershipId || ''),
      });
    },
  });

  return {
    sendMessage: mutation.mutateAsync,
    isSending: mutation.isPending,
  };
}
