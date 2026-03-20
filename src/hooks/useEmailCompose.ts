import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';
import type { ComposeEmailData } from '@/types/email';

export function useEmailCompose() {
  const queryClient = useQueryClient();

  const sendMutation = useMutation({
    mutationFn: async (data: ComposeEmailData & { thread_id?: string }) => {
      const { data: result, error } = await supabase.functions.invoke('email-gateway', {
        body: {
          account_id: data.account_id,
          to: data.to,
          cc: data.cc,
          bcc: data.bcc,
          subject: data.subject,
          body_html: data.body_html,
          body_text: data.body_text,
          in_reply_to: data.in_reply_to,
          references: data.references,
          thread_id: data.thread_id,
        },
        headers: { 'x-action': 'send' },
      });
      if (error) throw error;
      return result;
    },
    onSuccess: (_, variables) => {
      toast.success('Email trimis!');
      // Invalidate relevant queries
      queryClient.invalidateQueries({ queryKey: ['email-threads'] });
      if (variables.thread_id) {
        queryClient.invalidateQueries({ queryKey: queryKeys.emailMessages(variables.thread_id) });
      }
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Eroare la trimiterea email-ului');
    },
  });

  return {
    sendEmail: sendMutation.mutateAsync,
    isSending: sendMutation.isPending,
  };
}
