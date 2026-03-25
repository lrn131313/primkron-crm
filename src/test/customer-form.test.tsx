import { beforeEach, describe, expect, it } from 'vitest';
import { getSavedCustomerType } from '@/components/customers/CustomerFormDialog';
import { z } from 'zod';

// Replicate the exact validation schema from CustomerFormDialog.tsx
// (not exported, so we duplicate it here for isolated testing)
const romanianPhoneRegex = /^(\+40|0)(2|3|7)\d{8}$/;

const customerFormSchema = z
  .object({
    customer_type: z.enum(['individual', 'business']),
    first_name: z.string().optional(),
    last_name: z.string().optional(),
    cnp: z.string().optional(),
    cui: z.string().optional(),
    id_series: z.string().optional(),
    id_number: z.string().optional(),
    company_name: z.string().optional(),
    vat_payer: z.boolean().default(false),
    bank: z.string().optional(),
    iban: z.string().optional(),
    reg_commerce: z.string().optional(),
    representative_first_name: z.string().optional(),
    representative_last_name: z.string().optional(),
    representative_position: z.string().optional(),
    email: z.string().email('Email invalid'),
    phone: z
      .string()
      .min(1, 'Telefonul este obligatoriu')
      .refine((val) => romanianPhoneRegex.test(val.replace(/\s/g, '')), {
        message: 'Număr de telefon invalid. Folosește formatul: 07XXXXXXXX',
      }),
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
    driving_license_number: z.string().optional(),
    birth_date: z.string().optional(),
    gdpr_consent: z.boolean().default(false),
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

// Helper: build a valid base individual customer
function validIndividual(overrides: Record<string, unknown> = {}) {
  return {
    customer_type: 'individual' as const,
    first_name: 'Ion',
    last_name: 'Popescu',
    email: 'ion@test.com',
    phone: '0712345678',
    city: 'București',
    county: 'București',
    ...overrides,
  };
}

// Helper: build a valid base business customer
function validBusiness(overrides: Record<string, unknown> = {}) {
  return {
    customer_type: 'business' as const,
    company_name: 'SC Test SRL',
    cui: '12345678',
    email: 'contact@test.ro',
    phone: '0212345678',
    city: 'Cluj',
    county: 'Cluj',
    ...overrides,
  };
}

// ==========================================================================
// customer_type enum validation
// ==========================================================================
describe('customerFormSchema — customer_type', () => {
  it('accepts "individual"', () => {
    const result = customerFormSchema.safeParse(validIndividual());
    expect(result.success).toBe(true);
  });

  it('accepts "business"', () => {
    const result = customerFormSchema.safeParse(validBusiness());
    expect(result.success).toBe(true);
  });

  it('rejects "company" — NEVER allowed', () => {
    const result = customerFormSchema.safeParse(validIndividual({ customer_type: 'company' }));
    expect(result.success).toBe(false);
  });

  it('rejects empty customer_type', () => {
    const result = customerFormSchema.safeParse(validIndividual({ customer_type: '' }));
    expect(result.success).toBe(false);
  });
});

// ==========================================================================
// Individual required fields
// ==========================================================================
describe('customerFormSchema — individual required fields', () => {
  it('requires first_name for individual', () => {
    const result = customerFormSchema.safeParse(validIndividual({ first_name: '' }));
    expect(result.success).toBe(false);
    if (!result.success) {
      const paths = result.error.issues.map((i) => i.path.join('.'));
      expect(paths).toContain('first_name');
    }
  });

  it('requires last_name for individual', () => {
    const result = customerFormSchema.safeParse(validIndividual({ last_name: '' }));
    expect(result.success).toBe(false);
    if (!result.success) {
      const paths = result.error.issues.map((i) => i.path.join('.'));
      expect(paths).toContain('last_name');
    }
  });

  it('fails if first_name is whitespace only', () => {
    const result = customerFormSchema.safeParse(validIndividual({ first_name: '   ' }));
    expect(result.success).toBe(false);
  });

  it('does NOT require company_name for individual', () => {
    const result = customerFormSchema.safeParse(validIndividual({ company_name: '' }));
    expect(result.success).toBe(true);
  });
});

// ==========================================================================
// Business required fields
// ==========================================================================
describe('customerFormSchema — business required fields', () => {
  it('requires company_name for business', () => {
    const result = customerFormSchema.safeParse(validBusiness({ company_name: '' }));
    expect(result.success).toBe(false);
    if (!result.success) {
      const paths = result.error.issues.map((i) => i.path.join('.'));
      expect(paths).toContain('company_name');
    }
  });

  it('requires cui (CUI) for business', () => {
    const result = customerFormSchema.safeParse(validBusiness({ cui: '' }));
    expect(result.success).toBe(false);
    if (!result.success) {
      const paths = result.error.issues.map((i) => i.path.join('.'));
      expect(paths).toContain('cui');
    }
  });

  it('does NOT require first_name for business', () => {
    const result = customerFormSchema.safeParse(validBusiness({ first_name: '' }));
    expect(result.success).toBe(true);
  });

  it('does NOT require last_name for business', () => {
    const result = customerFormSchema.safeParse(validBusiness({ last_name: '' }));
    expect(result.success).toBe(true);
  });
});

// ==========================================================================
// CNP validation (individual — 13 digits)
// ==========================================================================
describe('customerFormSchema — CNP validation', () => {
  it('accepts valid 13-digit CNP', () => {
    const result = customerFormSchema.safeParse(validIndividual({ cnp: '1900101123456' }));
    expect(result.success).toBe(true);
  });

  it('rejects CNP shorter than 13 digits', () => {
    const result = customerFormSchema.safeParse(validIndividual({ cnp: '12345' }));
    expect(result.success).toBe(false);
    if (!result.success) {
      const cnpIssue = result.error.issues.find((i) => i.path.includes('cnp'));
      expect(cnpIssue).toBeDefined();
      expect(cnpIssue?.message).toContain('13');
    }
  });

  it('rejects CNP longer than 13 digits', () => {
    const result = customerFormSchema.safeParse(validIndividual({ cnp: '19001011234567' }));
    expect(result.success).toBe(false);
  });

  it('allows empty CNP for individual (optional)', () => {
    const result = customerFormSchema.safeParse(validIndividual({ cnp: '' }));
    expect(result.success).toBe(true);
  });

  it('allows undefined CNP for individual', () => {
    const result = customerFormSchema.safeParse(validIndividual({ cnp: undefined }));
    expect(result.success).toBe(true);
  });
});

// ==========================================================================
// CUI validation (business — 2 to 10 chars)
// ==========================================================================
describe('customerFormSchema — CUI validation (business)', () => {
  it('accepts valid CUI with 8 digits', () => {
    const result = customerFormSchema.safeParse(validBusiness({ cui: '12345678' }));
    expect(result.success).toBe(true);
  });

  it('accepts minimum CUI length (2)', () => {
    const result = customerFormSchema.safeParse(validBusiness({ cui: '12' }));
    expect(result.success).toBe(true);
  });

  it('accepts maximum CUI length (10)', () => {
    const result = customerFormSchema.safeParse(validBusiness({ cui: '1234567890' }));
    expect(result.success).toBe(true);
  });

  it('rejects CUI shorter than 2 chars', () => {
    const result = customerFormSchema.safeParse(validBusiness({ cui: '1' }));
    expect(result.success).toBe(false);
    if (!result.success) {
      const cuiIssue = result.error.issues.find((i) => i.path.includes('cui'));
      expect(cuiIssue).toBeDefined();
    }
  });

  it('rejects CUI longer than 10 chars', () => {
    const result = customerFormSchema.safeParse(validBusiness({ cui: '12345678901' }));
    expect(result.success).toBe(false);
  });
});

// ==========================================================================
// Email validation
// ==========================================================================
describe('customerFormSchema — email validation', () => {
  it('accepts valid email', () => {
    const result = customerFormSchema.safeParse(validIndividual({ email: 'test@example.com' }));
    expect(result.success).toBe(true);
  });

  it('rejects invalid email format', () => {
    const result = customerFormSchema.safeParse(validIndividual({ email: 'not-an-email' }));
    expect(result.success).toBe(false);
    if (!result.success) {
      const emailIssue = result.error.issues.find((i) => i.path.includes('email'));
      expect(emailIssue).toBeDefined();
      expect(emailIssue?.message).toBe('Email invalid');
    }
  });

  it('rejects empty email', () => {
    const result = customerFormSchema.safeParse(validIndividual({ email: '' }));
    expect(result.success).toBe(false);
  });
});

// ==========================================================================
// Phone validation (Romanian format)
// ==========================================================================
describe('customerFormSchema — phone validation', () => {
  it('accepts mobile phone 07XXXXXXXX', () => {
    const result = customerFormSchema.safeParse(validIndividual({ phone: '0712345678' }));
    expect(result.success).toBe(true);
  });

  it('accepts landline phone 02XXXXXXXX', () => {
    const result = customerFormSchema.safeParse(validIndividual({ phone: '0212345678' }));
    expect(result.success).toBe(true);
  });

  it('accepts landline phone 03XXXXXXXX', () => {
    const result = customerFormSchema.safeParse(validIndividual({ phone: '0312345678' }));
    expect(result.success).toBe(true);
  });

  it('accepts +40 prefix', () => {
    const result = customerFormSchema.safeParse(validIndividual({ phone: '+40712345678' }));
    expect(result.success).toBe(true);
  });

  it('rejects empty phone', () => {
    const result = customerFormSchema.safeParse(validIndividual({ phone: '' }));
    expect(result.success).toBe(false);
  });

  it('rejects phone with letters', () => {
    const result = customerFormSchema.safeParse(validIndividual({ phone: '07abcdefgh' }));
    expect(result.success).toBe(false);
  });

  it('rejects phone that is too short', () => {
    const result = customerFormSchema.safeParse(validIndividual({ phone: '071234' }));
    expect(result.success).toBe(false);
  });

  it('rejects phone that starts with 04', () => {
    const result = customerFormSchema.safeParse(validIndividual({ phone: '0412345678' }));
    expect(result.success).toBe(false);
  });

  it('accepts phone with spaces (stripped before validation)', () => {
    // The schema uses .replace(/\s/g, '') before testing
    const result = customerFormSchema.safeParse(validIndividual({ phone: '071 234 5678' }));
    expect(result.success).toBe(true);
  });
});

// ==========================================================================
// Required address fields
// ==========================================================================
describe('customerFormSchema — address fields', () => {
  it('requires city', () => {
    const result = customerFormSchema.safeParse(validIndividual({ city: '' }));
    expect(result.success).toBe(false);
    if (!result.success) {
      const cityIssue = result.error.issues.find((i) => i.path.includes('city'));
      expect(cityIssue).toBeDefined();
    }
  });

  it('requires county', () => {
    const result = customerFormSchema.safeParse(validIndividual({ county: '' }));
    expect(result.success).toBe(false);
    if (!result.success) {
      const countyIssue = result.error.issues.find((i) => i.path.includes('county'));
      expect(countyIssue).toBeDefined();
    }
  });

  it('street is optional', () => {
    const result = customerFormSchema.safeParse(validIndividual({ street: '' }));
    expect(result.success).toBe(true);
  });
});

// ==========================================================================
// Defaults
// ==========================================================================
describe('customerFormSchema — defaults', () => {
  it('defaults country to Romania', () => {
    const input = validIndividual();
    // country is not provided, should default
    const result = customerFormSchema.safeParse(input);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.country).toBe('Romania');
    }
  });

  it('defaults lead_status to "nou"', () => {
    const result = customerFormSchema.safeParse(validIndividual());
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.lead_status).toBe('nou');
    }
  });

  it('defaults gdpr_consent to false', () => {
    const result = customerFormSchema.safeParse(validIndividual());
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.gdpr_consent).toBe(false);
    }
  });

  it('defaults vat_payer to false', () => {
    const result = customerFormSchema.safeParse(validBusiness());
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.vat_payer).toBe(false);
    }
  });
});

