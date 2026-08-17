import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { aratEroarea } from '@/lib/aratEroarea';
import { queryKeys } from '@/lib/queryKeys';

export interface InvoiceSeries {
  id: string;
  dealership_id: string;
  prefix: string;
  description: string | null;
  current_number: number;
  is_active: boolean;
  declared_at: string | null;
  created_at: string;
  updated_at: string;
}

export const useInvoiceSeries = () => {
  const { profile } = useAuth();

  return useQuery({
    queryKey: queryKeys.invoiceSeries(profile?.dealership_id),
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      if (!profile?.dealership_id) return [];

      const { data, error } = await supabase
        .from('invoice_series')
        .select('*')
        .eq('dealership_id', profile.dealership_id)
        .order('created_at');

      if (error) throw error;
      return (data as InvoiceSeries[]) || [];
    },
    enabled: !!profile?.dealership_id,
  });
};

export const useAddInvoiceSeries = () => {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: {
      prefix: string;
      description?: string | null;
      declared_at?: string | null;
    }) => {
      if (!profile?.dealership_id) throw new Error('Dealership ID lipsă');

      const { data, error } = await supabase
        .from('invoice_series')
        .insert({
          dealership_id: profile.dealership_id,
          prefix: input.prefix,
          description: input.description ?? null,
          declared_at: input.declared_at ?? null,
        })
        .select()
        .single();

      if (error) {
        if (error.code === '23505') {
          throw new Error('Prefix-ul există deja pentru acest dealership');
        }
        throw error;
      }
      return data as InvoiceSeries;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.invoiceSeries(profile?.dealership_id) });
      toast.success('Serie de facturare adăugată');
    },
    onError: (error) => {
      console.error('Error adding invoice series:', error);
      aratEroarea(error, 'Eroare la adăugarea seriei');
    },
  });
};

export const useUpdateInvoiceSeries = () => {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (
      input: { id: string } & Partial<
        Omit<InvoiceSeries, 'id' | 'dealership_id' | 'created_at' | 'updated_at'>
      >
    ) => {
      const { id, ...fields } = input;

      const { data, error } = await supabase
        .from('invoice_series')
        .update(fields)
        .eq('id', id)
        .select()
        .single();

      if (error) {
        if (error.code === '23505') {
          throw new Error('Prefix-ul există deja pentru acest dealership');
        }
        throw error;
      }
      return data as InvoiceSeries;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.invoiceSeries(profile?.dealership_id) });
      toast.success('Serie de facturare actualizată');
    },
    onError: (error) => {
      console.error('Error updating invoice series:', error);
      aratEroarea(error, 'Eroare la actualizarea seriei');
    },
  });
};

export const useDeleteInvoiceSeries = () => {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('invoice_series').delete().eq('id', id);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.invoiceSeries(profile?.dealership_id) });
      toast.success('Serie de facturare ștearsă');
    },
    onError: (error) => {
      console.error('Error deleting invoice series:', error);
      aratEroarea(error, 'Eroare la ștergerea seriei');
    },
  });
};

export const useToggleInvoiceSeries = () => {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: { id: string; is_active: boolean }) => {
      const { data, error } = await supabase
        .from('invoice_series')
        .update({ is_active: input.is_active })
        .eq('id', input.id)
        .select()
        .single();

      if (error) throw error;
      return data as InvoiceSeries;
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.invoiceSeries(profile?.dealership_id) });
      toast.success(variables.is_active ? 'Serie activată' : 'Serie dezactivată');
    },
    onError: (error) => {
      console.error('Error toggling invoice series:', error);
      aratEroarea(error, 'Eroare la schimbarea stării seriei');
    },
  });
};
