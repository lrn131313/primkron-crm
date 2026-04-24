import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';
import type { WhatsAppConversationRow } from '@/types/whatsapp';

export interface WhatsAppConversationListItem extends WhatsAppConversationRow {
  customer_display_name: string | null;
  unread_count: number;
}

interface CustomerJoin {
  first_name: string | null;
  last_name: string | null;
  company_name: string | null;
}

interface ConversationRowJoined extends WhatsAppConversationRow {
  customers: CustomerJoin | CustomerJoin[] | null;
}

/**
 * Returns conversations for a phone number (or all accessible ones if null),
 * decorated with customer display name and unread count.
 *
 * Phase 1: simple offset query (no keyset) — user has < 100 conversations
 * in the seed. Swap to keyset `useInfiniteQuery` when real data arrives.
 */
export const useWhatsAppConversations = (phoneNumberId: string | null) => {
  return useQuery({
    queryKey: queryKeys.whatsappConversations(phoneNumberId),
    queryFn: async (): Promise<WhatsAppConversationListItem[]> => {
      let query = supabase
        .from('whatsapp_conversations')
        .select('*, customers:customer_id (first_name, last_name, company_name)')
        .is('deleted_at', null)
        .order('last_message_at', { ascending: false })
        .limit(100);

      if (phoneNumberId) {
        query = query.eq('phone_number_id', phoneNumberId);
      }

      const { data, error } = await query;
      if (error) throw error;

      const conversations = (data ?? []) as ConversationRowJoined[];

      // Fetch unread counts in a single aggregate query
      const conversationIds = conversations.map((c) => c.id);
      const unreadCounts = new Map<string, number>();

      if (conversationIds.length > 0) {
        const { data: messageRows, error: msgErr } = await supabase
          .from('whatsapp_messages')
          .select('conversation_id')
          .in('conversation_id', conversationIds)
          .eq('direction', 'in')
          .is('read_in_crm_at', null);

        if (msgErr) throw msgErr;
        for (const row of messageRows ?? []) {
          const key = row.conversation_id as string;
          unreadCounts.set(key, (unreadCounts.get(key) ?? 0) + 1);
        }
      }

      return conversations.map((conv) => {
        const customerRaw = conv.customers;
        const customer = Array.isArray(customerRaw) ? customerRaw[0] : customerRaw;

        let displayName: string | null = null;
        if (customer) {
          if (customer.company_name) {
            displayName = customer.company_name;
          } else {
            const parts = [customer.first_name, customer.last_name].filter((part): part is string =>
              Boolean(part?.trim())
            );
            displayName = parts.length ? parts.join(' ').trim() : null;
          }
        }

        return {
          ...conv,
          customer_display_name: displayName,
          unread_count: unreadCounts.get(conv.id) ?? 0,
        };
      });
    },
  });
};