// ==========================================================================
// Full form roundtrip
// ==========================================================================
describe('customerFormSchema — full valid submission', () => {
  it('parses a complete individual customer form', () => {
    const input = {
      customer_type: 'individual' as const,
      first_name: 'Ion',
      last_name: 'Popescu',
      cnp: '1900101123456',
      id_series: 'BZ',
      id_number: '123456',
      email: 'ion@test.com',
      phone: '0712345678',
      city: 'București',
      county: 'București',
      street: 'Calea Victoriei',
      street_number: '10',
      gdpr_consent: true,
      lead_status: 'nou',
      lead_source: 'Showroom',
      notes: 'Test note',
    };
    const result = customerFormSchema.safeParse(input);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.first_name).toBe('Ion');
      expect(result.data.last_name).toBe('Popescu');
      expect(result.data.cnp).toBe('1900101123456');
    }
  });

  it('parses a complete business customer form', () => {
    const input = {
      customer_type: 'business' as const,
      company_name: 'SC Test SRL',
      cui: '12345678',
      vat_payer: true,
      bank: 'BRD',
      iban: 'RO49AAAA1B31007593840000',
      reg_commerce: 'J40/123/2020',
      representative_first_name: 'Ion',
      representative_last_name: 'Popescu',
      representative_position: 'Administrator',
      email: 'contact@test.ro',
      phone: '0212345678',
      city: 'Cluj',
      county: 'Cluj',
      gdpr_consent: true,
    };
    const result = customerFormSchema.safeParse(input);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.company_name).toBe('SC Test SRL');
      expect(result.data.vat_payer).toBe(true);
    }
  });
});

