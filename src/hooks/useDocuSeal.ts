import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';

/**
 * D-U6 Slice 8b.2 — Send a contract to DocuSeal for signing.
 *
 * The actual integration runs in the Vercel function
 * `/api/submit-to-docuseal` (server-only — DocuSeal API key is never
 * exposed to the browser). The hook just authenticates with the user's
 * JWT and forwards the call.
 *
 * On success the contract row's `status` flips to `trimis`, the
 * `docuseal_submission_id` is persisted, and the signer receives the
 * email. We invalidate `contractKeys.detail(id)` so the page refetches
 * and the new status badge appears immediately.
 */

export interface SendToDocuSealInput {
  contract_id: string;
  signer: {
    name: string;
    email: string;
    phone?: string;
  };
}

export interface SendToDocuSealResult {
  submission_id: number;
  template_id: number | string;
  sign_url: string | null;
  status: string;
  idempotent: boolean;
}

export function useSendToDocuSeal() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: SendToDocuSealInput): Promise<SendToDocuSealResult> => {
      const {
        data: { session },
        error: sessionErr,
      } = await supabase.auth.getSession();
      if (sessionErr) throw new Error(`Eroare autentificare: ${sessionErr.message}`);
      if (!session?.access_token) throw new Error('Nu ești autentificat.');

      const res = await fetch('/api/submit-to-docuseal', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(input),
      });
      const body = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
      if (!res.ok) {
        throw new Error(body.error || `HTTP ${res.status}`);
      }
      return body as SendToDocuSealResult;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.contracts });
      const action = data.sign_url
        ? {
            label: 'Copiază link',
            onClick: () => {
              if (data.sign_url) navigator.clipboard.writeText(data.sign_url);
            },
          }
        : undefined;
      if (data.idempotent) {
        toast.info('Contract deja trimis la semnare.', action ? { action } : undefined);
      } else {
        toast.success(
          'Contract trimis la semnare. Clientul a primit email-ul.',
          action ? { action } : undefined
        );
      }
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Eroare la trimiterea spre semnare');
    },
  });
}
