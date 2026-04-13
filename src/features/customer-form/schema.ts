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

// ── Customer form schema ──
//
// This used to be a `z.discriminatedUnion('customer_type', [individualSchema,
// businessSchema])` where both branches spread the same `sharedFields` AND
// redeclared the *other* branch's required fields as optional placeholders.
// The result: zero type narrowing from the union (both branches had every
// field), and a lot of boilerplate duplication.
//
// The flat-with-`superRefine` form below is functionally equivalent for
// consumers (every field is addressable on the single `CustomerFormData`
// type regardless of `customer_type`) and honest about what the schema
// actually does: validate shared fields unconditionally, then run conditional
// required-field checks based on `customer_type`.

export const customerFormSchema = z
  .object({
    customer_type: z.enum(['individual', 'business']),

    // Individual identity (conditionally required via superRefine)
    first_name: z.string().optional(),
    last_name: z.string().optional(),
    cnp: z.string().optional(),

    // Business identity (conditionally required via superRefine)
    company_name: z.string().optional(),
    cui: z.string().optional(),
    representative_cnp: z.string().optional(),

    // Contact (always required)
    email: z.string().email('Email invalid'),
    phone: z
      .string()
      .min(1, 'Telefonul este obligatoriu')
      .refine((val) => romanianPhoneRegex.test(val.replace(/\s/g, '')), {
        message: 'Număr de telefon invalid. Folosește formatul: 07XXXXXXXX',
      }),
    secondary_phone: z.string().optional(),

    // Address (city + county required, rest optional)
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

    // Business-only structural fields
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
      // CNP is optional for individuals, but when provided must be valid
      if (data.cnp && data.cnp.trim() !== '') {
        if (data.cnp.length !== 13) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'CNP trebuie să aibă 13 cifre',
            path: ['cnp'],
          });
        } else {
          const result = validateCnp(data.cnp);
          if (!result.valid) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: result.error || 'CNP invalid',
              path: ['cnp'],
            });
          }
        }
      }
    } else {
      // business
      if (!data.company_name || data.company_name.trim() === '') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Denumirea firmei este obligatorie',
          path: ['company_name'],
        });
      }
      const cui = data.cui?.trim() ?? '';
      if (cui === '') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'CUI este obligatoriu',
          path: ['cui'],
        });
      } else if (cui.length < 2 || cui.length > 10) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'CUI trebuie să aibă între 2 și 10 caractere',
          path: ['cui'],
        });
      } else if (!validateCuiFormat(cui)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Format CUI invalid',
          path: ['cui'],
        });
      }
      // Representative CNP is optional but must be valid when present
      if (data.representative_cnp && data.representative_cnp.trim() !== '') {
        if (data.representative_cnp.length !== 13) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'CNP reprezentant trebuie să aibă 13 cifre',
            path: ['representative_cnp'],
          });
        } else {
          const result = validateCnp(data.representative_cnp);
          if (!result.valid) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: result.error || 'CNP reprezentant invalid',
              path: ['representative_cnp'],
            });
          }
        }
      }
    }
  });

export type CustomerFormData = z.infer<typeof customerFormSchema>;

export const TABS = ['contact', 'documente', 'marketing'] as const;
export type TabValue = (typeof TABS)[number];

export const STEPS: { value: TabValue; label: string; sublabel: string }[] = [
  { value: 'contact', label: 'Contact', sublabel: '& Locație' },
  { value: 'documente', label: 'Documente', sublabel: 'și ID' },
  { value: 'marketing', label: 'Marketing', sublabel: '& Note' },
];