// ==========================================================================
// getSavedCustomerType — localStorage helper
// ==========================================================================
describe('getSavedCustomerType', () => {
  beforeEach(() => localStorage.clear());

  it('returns "individual" when nothing is saved', () => {
    expect(getSavedCustomerType()).toBe('individual');
  });

  it('returns "business" when "business" is saved', () => {
    localStorage.setItem('crm:last_customer_type', 'business');
    expect(getSavedCustomerType()).toBe('business');
  });

  it('returns "individual" when "individual" is saved', () => {
    localStorage.setItem('crm:last_customer_type', 'individual');
    expect(getSavedCustomerType()).toBe('individual');
  });

  it('returns "individual" for unknown/invalid values', () => {
    localStorage.setItem('crm:last_customer_type', 'company');
    expect(getSavedCustomerType()).toBe('individual');
  });
});

// ==========================================================================
// Romanian phone regex standalone tests
// ==========================================================================
describe('Romanian phone regex', () => {
  const testPhone = (phone: string) => romanianPhoneRegex.test(phone.replace(/\s/g, ''));

  it.each([
    ['0712345678', true],
    ['0212345678', true],
    ['0312345678', true],
    ['+40712345678', true],
    ['+40212345678', true],
    ['07 123 456 78', true], // spaces stripped
    ['0412345678', false], // 04 not allowed
    ['0612345678', false], // 06 not allowed
    ['071234567', false], // too short
    ['07123456789', false], // too long
    ['abcdefghij', false], // letters
    ['', false], // empty
  ])('phone "%s" → %s', (phone, expected) => {
    expect(testPhone(phone)).toBe(expected);
  });
});
