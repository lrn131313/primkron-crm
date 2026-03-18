import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';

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
  stock_number: 'Număr de Stoc',
};

export const useDocumentSeries = () => {
  const { profile } = useAuth();

  return useQuery({
    queryKey: ['document-series', profile?.dealership_id],
    staleTime: 5 * 60 * 1000,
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
      queryClient.invalidateQueries({ queryKey: queryKeys.documentSeries });
      toast.success('Seriile de documente au fost actualizate');
    },
    onError: (error) => {
      console.error('Error updating document series:', error);
      toast.error('Eroare la actualizarea seriilor');
    },
  });
};

/** Generate next stock number and increment the series counter atomically. */
export const useGenerateStockNumber = () => {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (): Promise<string> => {
      if (!profile?.dealership_id) throw new Error('Dealership ID lipsă');

      // Atomic server-side increment — prevents race conditions
      const { data, error } = await supabase.rpc('next_stock_number', {
        p_dealership_id: profile.dealership_id,
      });

      if (error) throw error;
      return data as string;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.documentSeries });
    },
  });
};
