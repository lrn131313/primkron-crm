import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import type { Tables, TablesInsert } from '@/integrations/supabase/types';
import { useAuth } from './useAuth';
import { queryKeys } from '@/lib/queryKeys';

export type SalePayment = Tables<'sale_payments'>;
export type SalePaymentInsert = TablesInsert<'sale_payments'>;

export const PAYMENT_METHODS = [
  { value: 'cash', label: 'Numerar' },
  { value: 'bank_transfer', label: 'Transfer bancar' },
  { value: 'financing', label: 'Finanțare bancară' },
  { value: 'leasing', label: 'Leasing' },
  { value: 'ifn', label: 'IFN' },
  { value: 'card', label: 'Card' },
  { value: 'buy_back', label: 'Buy-Back' },
] as const;

export function useSalePayments(saleId: string | undefined) {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  const {
    data: payments = [],
    isLoading,
    error,
  } = useQuery({
    queryKey: ['sale-payments', profile?.dealership_id, saleId],
    queryFn: async () => {
      if (!saleId) return [];
      const { data, error } = await supabase
        .from('sale_payments')
        .select('*')
        .eq('sale_id', saleId)
        .order('payment_date', { ascending: false });
      if (error) throw error;
      return data as SalePayment[];
    },
    enabled: !!saleId,
  });

  const addPayment = useMutation({
    mutationFn: async (
      payment: Omit<SalePaymentInsert, 'dealership_id' | 'created_by' | 'sale_id'>
    ) => {
      if (!profile?.dealership_id || !profile?.id || !saleId) {
        throw new Error('Date lipsă');
      }
      const { data, error } = await supabase
        .from('sale_payments')
        .insert({
          ...payment,
          sale_id: saleId,
          dealership_id: profile.dealership_id,
          created_by: profile.id,
        })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      toast.success('Plată înregistrată.');
      queryClient.invalidateQueries({ queryKey: queryKeys.salePayments });
      queryClient.invalidateQueries({ queryKey: ['sale', saleId] });
      queryClient.invalidateQueries({ queryKey: queryKeys.sales });
    },
    onError: (error) => {
      toast.error(error.message || 'Nu s-a putut înregistra plata.');
    },
  });

  const deletePayment = useMutation({
    mutationFn: async (paymentId: string) => {
      const { error } = await supabase.from('sale_payments').delete().eq('id', paymentId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Plată ștearsă.');
      queryClient.invalidateQueries({ queryKey: queryKeys.salePayments });
      queryClient.invalidateQueries({ queryKey: ['sale', saleId] });
      queryClient.invalidateQueries({ queryKey: queryKeys.sales });
    },
    onError: (error) => {
      toast.error(error.message || 'Nu s-a putut șterge plata.');
    },
  });

  const totalPaid = payments.reduce(
    (sum, p) => sum + (p.type === 'payment' ? p.amount : -p.amount),
    0
  );

  return { payments, isLoading, error, addPayment, deletePayment, totalPaid };
}
