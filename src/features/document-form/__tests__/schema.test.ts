import { describe, expect, it } from 'vitest';
import {
  documentFormSchema,
  isFinancialDocument,
  isTestDriveDocument,
} from '@/features/document-form/schema';

// =============================================================================
// Extensibility fix (387eea8): document_type is a free registry slug, NOT the
// compile-time enum of the 7 defaults. Per-dealer custom slugs must pass form
// validation; unknown/inactive slugs are rejected server-side by
// useCreateContract's registry lookup (see contract-create-registry.test.ts).
// =============================================================================

describe('documentFormSchema — document_type as registry slug', () => {
  it('accepts an arbitrary per-dealer custom slug', () => {
    const result = documentFormSchema.safeParse({
      document_type: 'custom_dealer_doc',
    });

    expect(result.success).toBe(true);
  });

  it('custom slug skips the static requires-flags refinement (no customer/car required client-side)', () => {
    // Unknown slugs are not in CONTRACT_TYPES — superRefine must skip them
    // (registry lookup in useCreateContract enforces requires-flags instead).
    const result = documentFormSchema.safeParse({
      document_type: 'custom_dealer_doc',
      customer_id: undefined,
      car_id: undefined,
    });

    expect(result.success).toBe(true);
  });

  it('rejects empty string with the Romanian required message', () => {
    const result = documentFormSchema.safeParse({ document_type: '' });

    expect(result.success).toBe(false);
    if (!result.success) {
      const issue = result.error.issues.find((i) => i.path[0] === 'document_type');
      expect(issue?.message).toBe('Tipul documentului este obligatoriu');
    }
  });

  it('known default type still enforces requires-flags via the static map', () => {
    // 'oferta' requires both customer and car in CONTRACT_TYPES — the
    // enum→string widening must NOT have disabled the superRefine for
    // the 7 built-in types.
    const result = documentFormSchema.safeParse({ document_type: 'oferta' });

    expect(result.success).toBe(false);
    if (!result.success) {
      const paths = result.error.issues.map((i) => i.path[0]);
      expect(paths).toContain('customer_id');
      expect(paths).toContain('car_id');
    }
  });

  it('known default type with both parties passes', () => {
    const result = documentFormSchema.safeParse({
      document_type: 'oferta',
      customer_id: 'cust-1',
      car_id: 'car-1',
    });

    expect(result.success).toBe(true);
  });
});

describe('schema predicates accept arbitrary slugs (string, not ContractType)', () => {
  it('isFinancialDocument: financial defaults true, custom slug false, undefined false', () => {
    expect(isFinancialDocument('oferta')).toBe(true);
    expect(isFinancialDocument('cvc_cadru')).toBe(true);
    expect(isFinancialDocument('custom_dealer_doc')).toBe(false);
    expect(isFinancialDocument(undefined)).toBe(false);
  });

  it('isTestDriveDocument: only the test_drive slug', () => {
    expect(isTestDriveDocument('test_drive')).toBe(true);
    expect(isTestDriveDocument('custom_dealer_doc')).toBe(false);
    expect(isTestDriveDocument(undefined)).toBe(false);
  });
});
