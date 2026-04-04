import { type InfiniteData, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';
import { type TeamMessage } from './types';

/**
 * Optimistic message delete via RPC.
 * Removes from cache immediately, rolls back on error.
 */
export function useDeleteMessage(channelId: string | null) {
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: async ({ messageId }: { messageId: string; channelId: string }) => {
      const { error } = await supabase.rpc('delete_team_message', {
        p_message_id: messageId,
      });
      if (error) throw error;
    },

    onMutate: async ({ messageId, channelId: chId }) => {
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
          pages: old.pages.map((page) => page.filter((m) => m.id !== messageId)),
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
    deleteMessage: mutation.mutateAsync,
  };
}
