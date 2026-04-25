import type { TestDrivePageFormValues } from '@/features/test-drives/form/schema';
import type { TestDriveDetail } from '@/features/test-drives/hooks/useTestDriveById';

/**
 * Hydrates the page form from an existing test drive (EDIT mode). Date is
 * normalised to `YYYY-MM-DDTHH:mm` so the DateTimePicker mounts with the
 * saved slot. `notes` stays empty — per-entity notes live in the
 * `test_drive_notes` table and are managed on the detail page, not the form.
 */
export function testDriveToFormValues(
  testDrive: TestDriveDetail,
  profileId?: string
): TestDrivePageFormValues {
  return {
    customer_id: testDrive.customer_id || '',
    car_id: testDrive.car_id || '',
    test_drive_date: testDrive.test_drive_date
      ? new Date(testDrive.test_drive_date).toISOString().slice(0, 16)
      : '',
    test_drive_route: testDrive.test_drive_route || '',
    test_drive_duration: testDrive.test_drive_duration || undefined,
    test_drive_km_start: testDrive.test_drive_km_start ?? undefined,
    test_drive_km_end: testDrive.test_drive_km_end ?? undefined,
    assigned_agent_id: testDrive.assigned_agent_id || profileId || '',
    status: testDrive.status || 'scheduled',
    test_drive_interested: testDrive.test_drive_interested === true,
    notes: '',
    customer_feedback: testDrive.customer_feedback || '',
  };
}
