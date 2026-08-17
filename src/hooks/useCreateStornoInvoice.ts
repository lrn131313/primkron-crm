import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { aratEroarea } from '@/lib/aratEroarea';
import { queryKeys } from '@/lib/queryKeys';

interface StornoInput {
  originalInvoiceId: string;
  issueDate: string;
  stornoReason: string;
  notes?: string;
}

export function useCreateStornoInvoice() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  return useMutation({
    mutationFn: async (input: StornoInput) => {
      const { data, error } = await supabase.rpc('create_storno_invoice', {
        p_original_invoice_id: input.originalInvoiceId,
        p_issue_date: input.issueDate,
        p_storno_reason: input.stornoReason,
        p_notes: input.notes || null,
      });
      if (error) throw error;
      return data as string;
    },
    onSuccess: (newInvoiceId) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.invoices() });
      // Flip has_storno=true on the original so the storno gate closes.
      queryClient.invalidateQueries({ queryKey: ['invoices', 'storno-refs'] });
      toast.success('Factură storno emisă cu succes');
      navigate(`/facturi/${newInvoiceId}`);
    },
    onError: (error: Error) => {
      aratEroarea(error, 'Eroare la crearea facturii storno');
    },
  });
}
