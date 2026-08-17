import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useCurrencyFormat } from '@/contexts/CurrencyContext';
import { supabase } from '@/integrations/supabase/client';
import type { Tables, TablesInsert, TablesUpdate } from '@/integrations/supabase/types';
import { logActivity } from '@/lib/activityLogger';
import { aratEroarea } from '@/lib/aratEroarea';
import { queryKeys } from '@/lib/queryKeys';
import { useAuth } from './useAuth';

export type SalePayment = Tables<'sale_payments'>;
export type SalePaymentInsert = TablesInsert<'sale_payments'>;
export type SalePaymentUpdate = TablesUpdate<'sale_payments'>;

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
  const fmt = useCurrencyFormat();
  const dealershipId = profile?.dealership_id;

  const invalidatePaymentCaches = (customerId?: string | null, carId?: string | null) => {
    queryClient.invalidateQueries({ queryKey: queryKeys.salePaymentsPrefix });
    queryClient.invalidateQueries({ queryKey: queryKeys.salePrefix });
    queryClient.invalidateQueries({ queryKey: queryKeys.sales });
    queryClient.invalidateQueries({ queryKey: queryKeys.saleActivityLog(saleId) });
    // Payments feed Total încasat + De încasat on /facturi KPI strip.
    queryClient.invalidateQueries({ queryKey: ['invoice-kpis'] });
    if (customerId) {
      queryClient.invalidateQueries({ queryKey: queryKeys.customerSales(customerId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.customerActivityLog(customerId) });
    }
    if (carId) {
      queryClient.invalidateQueries({ queryKey: queryKeys.carSale(carId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.carActivityLog(carId) });
    }
  };

  const {
    data: payments = [],
    isLoading,
    error,
  } = useQuery({
    queryKey: queryKeys.salePayments(dealershipId, saleId),
    queryFn: async () => {
      if (!saleId || !dealershipId) return [];
      // V-S13 — defense-in-depth dealership filter on top of RLS so a stray
      // bug in policy SQL can't leak across dealerships from this hook.
      const { data, error } = await supabase
        .from('sale_payments')
        .select('*')
        .eq('sale_id', saleId)
        .eq('dealership_id', dealershipId)
        .order('payment_date', { ascending: false });
      if (error) throw error;
      return data as SalePayment[];
    },
    enabled: !!saleId && !!dealershipId,
  });

  const addPayment = useMutation({
    mutationFn: async (
      payment: Omit<SalePaymentInsert, 'dealership_id' | 'created_by' | 'sale_id'>
    ) => {
      if (!dealershipId || !profile?.id || !saleId) {
        throw new Error('Date lipsă');
      }
      // V-S12 — derive dealership_id from the sale itself (composite FK already
      // enforces this at the DB layer; this just makes the source-of-truth
      // explicit so a profile_id desync can't slip a payment under the wrong
      // dealership when the FK check is one day relaxed).
      const { data: saleRow, error: saleErr } = await supabase
        .from('sales')
        .select('dealership_id, customer_id, car_id')
        .eq('id', saleId)
        .eq('dealership_id', dealershipId)
        .is('deleted_at', null)
        .maybeSingle();
      if (saleErr) throw saleErr;
      if (!saleRow) throw new Error('Vânzarea nu a fost găsită.');

      const { data, error } = await supabase
        .from('sale_payments')
        .insert({
          ...payment,
          sale_id: saleId,
          dealership_id: saleRow.dealership_id,
          created_by: profile.id,
        })
        .select('*, sale:sales!fk_sale_payment_sale(customer_id, car_id)')
        .single();
      if (error) throw error;
      return data as SalePayment & { sale: { customer_id: string | null; car_id: string | null } };
    },
    onSuccess: (data) => {
      toast.success('Plată înregistrată.');
      invalidatePaymentCaches(data.sale?.customer_id, data.sale?.car_id);
      if (profile && saleId) {
        void logActivity({
          actionType: 'payment_added',
          entityType: 'sale',
          entityId: saleId,
          customerId: data.sale?.customer_id || undefined,
          carId: data.sale?.car_id || undefined,
          description: `Plată înregistrată: ${fmt(Number(data.amount), 'EUR')}`,
          metadata: { sale_id: saleId, payment_id: data.id },
        }).catch(() => {});
      }
    },
    onError: (error) => {
      aratEroarea(error, 'Nu s-a putut înregistra plata.');
    },
  });

  const updatePayment = useMutation({
    mutationFn: async ({ paymentId, data }: { paymentId: string; data: SalePaymentUpdate }) => {
      if (!dealershipId) throw new Error('Dealership invalid');
      const { data: row, error } = await supabase
        .from('sale_payments')
        .update(data)
        .eq('id', paymentId)
        .eq('dealership_id', dealershipId)
        .select('*, sale:sales!fk_sale_payment_sale(customer_id, car_id)')
        .maybeSingle();
      if (error) throw error;
      if (!row) throw new Error('Plata nu a fost găsită.');
      return row as SalePayment & {
        sale: { customer_id: string | null; car_id: string | null };
      };
    },
    onSuccess: (data) => {
      toast.success('Plată actualizată.');
      invalidatePaymentCaches(data.sale?.customer_id, data.sale?.car_id);
      if (profile && saleId) {
        void logActivity({
          actionType: 'payment_updated',
          entityType: 'sale',
          entityId: saleId,
          customerId: data.sale?.customer_id || undefined,
          carId: data.sale?.car_id || undefined,
          description: `Plată editată: ${fmt(Number(data.amount), 'EUR')}`,
          metadata: { sale_id: saleId, payment_id: data.id },
        }).catch(() => {});
      }
    },
    onError: (error) => {
      aratEroarea(error, 'Nu s-a putut actualiza plata.');
    },
  });

  const deletePayment = useMutation({
    mutationFn: async (paymentId: string) => {
      if (!dealershipId) throw new Error('Dealership invalid');
      // V-S2 — dealership filter + .select().maybeSingle() so we know what we
      // deleted (for activity log + cache invalidation) and so RLS bypass is
      // impossible if the policy ever drifts.
      const { data, error } = await supabase
        .from('sale_payments')
        .delete()
        .eq('id', paymentId)
        .eq('dealership_id', dealershipId)
        .select('id, amount, sale_id, sale:sales!fk_sale_payment_sale(customer_id, car_id)')
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error('Plata nu a fost găsită.');
      return data as {
        id: string;
        amount: number;
        sale_id: string;
        sale: { customer_id: string | null; car_id: string | null } | null;
      };
    },
    onSuccess: (data) => {
      toast.success('Plată ștearsă.');
      invalidatePaymentCaches(data.sale?.customer_id, data.sale?.car_id);
      if (profile && saleId) {
        void logActivity({
          actionType: 'payment_deleted',
          entityType: 'sale',
          entityId: saleId,
          customerId: data.sale?.customer_id || undefined,
          carId: data.sale?.car_id || undefined,
          description: `Plată ștearsă: ${fmt(Number(data.amount), 'EUR')}`,
          metadata: { sale_id: saleId, payment_id: data.id },
        }).catch(() => {});
      }
    },
    onError: (error) => {
      aratEroarea(error, 'Nu s-a putut șterge plata.');
    },
  });

  const totalPaid = payments.reduce(
    (sum, p) => sum + (p.type === 'payment' ? p.amount : -p.amount),
    0
  );

  return { payments, isLoading, error, addPayment, updatePayment, deletePayment, totalPaid };
}
