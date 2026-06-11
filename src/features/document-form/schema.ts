import { z } from 'zod';
import { CONTRACT_TYPES, type ContractType } from '@/hooks/useContracts';
import { FINANCIAL_DOC_TYPES } from '@/lib/documentTypeGroups';

// "Note" tab removed — notes are added separately from the document
// detail page (Note tab on the sidebar). Keeping it on the create/edit
// form duplicated the surface and confused the lifecycle.
export type TabValue = 'tip' | 'parti' | 'date';

export const STEPS: { value: TabValue; label: string }[] = [
  { value: 'tip', label: 'Tip Document' },
  { value: 'parti', label: 'Părți' },
  { value: 'date', label: 'Date' },
];

export const documentFormSchema = z
  .object({
    document_type: z.enum([
      'cvcs',
      'test_drive',
      'cvc_cadru',
      'oferta',
      'anexa_spec',
      'ditl_inreg',
      'ditl_scot',
      'atestare',
      'pvr',
    ] as [ContractType, ...ContractType[]]),

    // Părți
    customer_id: z.string().optional(),
    car_id: z.string().optional(),
    assigned_agent_id: z.string().optional(),

    // Date — financial (conditionally required for sales documents)
    sale_price: z.coerce.number().min(0).optional(),
    down_payment: z.coerce.number().min(0).optional(),
    discount: z.coerce.number().min(0).optional(),
    payment_method: z.string().optional(),
    signed_date: z.string().optional(),

    // Date — test drive (conditionally required for test_drive)
    test_drive_date: z.string().optional(),
    test_drive_route: z.string().optional(),
    test_drive_duration: z.coerce.number().min(0).optional(),
    test_drive_km_start: z.coerce.number().min(0).optional(),
    test_drive_km_end: z.coerce.number().min(0).optional(),
  })
  .superRefine((data, ctx) => {
    const typeInfo = CONTRACT_TYPES.find((t) => t.value === data.document_type);
    if (!typeInfo) return;

    if (typeInfo.requiresCustomer && !data.customer_id) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['customer_id'],
        message: 'Clientul este obligatoriu pentru acest tip de document',
      });
    }
    if (typeInfo.requiresCar && !data.car_id) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['car_id'],
        message: 'Mașina este obligatorie pentru acest tip de document',
      });
    }

    // Test drive: date + route required
    if (data.document_type === 'test_drive') {
      if (!data.test_drive_date) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['test_drive_date'],
          message: 'Data și ora test drive sunt obligatorii',
        });
      }
    }
  });

export type DocumentFormData = z.infer<typeof documentFormSchema>;

/** Financial-section visibility (price entry) — NOT "counts as a sale contract". */
export function isFinancialDocument(type: ContractType | undefined): boolean {
  return !!type && FINANCIAL_DOC_TYPES.includes(type);
}

export function isTestDriveDocument(type: ContractType | undefined): boolean {
  return type === 'test_drive';
}

/** Tab order required for "Continuă" / "Înapoi" navigation. */
export const TAB_ORDER: TabValue[] = STEPS.map((s) => s.value);

export function nextTab(current: TabValue): TabValue | null {
  const idx = TAB_ORDER.indexOf(current);
  return idx < TAB_ORDER.length - 1 ? TAB_ORDER[idx + 1] : null;
}

export function prevTab(current: TabValue): TabValue | null {
  const idx = TAB_ORDER.indexOf(current);
  return idx > 0 ? TAB_ORDER[idx - 1] : null;
}
