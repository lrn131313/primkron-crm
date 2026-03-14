import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { toast } from 'sonner';

export interface DocumentSeries {
  id: string;
  dealership_id: string;
  document_type: string;
  prefix: string;
  next_number: number;
  padding: number;
  created_at: string;
  updated_at: string;
}

export const DOCUMENT_TYPE_LABELS: Record<string, string> = {
  antecontract: 'Antecontract',
  contract: 'Contract Vânzare-Cumpărare',
  factura: 'Factură',
  chitanta: 'Chitanță',
  proces_verbal: 'Proces Verbal',
};

export const useDocumentSeries = () => {
  const { profile } = useAuth();

  return useQuery({
    queryKey: ['document-series', profile?.dealership_id],
    queryFn: async () => {
      if (!profile?.dealership_id) return [];

      const { data, error } = await supabase
        .from('document_series')
        .select('*')
        .eq('dealership_id', profile.dealership_id)
        .order('document_type');

      if (error) throw error;
      return (data as DocumentSeries[]) || [];
    },
    enabled: !!profile?.dealership_id,
  });
};

export const useUpdateDocumentSeries = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (updates: { id: string; prefix: string; next_number: number }[]) => {
      for (const update of updates) {
        const { error } = await supabase
          .from('document_series')
          .update({ prefix: update.prefix, next_number: update.next_number })
          .eq('id', update.id);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['document-series'] });
      toast.success('Seriile de documente au fost actualizate');
    },
    onError: (error) => {
      console.error('Error updating document series:', error);
      toast.error('Eroare la actualizarea seriilor');
    },
  });
};
