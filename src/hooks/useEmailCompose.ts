import { useCallback, useRef } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useDealershipSettings } from '@/hooks/useDealershipSettings';
import { queryKeys } from '@/lib/queryKeys';
import type { ComposeEmailData } from '@/types/email';

export function useEmailCompose() {
  const queryClient = useQueryClient();
  const { data: dsSettings } = useDealershipSettings();
  const pendingSendRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelledRef = useRef(false);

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

  const sendEmailWithUndo = useCallback(
    (data: ComposeEmailData & { thread_id?: string }) => {
      const delaySeconds = (dsSettings as Record<string, unknown> | null)?.send_delay_seconds as number | undefined;
      const delay = typeof delaySeconds === 'number' && delaySeconds > 0 ? delaySeconds : 0;

      if (delay === 0) {
        // No delay — send immediately
        sendMutation.mutateAsync(data).then(() => {
          toast.success('Email trimis!');
        });
        return;
      }

      // Undo send: show toast with cancel button, delay actual send
      cancelledRef.current = false;
      let remaining = delay;

      const toastId = toast('Email trimis', {
        description: `Se trimite în ${remaining}s...`,
        duration: delay * 1000 + 500,
        action: {
          label: 'Anulează',
          onClick: () => {
            cancelledRef.current = true;
            if (pendingSendRef.current) {
              clearTimeout(pendingSendRef.current);
              pendingSendRef.current = null;
            }
            toast.dismiss(toastId);
            toast.info('Trimitere anulată');
          },
        },
      });

      // Countdown update
      const countdownInterval = setInterval(() => {
        remaining--;
        if (remaining > 0 && !cancelledRef.current) {
          toast('Email trimis', {
            id: toastId,
            description: `Se trimite în ${remaining}s...`,
            duration: remaining * 1000 + 500,
            action: {
              label: 'Anulează',
              onClick: () => {
                cancelledRef.current = true;
                if (pendingSendRef.current) {
                  clearTimeout(pendingSendRef.current);
                  pendingSendRef.current = null;
                }
                clearInterval(countdownInterval);
                toast.dismiss(toastId);
                toast.info('Trimitere anulată');
              },
            },
          });
        } else {
          clearInterval(countdownInterval);
        }
      }, 1000);

      pendingSendRef.current = setTimeout(() => {
        clearInterval(countdownInterval);
        pendingSendRef.current = null;
        if (!cancelledRef.current) {
          toast.dismiss(toastId);
          sendMutation.mutateAsync(data).then(() => {
            toast.success('Email trimis!');
          });
        }
      }, delay * 1000);
    },
    [dsSettings, sendMutation]
  );

  return {
    sendEmail: sendEmailWithUndo,
    isSending: sendMutation.isPending,
  };
}
