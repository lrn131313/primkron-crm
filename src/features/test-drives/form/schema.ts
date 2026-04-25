import { z } from 'zod';

// Base schema — shared between dialog and page forms.
export const testDriveFormSchema = z.object({
  car_id: z.string().min(1, 'Selectează o mașină'),
  assigned_agent_id: z.string().optional(),
  test_drive_date: z.string().optional(),
  test_drive_route: z.string().optional(),
  test_drive_duration: z.coerce.number().min(0).optional(),
  test_drive_km_start: z.coerce.number().min(0).optional(),
  test_drive_km_end: z.coerce.number().min(0).optional(),
  status: z.string().optional(),
  test_drive_interested: z.boolean().optional(),
  notes: z.string().optional(),
});

export type TestDriveFormValues = z.infer<typeof testDriveFormSchema>;

// Page-mode schema — requires customer_id (selected explicitly) and
// includes a post-drive feedback field. Adds cross-field validation
// for km_end >= km_start.
export const testDrivePageFormSchema = testDriveFormSchema
  .extend({
    customer_id: z.string().min(1, 'Selectează un client'),
    customer_feedback: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (
      data.test_drive_km_start !== undefined &&
      data.test_drive_km_end !== undefined &&
      data.test_drive_km_end < data.test_drive_km_start
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'KM final trebuie să fie mai mare sau egal cu KM plecare',
        path: ['test_drive_km_end'],
      });
    }
  });

export type TestDrivePageFormValues = z.infer<typeof testDrivePageFormSchema>;

// Form tabs — test drive is single-tab, kept as an array for symmetry with
// other modules (Customer / Service / Car) and to ease future expansion.
export const TEST_DRIVE_FORM_TABS = ['detalii'] as const;
export type TestDriveFormTab = (typeof TEST_DRIVE_FORM_TABS)[number];

export const TEST_DRIVE_FORM_STEPS: { value: TestDriveFormTab; label: string }[] = [
  { value: 'detalii', label: 'Programare' },
];
