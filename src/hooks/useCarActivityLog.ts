import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { ActivityLogEntry } from './useCustomerActivityLog';
import { queryKeys } from '@/lib/queryKeys';

export function useCarActivityLog(carId: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.carActivityLog(carId),
    queryFn: async () => {
      if (!carId) return [];
      const { data, error } = await supabase
        .from('activity_log')
        .select(
          'id, action_type, entity_type, entity_id, description, user_name, created_at, metadata'
        )
        .eq('car_id', carId)
        .order('created_at', { ascending: false })
        .limit(50);
      if (error) throw error;
      return (data || []) as ActivityLogEntry[];
    },
    enabled: !!carId,
  });
}
