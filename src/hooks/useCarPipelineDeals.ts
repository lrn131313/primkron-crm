import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';

export interface CarPipelineDeal {
  id: string;
  deal_name: string;
  stage: string;
  expected_price: number | null;
  created_at: string;
  customer: {
    first_name: string | null;
    last_name: string | null;
    company_name: string | null;
    customer_type: string;
  } | null;
}

/**
 * Fetches open pipeline deals (not won / not lost) for a given car. Used by
 * CarDetailPage's header strip + CarStatusCard's "Pipeline" row.
 */
export function useCarPipelineDeals(carId: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.carPipelineDeals(carId ?? ''),
    queryFn: async ({ signal }) => {
      if (!carId) return [] as CarPipelineDeal[];
      const { data, error } = await supabase
        .from('sales_pipeline')
        .select(
          'id, deal_name, stage, expected_price, created_at, customer:customers!customer_id(first_name, last_name, company_name, customer_type)'
        )
        .eq('car_id', carId)
        .is('deleted_at', null)
        .neq('stage', 'castigat')
        .neq('stage', 'pierdut')
        .abortSignal(signal)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as CarPipelineDeal[];
    },
    enabled: !!carId,
  });
}
