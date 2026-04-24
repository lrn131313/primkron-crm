import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import type { WhatsAppConversationListItem } from '@/hooks/whatsapp/useWhatsAppConversations';
import { supabase } from '@/integrations/supabase/client';
import { logActivity } from '@/lib/activityLogger';
import { queryKeys } from '@/lib/queryKeys';
import type {
  WhatsAppMessageRow,
  WhatsAppMessageStatus,
  WhatsAppMessageType,
} from '@/types/whatsapp';
import { WHATSAPP_STATUS_RANK } from '@/types/whatsapp';

interface SendTextVars {
  conversationId: string;
  body: string;
}

interface SendTemplateVars {
  conversationId: string;
  templateName: string;
  templateLanguage: string;
  renderedBody: string;
}

interface AssignAgentVars {
  conversationId: string;
  agentId: string | null;
}

interface MarkReadVars {
  conversationId: string;
}

interface MessageMutationContext {
  previousMessages: WhatsAppMessageRow[] | undefined;
  tempId: string;
}

/**
 * Optimistic mutation hook for WhatsApp inbox actions.
 *
 * Phase 1: writes straight to DB with status='sent'. Phase 2 will hand off
 * to the whatsapp-send edge function + Meta Graph API + real status lifecycle.
 *
 * Handles both the flat `WhatsAppMessageRow[]` cache shape (current) and
 * would accommodate a future InfiniteData shape — mirrors the pattern in
 * useCustomerMutations to avoid silent cache misses if we switch later.
 */
