import { describe, expect, it } from 'vitest';

import type { Customer } from '@/hooks/useCustomers';

import { customerToFormValues } from '../customerToFormValues';

const baseCustomer: Customer = {
  id: 'cust-1',
  dealership_id: 'deal-1',
  added_by: 'user-1',
  customer_type: 'individual',
  email: 'ion@test.ro',
  phone: '0721234567',
  city: 'Cluj',
  county: 'Cluj',
  first_name: 'Ion',
  last_name: 'Pop',
  cnp: '1900101220018',
  cui: null,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
  deleted_at: null,
  // ... rest defaulted to null/undefined
} as Customer;

describe('customerToFormValues', () => {
  it('projects required scalar fields straight through', () => {
    const result = customerToFormValues(baseCustomer);

    expect(result.customer_type).toBe('individual');
    expect(result.first_name).toBe('Ion');
    expect(result.last_name).toBe('Pop');
    expect(result.cnp).toBe('1900101220018');
    expect(result.email).toBe('ion@test.ro');
    expect(result.phone).toBe('0721234567');
    expect(result.city).toBe('Cluj');
    expect(result.county).toBe('Cluj');
  });

  it('blanks individual-only CNP when customer_type is business', () => {
    const business = {
      ...baseCustomer,
      customer_type: 'business' as const,
      cnp: '1900101220018',
      cui: 'RO49548767',
    };
    const result = customerToFormValues(business);

    expect(result.cnp).toBe('');
    expect(result.cui).toBe('RO49548767');
  });

  it('blanks business-only CUI when customer_type is individual', () => {
    const result = customerToFormValues({ ...baseCustomer, cui: 'RO49548767' });

    expect(result.cui).toBe('');
    expect(result.cnp).toBe('1900101220018');
  });

  it('strips the time portion from ISO timestamps for date inputs', () => {
    const withDates = {
      ...baseCustomer,
      id_issue_date: '2020-05-15T08:30:00Z',
      id_expiry_date: '2030-05-15T08:30:00Z',
      representative_id_issue_date: '2019-03-01T12:00:00Z',
      representative_birth_date: '1985-06-12T00:00:00Z',
      data_estimata_cumparare: '2026-12-31T23:59:59Z',
    };
    const result = customerToFormValues(withDates);

    expect(result.id_issue_date).toBe('2020-05-15');
    expect(result.id_expiry_date).toBe('2030-05-15');
    expect(result.representative_id_issue_date).toBe('2019-03-01');
    expect(result.representative_birth_date).toBe('1985-06-12');
    expect(result.data_estimata_cumparare).toBe('2026-12-31');
  });

  it('returns empty string for null/undefined date fields', () => {
    const result = customerToFormValues({
      ...baseCustomer,
      id_issue_date: null,
      id_expiry_date: undefined as unknown as null,
      representative_birth_date: null,
    });

    expect(result.id_issue_date).toBe('');
    expect(result.id_expiry_date).toBe('');
    expect(result.representative_birth_date).toBe('');
  });

  it('coerces nullable string fields to empty strings', () => {
    const result = customerToFormValues({
      ...baseCustomer,
      street: null,
      building: null,
      legal_form: null,
      bank: null,
    });

    expect(result.street).toBe('');
    expect(result.building).toBe('');
    expect(result.legal_form).toBe('');
    expect(result.bank).toBe('');
  });

  it('preserves boolean false values without coercing them to defaults', () => {
    const result = customerToFormValues({
      ...baseCustomer,
      vat_payer: false,
      gdpr_consent: false,
      marketing_consent: false,
      trade_in: false,
      contact_same_as_representative: false,
    });

    expect(result.vat_payer).toBe(false);
    expect(result.gdpr_consent).toBe(false);
    expect(result.marketing_consent).toBe(false);
    expect(result.trade_in).toBe(false);
    expect(result.contact_same_as_representative).toBe(false);
  });

  it('falls back to "Romania" when country is null', () => {
    const result = customerToFormValues({ ...baseCustomer, country: null });
    expect(result.country).toBe('Romania');
  });

  it('falls back to "nou" lead_status when null', () => {
    const result = customerToFormValues({ ...baseCustomer, lead_status: null });
    expect(result.lead_status).toBe('nou');
  });

  it('preserves buget as number when set, undefined when null', () => {
    expect(customerToFormValues({ ...baseCustomer, buget: 50000 }).buget).toBe(50000);
    expect(customerToFormValues({ ...baseCustomer, buget: 0 }).buget).toBe(0);
    expect(customerToFormValues({ ...baseCustomer, buget: null }).buget).toBeUndefined();
  });

  it('always resets notes to empty string (notes live in a separate table)', () => {
    const result = customerToFormValues({
      ...baseCustomer,
      // @ts-expect-error — notes is intentionally not on Customer
      notes: 'should be ignored',
    });
    expect(result.notes).toBe('');
  });

  it('defaults marketing_consent_channels to empty array when null', () => {
    expect(
      customerToFormValues({ ...baseCustomer, marketing_consent_channels: null })
        .marketing_consent_channels
    ).toEqual([]);
    expect(
      customerToFormValues({
        ...baseCustomer,
        marketing_consent_channels: ['email', 'sms'],
      }).marketing_consent_channels
    ).toEqual(['email', 'sms']);
  });
});
