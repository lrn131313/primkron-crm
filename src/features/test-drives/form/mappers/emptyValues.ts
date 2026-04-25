import type { TestDrivePageFormValues } from '@/features/test-drives/form/schema';

/**
 * Initial form state for ADD mode (page form). Optional pre-seed values come
 * from the route (e.g. `?customerId=...&carId=...` when opened from a
 * customer/car detail page) and from the authenticated profile so the
 * current user is the default assigned agent.
 */
export function getEmptyTestDriveFormValues(
  profileId?: string,
  customerId?: string,
  carId?: string
): TestDrivePageFormValues {
  return {
    customer_id: customerId || '',
    car_id: carId || '',
    test_drive_date: '',
    test_drive_route: '',
    test_drive_duration: undefined,
    test_drive_km_start: undefined,
    test_drive_km_end: undefined,
    assigned_agent_id: profileId || '',
    status: 'scheduled',
    test_drive_interested: false,
    notes: '',
    customer_feedback: '',
  };
}
