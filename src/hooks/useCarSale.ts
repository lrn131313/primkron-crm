import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';

export interface CarSaleHeader {
  id: string;
  status: string;
  customer: {
    first_name: string | null;
    last_name: string | null;
    company_name: string | null;
    customer_type: string;
  } | null;
}

/**
 * Fetches the single active (non-cancelled) sale linked to a car, used by
 * CarDetailPage's header strip + CarStatusCard. Returns null if no active
 * sale exists.
 *
 * Mirrors the abortSignal + queryKey convention from Slice 1.
 */
export function useCarSale(carId: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.carSale(carId ?? ''),
    queryFn: async ({ signal }) => {
      if (!carId) return null;
      const { data, error } = await supabase
        .from('sales')
        .select(
          'id, status, customer:customers!customer_id(first_name, last_name, company_name, customer_type)'
        )
        .eq('car_id', carId)
        .is('deleted_at', null)
        .not('status', 'eq', 'cancelled')
        .abortSignal(signal)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return (data ?? null) as CarSaleHeader | null;
    },
    enabled: !!carId,
  });
}
