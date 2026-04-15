import { z } from 'zod';

export const SERVICE_FORM_TABS = ['general', 'lucrari', 'piese', 'fotografii'] as const;
export type ServiceFormTabValue = (typeof SERVICE_FORM_TABS)[number];

export const SERVICE_FORM_STEPS: {
  value: ServiceFormTabValue;
  label: string;
  sublabel: string;
}[] = [
  { value: 'general', label: 'General', sublabel: '' },
  { value: 'lucrari', label: 'Lucrări', sublabel: '' },
  { value: 'piese', label: 'Piese', sublabel: '' },
  { value: 'fotografii', label: 'Fotografii', sublabel: '' },
];

const nullableNumber = z.preprocess(
  (val) => (val === '' || val === null || val === undefined ? null : Number(val)),
  z.number().nullable().default(null)
);

// Price fields start empty (null) so the user sees an empty input,
// not a prefilled `0` they have to delete first.
const nullablePrice = z.preprocess(
  (val) => (val === '' || val === null || val === undefined ? null : Number(val)),
  z.number().min(0).nullable().default(null)
);

const serviceItemSchema = z.object({
  id: z.string().optional(),
  item_type: z.string().default('labor'),
  description: z.string().default(''),
  quantity: z.coerce.number().min(0).default(1),
  unit_price: nullablePrice,
  sort_order: z.number().optional().nullable(),
});

const servicePartSchema = z.object({
  id: z.string().optional(),
  part_name: z.string().default(''),
  part_number: z.string().nullable().default(null),
  quantity: z.coerce.number().min(0).default(1),
  unit_price: nullablePrice,
  supplier: z.string().nullable().default(null),
  sort_order: z.number().optional().nullable(),
});

export const serviceFormSchema = z.object({
  car_id: z.string().min(1, 'Mașina este obligatorie'),
  status: z.enum(['scheduled', 'in_service', 'completed', 'cancelled']).default('scheduled'),
  priority: z.enum(['low', 'normal', 'high']).default('normal'),
  reception_date: z.string().min(1, 'Data recepției este obligatorie'),
  estimated_completion: z.string().nullable().default(null),
  km_at_reception: nullableNumber.pipe(z.number().int().min(0).nullable()),
  mechanic_text: z.string().nullable().default(null),
  internal_notes: z.string().nullable().default(null),
  currency: z.enum(['RON', 'EUR']).default('RON'),
  exchange_rate: nullableNumber.pipe(z.number().min(0).nullable()),
  items: z.array(serviceItemSchema).default([]),
  parts: z.array(servicePartSchema).default([]),
});

export type ServiceFormValues = z.infer<typeof serviceFormSchema>;

export const isValidServiceTab = (tab?: string): tab is ServiceFormTabValue =>
  !!tab && (SERVICE_FORM_TABS as readonly string[]).includes(tab);

export function getTabWithFirstError(errors: Record<string, unknown>): ServiceFormTabValue | null {
  if (
    errors.car_id ||
    errors.reception_date ||
    errors.status ||
    errors.priority ||
    errors.km_at_reception ||
    errors.mechanic_text ||
    errors.internal_notes ||
    errors.currency ||
    errors.exchange_rate ||
    errors.estimated_completion
  ) {
    return 'general';
  }
  if (errors.items) return 'lucrari';
  if (errors.parts) return 'piese';
  return null;
}
