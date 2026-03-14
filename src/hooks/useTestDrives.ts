import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';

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
        .from('contracts')
        .select(`
          id, 
          test_drive_date, 
          test_drive_route, 
          status,
          customer:customers!contracts_customer_id_fkey(first_name, last_name, company_name, customer_type, phone),
          car:cars!contracts_car_id_fkey(make, model, year, stock_number)
        `)
        .eq('dealership_id', dealershipId)
        .eq('document_type', 'test_drive')
        .gte('test_drive_date', now.toISOString())
        .neq('status', 'cancelled')
        .order('test_drive_date', { ascending: true })
        .limit(15);

      if (error) throw error;
      return data as unknown as TestDriveWithRelations[];
    },
    enabled: !!dealershipId,
  });
}
