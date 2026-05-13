import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export interface ServiceTestDriveIncidentLink {
  incident: {
    id: string;
    test_drive_id: string;
    description: string;
    damage_zones: string | null;
    responsible_party: string | null;
    created_at: string;
  };
  testDrive: {
    id: string;
    customer_id: string | null;
    car_id: string;
    test_drive_date: string | null;
  } | null;
}

export function useServiceTestDriveIncident(serviceOrderId: string | null | undefined) {
  return useQuery<ServiceTestDriveIncidentLink | null>({
    queryKey: ['service-test-drive-incident', serviceOrderId],
    queryFn: async () => {
      if (!serviceOrderId) return null;

      // Single round-trip with PostgREST embed (SVC-Q5).
      const { data: incident, error } = await supabase
        .from('test_drive_incidents')
        .select(
          'id, test_drive_id, description, damage_zones, responsible_party, created_at, ' +
            'testDrive:test_drives!test_drive_id(id, customer_id, car_id, test_drive_date)'
        )
        .eq('service_order_id', serviceOrderId)
        .maybeSingle();

      if (error) throw error;
      if (!incident) return null;

      const { testDrive, ...incidentFields } = incident as unknown as {
        id: string;
        test_drive_id: string;
        description: string;
        damage_zones: string | null;
        responsible_party: string | null;
        created_at: string;
        testDrive: ServiceTestDriveIncidentLink['testDrive'] | null;
      };
      return { incident: incidentFields, testDrive: testDrive ?? null };
    },
    enabled: !!serviceOrderId,
  });
}
