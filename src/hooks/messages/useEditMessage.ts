import { type InfiniteData, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';
import type { TeamMessage } from './types';

/**
 * Optimistic message edit via RPC.
 * Updates content in cache immediately, rolls back on error.
 */
export function useEditMessage(channelId: string | null) {
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: async ({
      messageId,
      content,
    }: {
      messageId: string;
      channelId: string;
      content: string;
    }) => {
      const { error } = await supabase.rpc('edit_team_message', {
        p_message_id: messageId,
        p_content: content,
      });
      if (error) throw error;
    },

    onMutate: async ({ messageId, channelId: chId, content }) => {
      await queryClient.cancelQueries({
        queryKey: queryKeys.teamMessages(chId),
      });

      const previous = queryClient.getQueryData<InfiniteData<TeamMessage[]>>(
        queryKeys.teamMessages(chId)
      );

      queryClient.setQueryData<InfiniteData<TeamMessage[]>>(queryKeys.teamMessages(chId), (old) => {
        if (!old) return old;
        return {
          ...old,
          pages: old.pages.map((page) =>
            page.map((m) =>
              m.id === messageId ? { ...m, content, updated_at: new Date().toISOString() } : m
            )
          ),
        };
      });

      return { previous };
    },

    onError: (_err, { channelId: chId }, context) => {
      if (context?.previous) {
        queryClient.setQueryData(queryKeys.teamMessages(chId), context.previous);
      }
    },
  });

  return {
    editMessage: mutation.mutateAsync,
  };
}
