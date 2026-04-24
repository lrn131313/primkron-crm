import { addMinutes } from 'date-fns';

/**
 * Human-readable label for a team member — prefers full_name, falls back to
 * "first last", then email.
 */
export const getAgentLabel = (m: {
  full_name?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  email: string;
}) => m.full_name || `${m.first_name || ''} ${m.last_name || ''}`.trim() || m.email;

/**
 * Returns true if the candidate test drive window overlaps an existing
 * scheduled TD on the same car (ignores cancelled / no_show). When editing
 * an existing TD, pass its id in `editingTestDriveId` to exclude itself.
 */
export const checkOverlap = (
  allTestDrives: Array<{
    id?: string;
    car_id: string | null;
    status?: string | null;
    test_drive_date?: string | null;
    test_drive_duration?: number | null;
  }>,
  carId: string,
  dateStr: string,
  duration: number,
  editingTestDriveId?: string
): boolean => {
  if (!carId || !dateStr || !duration) return false;
  const newStart = new Date(dateStr).getTime();
  if (Number.isNaN(newStart)) return false;
  const newEnd = addMinutes(new Date(dateStr), duration).getTime();

  return allTestDrives.some((td) => {
    if (editingTestDriveId && td.id === editingTestDriveId) return false;
    if (td.car_id !== carId) return false;
    if (['cancelled', 'no_show'].includes(td.status || '')) return false;
    if (!td.test_drive_date || !td.test_drive_duration) return false;
    const existStart = new Date(td.test_drive_date).getTime();
    const existEnd = addMinutes(new Date(td.test_drive_date), td.test_drive_duration).getTime();
    return newStart < existEnd && newEnd > existStart;
  });
};

/**
 * Returns true if the car already has a scheduled TD that would block
 * scheduling another one. When editing an existing TD, pass its id to exclude it.
 */
export const hasActiveTestDrive = (
  allTestDrives: Array<{
    id?: string;
    car_id: string | null;
    status?: string | null;
  }>,
  carId: string,
  editingTestDriveId?: string
): boolean => {
  return allTestDrives.some(
    (td) =>
      td.car_id === carId &&
      td.status === 'scheduled' &&
      (!editingTestDriveId || td.id !== editingTestDriveId)
  );
};
