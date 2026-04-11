import { z } from 'zod';

import { validateCuiFormat } from '@/lib/efactura/validateCui';
import { validateCnp } from '@/lib/validateCnp';

/** Shape returned by the find_duplicate_customers RPC */
export interface DuplicateMatch {
  id: string;
  customer_type: string;
  first_name: string | null;
  last_name: string | null;
  company_name: string | null;
  email: string | null;
  phone: string | null;
  cnp: string | null;
  cui: string | null;
  match_reasons: string[];
  match_score: number;
}

// localStorage key for remembering the last-used customer type across sessions
const LAST_CUSTOMER_TYPE_KEY = 'crm:last_customer_type';

/** Returns the customer type last selected by the user, defaulting to 'individual'. */
export function getSavedCustomerType(): 'individual' | 'business' {
  try {
    const saved = localStorage.getItem(LAST_CUSTOMER_TYPE_KEY);
    return saved === 'business' ? 'business' : 'individual';
  } catch {
    return 'individual';
  }
}

export function saveCustomerType(type: 'individual' | 'business') {
  try {
    localStorage.setItem(LAST_CUSTOMER_TYPE_KEY, type);
  } catch {
    /* ignore storage errors */
  }
}

// Romanian phone validation: 10 digits, starts with 07, 02, 03, or +40
const romanianPhoneRegex = /^(\+40|0)(2|3|7)\d{8}$/;

// ── Reusable field schemas ──

const ibanField = z
  .string()
  .optional()
  .transform((val) => {
    const cleaned = val?.trim().toUpperCase().replace(/\s/g, '');
    return cleaned || undefined;
  })
  .superRefine((val, ctx) => {
    if (val && !/^RO\d{2}[A-Z]{4}[A-Z0-9]{16}$/.test(val)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'IBAN invalid. Format: RO49AAAA1B31007593840000',
      });
    }
  });

const strictCnpField = z
  .string()
  .optional()
  .superRefine((val, ctx) => {
    if (!val) return;
    if (val.length !== 13) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'CNP trebuie să aibă 13 cifre' });
      return;
    }
    const result = validateCnp(val);
    if (!result.valid) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: result.error || 'CNP invalid',
      });
    }
  });

const strictRepresentativeCnpField = z
  .string()
  .optional()
  .superRefine((val, ctx) => {
    if (!val) return;
    if (val.length !== 13) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'CNP reprezentant trebuie să aibă 13 cifre',
      });
      return;
    }
    const result = validateCnp(val);
    if (!result.valid) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: result.error || 'CNP reprezentant invalid',
      });
    }
  });

const strictCuiField = z
  .string()
  .optional()
  .superRefine((val, ctx) => {
    if (!val || val.trim() === '') {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'CUI este obligatoriu' });
      return;
    }
    const trimmed = val.trim();
    if (trimmed.length < 2 || trimmed.length > 10) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'CUI trebuie să aibă între 2 și 10 caractere',
      });
      return;
    }
    if (!validateCuiFormat(trimmed)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Format CUI invalid' });
    }
  });

// Fields shared structurally between both branches. Spread into each branch
// so the discriminated union keeps a flat shape — RHF + form components can
// access every path regardless of the active customer_type.
const sharedFields = {
  // Contact
  email: z.string().email('Email invalid'),
  phone: z
    .string()
    .min(1, 'Telefonul este obligatoriu')
    .refine((val) => romanianPhoneRegex.test(val.replace(/\s/g, '')), {
      message: 'Număr de telefon invalid. Folosește formatul: 07XXXXXXXX',
    }),
  secondary_phone: z.string().optional(),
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
  // ID document (rendered on PF tab, structurally shared)
  id_series: z.string().optional(),
  id_number: z.string().optional(),
  id_issued_by: z.string().optional(),
  id_issue_date: z.string().optional(),
  id_expiry_date: z.string().optional(),
  // Financials
  bank: z.string().optional(),
  iban: ibanField,
  // Extra
  driving_license_number: z.string().optional(),
  birth_date: z.string().optional(),
  // GDPR + marketing
  gdpr_consent: z.boolean().default(false),
  marketing_consent: z.boolean().default(false),
  marketing_consent_channels: z.array(z.string()).default([]),
  // Lead
  lead_status: z.string().default('nou'),
  lead_source: z.string().optional(),
  notes: z.string().optional(),
  // Vehicle interest
  model_interes: z.string().optional(),
  buget: z.coerce.number().optional(),
  tip_finantare: z.string().optional(),
  trade_in: z.boolean().default(false),
  trade_in_descriere: z.string().optional(),
  competitor: z.string().optional(),
  data_estimata_cumparare: z.string().optional(),
  // Vestigial (other branch's required fields) — kept so RHF paths resolve
  // uniformly; validation is no-op on this branch.
  legal_form: z.string().optional(),
  vat_payer: z.boolean().default(false),
  reg_commerce: z.string().optional(),
  representative_first_name: z.string().optional(),
  representative_last_name: z.string().optional(),
  representative_position: z.string().optional(),
  representative_id_series: z.string().optional(),
  representative_id_number: z.string().optional(),
  representative_id_issued_by: z.string().optional(),
  representative_id_issue_date: z.string().optional(),
  representative_id_expiry_date: z.string().optional(),
  representative_birth_date: z.string().optional(),
  representative_driving_license: z.string().optional(),
  contact_phone: z.string().optional(),
  contact_email: z.string().optional(),
  contact_same_as_representative: z.boolean().default(false),
};

const individualSchema = z.object({
  customer_type: z.literal('individual'),
  first_name: z.string().min(1, 'Prenumele este obligatoriu'),
  last_name: z.string().min(1, 'Numele este obligatoriu'),
  cnp: strictCnpField,
  // Business-side placeholders (validation no-ops on this branch)
  company_name: z.string().optional(),
  cui: z.string().optional(),
  representative_cnp: z.string().optional(),
  ...sharedFields,
});

const businessSchema = z.object({
  customer_type: z.literal('business'),
  company_name: z.string().min(1, 'Denumirea firmei este obligatorie'),
  cui: strictCuiField,
  representative_cnp: strictRepresentativeCnpField,
  // Individual-side placeholders
  first_name: z.string().optional(),
  last_name: z.string().optional(),
  cnp: z.string().optional(),
  ...sharedFields,
});

export const customerFormSchema = z.discriminatedUnion('customer_type', [
  individualSchema,
  businessSchema,
]);

export type CustomerFormData = z.infer<typeof customerFormSchema>;

export const TABS = ['contact', 'documente', 'marketing'] as const;
export type TabValue = (typeof TABS)[number];

export const STEPS: { value: TabValue; label: string; sublabel: string }[] = [
  { value: 'contact', label: 'Contact', sublabel: '& Locație' },
  { value: 'documente', label: 'Documente', sublabel: 'și ID' },
  { value: 'marketing', label: 'Marketing', sublabel: '& Note' },
];
