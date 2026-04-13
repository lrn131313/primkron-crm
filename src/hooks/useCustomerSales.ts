import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

/**
 * Fetches active (non-deleted) sales records for a given customer, ordered
 * newest first. Used by the Customer details KPIs + Sales tab. Consumers that
 * only need the count should still go through this hook so the query key is
 * reused and the network is hit only once per customer id.
 */
export const useCustomerSales = (customerId?: string) => {
  return useQuery({
    queryKey: ['customer-sales', customerId],
    enabled: !!customerId,
    queryFn: async () => {
      if (!customerId) return [];
      const { data, error } = await supabase
        .from('sales')
        .select(
          'id, status, sale_price, remaining_amount, substatus, created_at, car:cars!car_id(make, model, year)'
        )
        .eq('customer_id', customerId)
        .is('deleted_at', null)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data || [];
    },
  });
};