export const useWhatsAppMessageMutations = () => {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  const buildOptimistic = (
    conversationId: string,
    type: WhatsAppMessageType,
    body: string | null,
    extras: Partial<WhatsAppMessageRow> = {}
  ): WhatsAppMessageRow => {
    const tempId = `temp-${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    return {
      id: tempId,
      conversation_id: conversationId,
      external_id: null,
      direction: 'out',
      type,
      body_text: body,
      media_id: null,
      media_mime: null,
      media_sha256: null,
      storage_path: null,
      reply_to_external_id: null,
      reaction_emoji: null,
      template_name: null,
      template_language: null,
      interactive_payload: null,
      status: 'pending' satisfies WhatsAppMessageStatus,
      status_rank: WHATSAPP_STATUS_RANK.pending,
      error_code: null,
      error_message: null,
      retry_count: 0,
      next_retry_at: null,
      sent_at: null,
      delivered_at: null,
      read_at: null,
      timestamp: now,
      read_in_crm_at: null,
      sender_agent_id: profile?.id ?? null,
      raw_payload: null,
      created_at: now,
      ...extras,
    } as WhatsAppMessageRow;
  };

  const patchConversationPreview = (
    conversationId: string,
    preview: string,
    timestampIso: string
  ) => {
    queryClient.setQueriesData<WhatsAppConversationListItem[]>(
      { queryKey: queryKeys.whatsappConversationsPrefix },
      (old) => {
        if (!Array.isArray(old)) return old;
        return old
          .map((conv) =>
            conv.id === conversationId
              ? {
                  ...conv,
                  last_message_at: timestampIso,
                  last_message_preview: preview,
                }
              : conv
          )
          .sort(
            (a, b) => new Date(b.last_message_at).getTime() - new Date(a.last_message_at).getTime()
          );
      }
    );
  };

  // ---------------- Send TEXT ----------------
  const sendText = useMutation({
    mutationFn: async ({ conversationId, body }: SendTextVars) => {
      if (!profile?.id) throw new Error('Utilizator neautentificat');
      const trimmed = body.trim();
      if (!trimmed) throw new Error('Mesajul este gol');

      // Phase 1: direct insert with status='sent'. Phase 2: call whatsapp-send edge fn.
      const { data, error } = await supabase
        .from('whatsapp_messages')
        .insert({
          conversation_id: conversationId,
          direction: 'out',
          type: 'text',
          body_text: trimmed,
          status: 'sent',
          status_rank: WHATSAPP_STATUS_RANK.sent,
          sent_at: new Date().toISOString(),
          timestamp: new Date().toISOString(),
          sender_agent_id: profile.id,
        })
        .select()
        .single();

      if (error) throw error;

      // Phase 1: bump the conversation's last_message_preview server-side too
      const { data: conv } = await supabase
        .from('whatsapp_conversations')
        .update({
          last_message_at: new Date().toISOString(),
          last_message_preview: trimmed,
        })
        .eq('id', conversationId)
        .select('customer_id')
        .single();

      // Activity log entry — appears on customer detail page (INV-41)
      if (conv?.customer_id) {
        await logActivity({
          actionType: 'whatsapp_message_sent',
          entityType: 'whatsapp_conversation',
          entityId: conversationId,
          customerId: conv.customer_id,
          description: trimmed.length > 80 ? `${trimmed.slice(0, 77)}...` : trimmed,
          metadata: { direction: 'out', type: 'text' },
        });
      }

      return data as WhatsAppMessageRow;
    },
    onMutate: async ({ conversationId, body }): Promise<MessageMutationContext> => {
      await queryClient.cancelQueries({
        queryKey: queryKeys.whatsappMessages(conversationId),
      });

      const previousMessages = queryClient.getQueryData<WhatsAppMessageRow[]>(
        queryKeys.whatsappMessages(conversationId)
      );

      const optimistic = buildOptimistic(conversationId, 'text', body.trim());

      queryClient.setQueryData<WhatsAppMessageRow[]>(
        queryKeys.whatsappMessages(conversationId),
        (old) => (Array.isArray(old) ? [...old, optimistic] : [optimistic])
      );

      patchConversationPreview(conversationId, body.trim(), optimistic.timestamp);

      return { previousMessages, tempId: optimistic.id };
    },
    onError: (error, { conversationId }, context) => {
      if (context?.previousMessages) {
        queryClient.setQueryData(
          queryKeys.whatsappMessages(conversationId),
          context.previousMessages
        );
      }
      toast.error(error.message || 'Nu s-a putut trimite mesajul.');
    },
    onSuccess: (data, { conversationId }, context) => {
      // Replace optimistic row with server row (same position)
      queryClient.setQueryData<WhatsAppMessageRow[]>(
        queryKeys.whatsappMessages(conversationId),
        (old) => {
          if (!Array.isArray(old)) return [data];
          return old.map((m) => (m.id === context?.tempId ? data : m));
        }
      );
      queryClient.invalidateQueries({
        queryKey: queryKeys.whatsappConversationsPrefix,
      });
    },
  });

  // ---------------- Send TEMPLATE ----------------
  const sendTemplate = useMutation({
    mutationFn: async ({
      conversationId,
      templateName,
      templateLanguage,
      renderedBody,
    }: SendTemplateVars) => {
      if (!profile?.id) throw new Error('Utilizator neautentificat');

      const { data, error } = await supabase
        .from('whatsapp_messages')
        .insert({
          conversation_id: conversationId,
          direction: 'out',
          type: 'template',
          body_text: renderedBody,
          template_name: templateName,
          template_language: templateLanguage,
          status: 'sent',
          status_rank: WHATSAPP_STATUS_RANK.sent,
          sent_at: new Date().toISOString(),
          timestamp: new Date().toISOString(),
          sender_agent_id: profile.id,
        })
        .select()
        .single();

      if (error) throw error;

      const { data: conv } = await supabase
        .from('whatsapp_conversations')
        .update({
          last_message_at: new Date().toISOString(),
          last_message_preview: renderedBody,
        })
        .eq('id', conversationId)
        .select('customer_id')
        .single();

      if (conv?.customer_id) {
        await logActivity({
          actionType: 'whatsapp_message_sent',
          entityType: 'whatsapp_conversation',
          entityId: conversationId,
          customerId: conv.customer_id,
          description: `Template: ${templateName}`,
          metadata: {
            direction: 'out',
            type: 'template',
            template_name: templateName,
            template_language: templateLanguage,
          },
        });
      }

      return data as WhatsAppMessageRow;
    },
    onMutate: async ({
      conversationId,
      templateName,
      templateLanguage,
      renderedBody,
    }): Promise<MessageMutationContext> => {
      await queryClient.cancelQueries({
        queryKey: queryKeys.whatsappMessages(conversationId),
      });

      const previousMessages = queryClient.getQueryData<WhatsAppMessageRow[]>(
        queryKeys.whatsappMessages(conversationId)
      );

      const optimistic = buildOptimistic(conversationId, 'template', renderedBody, {
        template_name: templateName,
        template_language: templateLanguage,
      });

      queryClient.setQueryData<WhatsAppMessageRow[]>(
        queryKeys.whatsappMessages(conversationId),
        (old) => (Array.isArray(old) ? [...old, optimistic] : [optimistic])
      );

      patchConversationPreview(conversationId, renderedBody, optimistic.timestamp);

      return { previousMessages, tempId: optimistic.id };
    },
    onError: (error, { conversationId }, context) => {
      if (context?.previousMessages) {
        queryClient.setQueryData(
          queryKeys.whatsappMessages(conversationId),
          context.previousMessages
        );
      }
      toast.error(error.message || 'Nu s-a putut trimite template-ul.');
    },
    onSuccess: (data, { conversationId }, context) => {
      queryClient.setQueryData<WhatsAppMessageRow[]>(
        queryKeys.whatsappMessages(conversationId),
        (old) => {
          if (!Array.isArray(old)) return [data];
          return old.map((m) => (m.id === context?.tempId ? data : m));
        }
      );
      queryClient.invalidateQueries({
        queryKey: queryKeys.whatsappConversationsPrefix,
      });
    },
  });

  // ---------------- Assign agent ----------------
  const assignAgent = useMutation({
    mutationFn: async ({ conversationId, agentId }: AssignAgentVars) => {
      const { data, error } = await supabase
        .from('whatsapp_conversations')
        .update({ assigned_agent_id: agentId })
        .eq('id', conversationId)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.whatsappConversationsPrefix,
      });
    },
    onError: (error) => {
      toast.error(error.message || 'Nu s-a putut schimba agentul asignat.');
    },
  });

  // ---------------- Mark conversation read in CRM ----------------
  const markRead = useMutation({
    mutationFn: async ({ conversationId }: MarkReadVars) => {
      const now = new Date().toISOString();
      const { error } = await supabase
        .from('whatsapp_messages')
        .update({ read_in_crm_at: now })
        .eq('conversation_id', conversationId)
        .eq('direction', 'in')
        .is('read_in_crm_at', null);
      if (error) throw error;
      return conversationId;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.whatsappConversationsPrefix,
      });
    },
  });

  return {
    sendText,
    sendTemplate,
    assignAgent,
    markRead,
  };
};
