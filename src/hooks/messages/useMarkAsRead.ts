import { useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';
import type { TeamMessage } from './types';

/**
 * Marks channel as read up to the last real (non-optimistic) message.
 * Updates last-read pointer, invalidates unread counts + channel list.
 */
export function useMarkAsRead(channelId: string | null, messages: TeamMessage[]) {
  const { profile, dealershipId } = useAuth();
  const queryClient = useQueryClient();

  return useCallback(async () => {
    if (!channelId || messages.length === 0) return;

    // Find last non-optimistic message
    const lastReal = [...messages].reverse().find((m) => !m.id.startsWith('optimistic-'));
    if (!lastReal) return;

    await supabase.rpc('mark_channel_read', {
      p_channel_id: channelId,
      p_last_message_id: lastReal.id,
    });

    queryClient.invalidateQueries({
      queryKey: queryKeys.teamUnread(dealershipId || ''),
    });
    queryClient.invalidateQueries({
      queryKey: queryKeys.teamChannels(dealershipId || ''),
    });
    queryClient.setQueryData(['last-read', channelId, profile?.id], lastReal.id);
  }, [channelId, messages, queryClient, dealershipId, profile?.id]);
}
