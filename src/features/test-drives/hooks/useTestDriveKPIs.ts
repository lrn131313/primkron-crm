import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';

export interface TestDriveKPIs {
  total: number;
  scheduled: number;
  completed: number;
  cancelled: number;
  no_show: number;
}

export function useTestDriveKPIs() {
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;

  return useQuery({
    queryKey: queryKeys.testDriveKpis(dealershipId),
    queryFn: async (): Promise<TestDriveKPIs> => {
      if (!dealershipId) return { total: 0, scheduled: 0, completed: 0, cancelled: 0, no_show: 0 };

      const { data, error } = await supabase.rpc('get_test_drive_kpis', {
        p_dealership_id: dealershipId,
      });

      if (error) throw error;

      const row = Array.isArray(data) ? data[0] : data;
      return {
        total: Number(row?.total ?? 0),
        scheduled: Number(row?.scheduled ?? 0),
        completed: Number(row?.completed ?? 0),
        cancelled: Number(row?.cancelled ?? 0),
        no_show: Number(row?.no_show ?? 0),
      };
    },
    enabled: !!dealershipId,
  });
}
