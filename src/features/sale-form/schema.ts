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

export const SALE_FORM_TABS = ['general', 'livrare'] as const;
export type SaleFormTab = (typeof SALE_FORM_TABS)[number];

export const SALE_FORM_STEPS: Array<{ value: SaleFormTab; label: string }> = [
  { value: 'general', label: 'Bază' },
  { value: 'livrare', label: 'Livrare' },
];

export const saleFormSchema = z
  .object({
    customer_id: z.string().min(1, 'Selectează clientul'),
    car_id: z.string().optional(),
    agent_id: z.string().min(1, 'Selectează agentul'),
    // Defaults to `null` (empty input) — user must type a value. Submitting
    // an empty field would coerce NaN; the preprocess + nullable guard
    // surfaces a clean validation message instead.
    //
    // Zero NU mai e permis. Până acum scria explicit „pozitiv sau zero", iar
    // rândul cu „0,00 €" arăta în listă exact ca o vânzare adevărată: intra la
    // numărătoare, în rapoartele agentului, în cifra de afaceri. Nu era o
    // vânzare — era o rubrică necompletată deghizată în cifră. Aceeași regulă
    // stă și în bază (`sales_noi_au_pret_de_vanzare`), ca să nu depindă de ușa
    // pe care intri.
    sale_price: z.preprocess(
      (v) => (v === '' || v === null || v === undefined ? null : v),
      z.coerce
        .number({ invalid_type_error: 'Introduceți prețul' })
        .gt(0, 'Prețul de vânzare trebuie să fie mai mare ca zero')
        .nullable()
        .refine((v) => v !== null, 'Introduceți prețul')
    ),
    discount_amount: z.preprocess(
      (v) => (v === '' || v === null || v === undefined ? 0 : v),
      z.coerce.number().min(0, 'Discountul trebuie să fie pozitiv sau zero')
    ),
    status: z.string().min(1, 'Selectează statusul'),
    payment_method: z.string().optional(),
    sale_type: z.string().optional(),
    delivery_type: z.string().optional(),
    estimated_delivery_date: z.string().optional(),
    actual_delivery_date: z.string().optional(),
    delivery_address: z.string().optional(),
    delivery_notes: z.string().optional(),
    is_financially_secured: z.boolean().default(false),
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
