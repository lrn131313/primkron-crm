import { beforeEach, describe, expect, it } from 'vitest';
import {
  customerFormSchema,
  getSavedCustomerType,
  saveCustomerType,
} from '@/features/customer-form/schema';

// This file tests the ACTUAL production schema imported from
// @/features/customer-form/schema. Do NOT redefine the schema inline
// — that creates a phantom copy that drifts silently from production.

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
// customer_type enum validation (discriminated union)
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
// CNP validation — delegates to strictCnpField + validateCnp (Luhn-based)
// ==========================================================================
describe('customerFormSchema — CNP validation', () => {
  // Note: strictCnpField uses validateCnp which checks the Romanian CNP
  // checksum. '1900101123456' is NOT a valid Luhn checksum CNP, so the
  // production schema rejects it even though it has 13 digits.

  it('allows empty CNP for individual (optional)', () => {
    const result = customerFormSchema.safeParse(validIndividual({ cnp: '' }));
    expect(result.success).toBe(true);
  });

  it('allows undefined CNP for individual', () => {
    const result = customerFormSchema.safeParse(validIndividual({ cnp: undefined }));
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

  it('rejects CNP with invalid Luhn checksum', () => {
    // 13 digits but not a real CNP — delegated to validateCnp
    const result = customerFormSchema.safeParse(validIndividual({ cnp: '1234567890123' }));
    expect(result.success).toBe(false);
    if (!result.success) {
      const cnpIssue = result.error.issues.find((i) => i.path.includes('cnp'));
      expect(cnpIssue).toBeDefined();
    }
  });
});

// ==========================================================================
// CUI validation (business — 2 to 10 chars)
// ==========================================================================
describe('customerFormSchema — CUI validation (business)', () => {
  // strictCuiField checks length + validateCuiFormat; `RO` prefix is allowed.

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

  it('rejects empty CUI for business', () => {
    const result = customerFormSchema.safeParse(validBusiness({ cui: '' }));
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
    const result = customerFormSchema.safeParse(validIndividual());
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
// getSavedCustomerType — localStorage helper
// ==========================================================================
describe('getSavedCustomerType', () => {
  beforeEach(() => localStorage.clear());

  it('returns "individual" when nothing is saved', () => {
    expect(getSavedCustomerType()).toBe('individual');
  });

  it('returns "business" when "business" is saved', () => {
    saveCustomerType('business');
    expect(getSavedCustomerType()).toBe('business');
  });

  it('returns "individual" when "individual" is saved', () => {
    saveCustomerType('individual');
    expect(getSavedCustomerType()).toBe('individual');
  });

  it('returns "individual" for unknown/invalid values', () => {
    localStorage.setItem('crm:last_customer_type', 'company');
    expect(getSavedCustomerType()).toBe('individual');
  });
});
