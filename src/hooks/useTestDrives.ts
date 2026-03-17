import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';

export interface TestDriveWithRelations {
  id: string;
  test_drive_date: string | null;
  test_drive_route: string | null;
  status: string | null;
  customer: {
    first_name: string | null;
    last_name: string | null;
    company_name: string | null;
    customer_type: string;
    phone: string;
  } | null;
  car: {
    make: string;
    model: string;
    year: number;
    stock_number: string;
  } | null;
}

export function useUpcomingTestDrives() {
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;

  return useQuery({
    queryKey: ['upcoming-test-drives', dealershipId],
    queryFn: async () => {
      if (!dealershipId) return [];

      const now = new Date();
      now.setHours(0, 0, 0, 0);

      const { data, error } = await supabase
        .from('test_drives')
        .select(`
          id,
          test_drive_date,
          test_drive_route,
          status,
          customer:customers!test_drives_customer_id_fkey(first_name, last_name, company_name, customer_type, phone),
          car:cars!test_drives_car_id_fkey(make, model, year, stock_number)
        `)
        .eq('dealership_id', dealershipId)
        .gte('test_drive_date', now.toISOString())
        .not('status', 'in', '("cancelled","no_show")')
        .order('test_drive_date', { ascending: true })
        .limit(15);

      if (error) throw error;
      return data as unknown as TestDriveWithRelations[];
    },
    enabled: !!dealershipId,
  });
}

export function useTestDrivesByCar(carId: string | undefined) {
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;

  return useQuery({
    queryKey: ['test-drives-by-car', carId, dealershipId],
    queryFn: async () => {
      if (!carId || !dealershipId) return [];

      const { data, error } = await supabase
        .from('test_drives')
        .select(`
          id,
          test_drive_date,
          test_drive_route,
          status,
          customer:customers!test_drives_customer_id_fkey(id, first_name, last_name, company_name, customer_type, phone),
          car:cars!test_drives_car_id_fkey(make, model, year, stock_number)
        `)
        .eq('dealership_id', dealershipId)
        .eq('car_id', carId)
        .order('test_drive_date', { ascending: false });

      if (error) throw error;
      return data as unknown as (TestDriveWithRelations & { customer: { id: string } | null })[];
    },
    enabled: !!carId && !!dealershipId,
  });
}
