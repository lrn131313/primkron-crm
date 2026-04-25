import { z } from 'zod';

export const SALE_PAYMENT_METHODS = [
  { value: 'cash', label: 'Numerar' },
  { value: 'bank_transfer', label: 'Transfer bancar' },
  { value: 'financing', label: 'Finanțare' },
  { value: 'leasing', label: 'Leasing' },
  { value: 'card', label: 'Card' },
  { value: 'mixed', label: 'Mixt' },
] as const;

export const SALE_TYPES = [
  { value: 'retail', label: 'Retail' },
  { value: 'fleet', label: 'Fleet' },
  { value: 'trade_in', label: 'Trade-in' },
  { value: 'buy_back', label: 'Buy-back' },
  { value: 'demo', label: 'Demo' },
  { value: 'internal', label: 'Intern' },
] as const;

export const SALE_DELIVERY_TYPES = [
  { value: 'dealership', label: 'Ridicare din showroom' },
  { value: 'home_delivery', label: 'Livrare la client' },
  { value: 'transport', label: 'Transport' },
] as const;

export const SALE_FORM_TABS = ['general', 'livrare', 'note'] as const;
export type SaleFormTab = (typeof SALE_FORM_TABS)[number];

export const SALE_FORM_STEPS: Array<{ value: SaleFormTab; label: string }> = [
  { value: 'general', label: 'Bază' },
  { value: 'livrare', label: 'Livrare' },
  { value: 'note', label: 'Note' },
];

export const saleFormSchema = z
  .object({
    customer_id: z.string().min(1, 'Selectează clientul'),
    car_id: z.string().optional(),
    agent_id: z.string().min(1, 'Selectează agentul'),
    sale_price: z.coerce.number().min(0, 'Prețul trebuie să fie pozitiv sau zero'),
    discount_amount: z.coerce.number().min(0, 'Discountul trebuie să fie pozitiv sau zero'),
    status: z.string().min(1, 'Selectează statusul'),
    payment_method: z.string().optional(),
    sale_type: z.string().optional(),
    delivery_type: z.string().optional(),
    estimated_delivery_date: z.string().optional(),
    actual_delivery_date: z.string().optional(),
    delivery_address: z.string().optional(),
    delivery_notes: z.string().optional(),
    is_financially_secured: z.boolean().default(false),
    notes: z.string().optional(),
    lost_reason: z.string().optional(),
    lost_reason_detail: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.discount_amount > data.sale_price) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Discountul nu poate depăși prețul de vânzare',
        path: ['discount_amount'],
      });
    }

    if (data.status === 'pierdut' && !data.lost_reason?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Selectează motivul pierderii',
        path: ['lost_reason'],
      });
    }

    if (data.delivery_type === 'transport' && !data.delivery_address?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Adresa de livrare este obligatorie pentru transport',
        path: ['delivery_address'],
      });
    }
  });

export type SaleFormValues = z.infer<typeof saleFormSchema>;

const FIELD_TAB_MAP: Partial<Record<keyof SaleFormValues, SaleFormTab>> = {
  customer_id: 'general',
  car_id: 'general',
  agent_id: 'general',
  sale_price: 'general',
  discount_amount: 'general',
  status: 'general',
  payment_method: 'general',
  sale_type: 'general',
  lost_reason: 'general',
  lost_reason_detail: 'general',
  delivery_type: 'livrare',
  estimated_delivery_date: 'livrare',
  actual_delivery_date: 'livrare',
  delivery_address: 'livrare',
  delivery_notes: 'livrare',
  is_financially_secured: 'livrare',
  notes: 'note',
};

export function normalizeSaleFormTab(defaultTab?: string): SaleFormTab {
  if (defaultTab && SALE_FORM_TABS.includes(defaultTab as SaleFormTab)) {
    return defaultTab as SaleFormTab;
  }
  return 'general';
}

export function getSaleTabWithFirstError(errors: Record<string, unknown>): SaleFormTab | null {
  for (const fieldName of Object.keys(errors)) {
    const tab = FIELD_TAB_MAP[fieldName as keyof SaleFormValues];
    if (tab) return tab;
  }
  return null;
}
