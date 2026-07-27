import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';

/**
 * Fetches active (non-deleted) sales records for a given customer, ordered
 * newest first. Used by the Customer details KPIs + Sales tab. Consumers that
 * only need the count should still go through this hook so the query key is
 * reused and the network is hit only once per customer id.
 *
 * V-M9 — adds explicit dealership filter on top of RLS so the query key
 * varies per dealership and is invalidated correctly across tenant flips.
 */
export const useCustomerSales = (customerId?: string) => {
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;

  return useQuery({
    queryKey: customerId
      ? [...queryKeys.customerSales(customerId), dealershipId]
      : ['customer-sales', undefined, dealershipId],
    enabled: !!customerId && !!dealershipId,
    queryFn: async () => {
      if (!customerId || !dealershipId) return [];
      const { data, error } = await supabase
        .from('sales')
        .select(
          // `total_paid` = rulajul din sale_payments (EURO). E singura sursă
          // reală de „încasat"; fila de facturi însuma înainte facturile
          // acceptate de ANAF, ceea ce e o stare de transmitere, nu o plată.
          'id, status, sale_price, remaining_amount, total_paid, substatus, created_at, car:cars!car_id(make, model, year, vin)'
        )
        .eq('customer_id', customerId)
        .eq('dealership_id', dealershipId)
        .is('deleted_at', null)
        .order('created_at', { ascending: false })
        .limit(50);
      if (error) throw error;
      return data || [];
    },
  });
};
