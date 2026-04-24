import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';
import type { WhatsAppMessageRow } from '@/types/whatsapp';

/**
 * Fetch all messages for a given conversation ordered chronologically.
 * Realtime subscription + keyset pagination added in a follow-up task.
 */
export const useWhatsAppMessages = (conversationId: string | null) => {
  return useQuery({
    queryKey: queryKeys.whatsappMessages(conversationId ?? undefined),
    queryFn: async (): Promise<WhatsAppMessageRow[]> => {
      if (!conversationId) return [];

      const { data, error } = await supabase
        .from('whatsapp_messages')
        .select('*')
        .eq('conversation_id', conversationId)
        .order('timestamp', { ascending: true })
        .limit(500);

      if (error) throw error;
      return data ?? [];
    },
    enabled: Boolean(conversationId),
  });
};
