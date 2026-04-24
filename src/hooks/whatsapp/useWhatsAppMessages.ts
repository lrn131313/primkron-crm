import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';
import type { WhatsAppMessageRow } from '@/types/whatsapp';

/**
 * Fetch all messages for a given conversation ordered chronologically.
 * Subscribes to Postgres Changes on whatsapp_messages filtered by
 * conversation_id so inbound messages + status updates appear live without
 * refetch. Dedupes by id (INSERT events) and patches in place (UPDATE events).
 */
export const useWhatsAppMessages = (conversationId: string | null) => {
  const queryClient = useQueryClient();

  const query = useQuery({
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

  useEffect(() => {
    if (!conversationId) return;

    const channel = supabase
      .channel(`wa-messages-${conversationId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'whatsapp_messages',
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload) => {
          const incoming = payload.new as WhatsAppMessageRow;
          queryClient.setQueryData<WhatsAppMessageRow[]>(
            queryKeys.whatsappMessages(conversationId),
            (old) => {
              if (!Array.isArray(old)) return [incoming];
              // Dedupe: if an optimistic row with same external_id or id exists, replace it
              if (old.some((m) => m.id === incoming.id)) return old;
              return [...old, incoming];
            }
          );
          // Update conversations list preview so the sidebar moves this row up
          queryClient.invalidateQueries({
            queryKey: queryKeys.whatsappConversationsPrefix,
          });
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'whatsapp_messages',
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload) => {
          const updated = payload.new as WhatsAppMessageRow;
          queryClient.setQueryData<WhatsAppMessageRow[]>(
            queryKeys.whatsappMessages(conversationId),
            (old) => {
              if (!Array.isArray(old)) return old;
              return old.map((m) => (m.id === updated.id ? updated : m));
            }
          );
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [conversationId, queryClient]);

  return query;
};
