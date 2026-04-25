import { useQuery } from '@tanstack/react-query';
import type { TestDriveWithRelations } from '@/features/test-drives/hooks/useTestDrives';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';

// ============================================================================
// Types
// ============================================================================

// Extended interface for detail page (richer customer + car data)
export interface TestDriveDetail extends Omit<TestDriveWithRelations, 'customer' | 'car'> {
  customer: {
    id: string;
    first_name: string | null;
    last_name: string | null;
    company_name: string | null;
    customer_type: string;
    phone: string;
    email: string;
    city: string;
    county: string | null;
    cnp: string | null;
    cui: string | null;
    representative_cnp: string | null;
    representative_id_series: string | null;
    representative_id_number: string | null;
    lead_status: string | null;
    representative_first_name: string | null;
    representative_last_name: string | null;
  } | null;
  car: {
    id: string;
    make: string;
    model: string;
    year: number;
    stock_number: string;
    vin: string;
    registration_number: string | null;
    engine: string | null;
    horsepower: number | null;
    transmission: string | null;
    fuel_type: string | null;
    mileage: number | null;
    color_exterior: string | null;
    status: string | null;
    list_price: number | null;
    primary_image_url: string | null;
    vehicle_condition: string;
  } | null;
}

export interface ActiveTestDriveInfo {
  id: string;
  customer_id: string;
  customer_first_name: string | null;
  customer_last_name: string | null;
  customer_company_name: string | null;
  customer_type: string | null;
  car_id: string;
  assigned_agent_id: string | null;
  agent_full_name: string | null;
  test_drive_date: string | null;
  status: string;
}

// ============================================================================
// Hooks
// ============================================================================

export function useTestDriveById(id: string | undefined) {
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;

  return useQuery({
    queryKey: queryKeys.testDrive(id, dealershipId),
    queryFn: async () => {
      if (!dealershipId || !id) return null;

      const { data, error } = await supabase
        .from('test_drives')
        .select(`
          id,
          created_at,
          updated_at,
          test_drive_date,
          test_drive_route,
          test_drive_duration,
          test_drive_km_start,
          test_drive_km_end,
          test_drive_interested,
          assigned_agent_id,
          status,
          notes,
          customer_feedback,
          test_drive_checklist,
          contract_id,
          customer_id,
          car_id,
          created_by,
          customer:customers!test_drives_customer_id_fkey(id, first_name, last_name, company_name, customer_type, phone, email, city, county, cnp, cui, representative_cnp, representative_id_series, representative_id_number, lead_status, representative_first_name, representative_last_name),
          car:cars!test_drives_car_id_fkey(id, make, model, year, stock_number, vin, registration_number, engine, horsepower, transmission, fuel_type, mileage, color_exterior, status, list_price, primary_image_url, vehicle_condition),
          agent:profiles!test_drives_assigned_agent_id_profiles_fkey(id, first_name, last_name, full_name)
        `)
        .eq('id', id)
        .eq('dealership_id', dealershipId)
        .single();

      if (error) throw error;
      return data as unknown as TestDriveDetail;
    },
    enabled: !!dealershipId && !!id,
  });
}

/**
 * Returns the active test drive (scheduled/in_progress) for a given car, or null.
 * Used by the add-dialog liability flow to detect conflicts before submission.
 */
export function useActiveTestDriveForCar(carId: string | undefined) {
  const { profile } = useAuth();

  return useQuery({
    queryKey: queryKeys.activeTestDriveForCar(carId, profile?.dealership_id),
    queryFn: async () => {
      if (!profile?.dealership_id || !carId) return null;
      const { data, error } = await supabase.rpc('get_active_test_drive_for_car', {
        p_dealership_id: profile.dealership_id,
        p_car_id: carId,
      });
      if (error) throw error;
      return (data && data.length > 0 ? data[0] : null) as ActiveTestDriveInfo | null;
    },
    enabled: !!profile?.dealership_id && !!carId,
  });
}
