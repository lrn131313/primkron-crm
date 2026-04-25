import type { TestDrivePageFormValues } from '@/features/test-drives/form/schema';

/**
 * Common field projection — both insert and update payloads use the same
 * shape (optional on every column), so we share one mapper and fold the
 * `id` in at the call site for updates.
 */
function toPayload(values: TestDrivePageFormValues) {
  return {
    // String fields — empty string should drop to undefined (use `||`).
    customer_id: values.customer_id || undefined,
    car_id: values.car_id || undefined,
    test_drive_date: values.test_drive_date || undefined,
    test_drive_route: values.test_drive_route || undefined,
    assigned_agent_id: values.assigned_agent_id || undefined,
    status: values.status || undefined,
    // Numeric fields — preserve legitimate 0 (use `??`, not `||`).
    test_drive_duration: values.test_drive_duration ?? undefined,
    test_drive_km_start: values.test_drive_km_start ?? undefined,
    test_drive_km_end: values.test_drive_km_end ?? undefined,
    // Boolean — preserve legitimate `false`. `values.test_drive_interested || undefined`
    // silently dropped "not interested" on save (use `??`).
    test_drive_interested: values.test_drive_interested ?? undefined,
  };
}

/**
 * Payload for `useCreateTestDrive`. `customer_feedback` is created-only —
 * updates never write feedback from the form (it's edited on the detail
 * page once the drive is completed).
 */
export function formValuesToTestDriveInsert(values: TestDrivePageFormValues) {
  return {
    ...toPayload(values),
    customer_feedback: values.customer_feedback || undefined,
  };
}

/**
 * Payload for `useUpdateTestDrive` — same shape plus the row `id`.
 */
export function formValuesToTestDriveUpdate(values: TestDrivePageFormValues, id: string) {
  return {
    id,
    ...toPayload(values),
  };
}
