import { z } from 'zod';

// Romanian phone validation: 10 digits, starts with 07, 02, 03, or +40
const romanianPhoneRegex = /^(\+40|0)(2|3|7)\d{8}$/;

export const customerFormSchema = z
  .object({
    customer_type: z.enum(['individual', 'business']),
    // Individual fields
    first_name: z.string().optional(),
    last_name: z.string().optional(),
    cnp: z.string().optional(),
    cui: z.string().optional(),
    id_series: z.string().optional(),
    id_number: z.string().optional(),
    id_issued_by: z.string().optional(),
    id_issue_date: z.string().optional(),
    id_expiry_date: z.string().optional(),
    // Business fields
    company_name: z.string().optional(),
    legal_form: z.string().optional(),
    vat_payer: z.boolean().default(false),
    bank: z.string().optional(),
    iban: z.string().optional(),
    reg_commerce: z.string().optional(),
    representative_first_name: z.string().optional(),
    representative_last_name: z.string().optional(),
    representative_position: z.string().optional(),
    representative_cnp: z.string().optional(),
    representative_id_series: z.string().optional(),
    representative_id_number: z.string().optional(),
    representative_id_issued_by: z.string().optional(),
    representative_id_issue_date: z.string().optional(),
    representative_id_expiry_date: z.string().optional(),
    representative_birth_date: z.string().optional(),
    representative_driving_license: z.string().optional(),
    // Contact (PJ)
    contact_phone: z.string().optional(),
    contact_email: z.string().optional(),
    contact_same_as_representative: z.boolean().default(false),
    // Contact
    email: z.string().email('Email invalid'),
    phone: z
      .string()
      .min(1, 'Telefonul este obligatoriu')
      .refine((val) => romanianPhoneRegex.test(val.replace(/\s/g, '')), {
        message: 'Număr de telefon invalid. Folosește formatul: 07XXXXXXXX',
      }),
    // Address
    city: z.string().min(1, 'Orașul este obligatoriu'),
    county: z.string().min(1, 'Județul este obligatoriu'),
    street: z.string().optional(),
    street_number: z.string().optional(),
    building: z.string().optional(),
    staircase: z.string().optional(),
    floor: z.string().optional(),
    apartment: z.string().optional(),
    postal_code: z.string().optional(),
    country: z.string().default('Romania'),
    // Extra fields
    driving_license_number: z.string().optional(),
    birth_date: z.string().optional(),
    // GDPR
    gdpr_consent: z.boolean().default(false),
    // Marketing consent
    marketing_consent: z.boolean().default(false),
    marketing_consent_channels: z.array(z.string()).default([]),
    // Lead info
    lead_status: z.string().default('nou'),
    lead_source: z.string().optional(),
    notes: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.customer_type === 'individual') {
      if (!data.first_name || data.first_name.trim() === '') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Prenumele este obligatoriu',
          path: ['first_name'],
        });
      }
      if (!data.last_name || data.last_name.trim() === '') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Numele este obligatoriu',
          path: ['last_name'],
        });
      }
      if (data.cnp && data.cnp.length !== 13) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'CNP trebuie să aibă 13 cifre',
          path: ['cnp'],
        });
      }
    } else {
      if (!data.company_name || data.company_name.trim() === '') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Denumirea firmei este obligatorie',
          path: ['company_name'],
        });
      }
      if (!data.cui || data.cui.trim() === '') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'CUI este obligatoriu',
          path: ['cui'],
        });
      } else if (data.cui.length < 2 || data.cui.length > 10) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'CUI trebuie să aibă între 2 și 10 caractere',
          path: ['cui'],
        });
      }
    }
  });

export type CustomerFormData = z.infer<typeof customerFormSchema>;

export const TABS = ['contact', 'documents', 'marketing'] as const;
export type TabValue = (typeof TABS)[number];

export const STEPS: { value: TabValue; label: string; sublabel: string }[] = [
  { value: 'contact', label: 'Contact', sublabel: '& Locație' },
  { value: 'documents', label: 'Documente', sublabel: 'și ID' },
  { value: 'marketing', label: 'Marketing', sublabel: '& Note' },
];

export interface CustomerFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  customer: import('@/hooks/useCustomers').Customer | null;
  onSubmit: (
    data: Omit<import('@/hooks/useCustomers').CustomerInsert, 'dealership_id' | 'added_by'>
  ) => Promise<void>;
  isSubmitting: boolean;
  mode?: 'dialog' | 'page';
  defaultTab?: string;
  onTabChange?: (tab: string) => void;
  defaultType?: 'individual' | 'business';
}

export const LAST_CUSTOMER_TYPE_KEY = 'lastCustomerType';

export const getSavedCustomerType = (): 'individual' | 'business' => {
  try {
    const saved = localStorage.getItem(LAST_CUSTOMER_TYPE_KEY);
    if (saved === 'individual' || saved === 'business') return saved;
  } catch {
    // localStorage not available
  }
  return 'individual';
};
