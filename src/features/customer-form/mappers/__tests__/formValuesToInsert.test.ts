import { describe, expect, it } from 'vitest';

import type { CustomerFormData } from '@/features/customer-form/schema';
import type { Customer } from '@/hooks/useCustomers';

import { EMPTY_FORM_VALUES } from '../emptyValues';
import { formValuesToInsert } from '../formValuesToInsert';

const individualForm: CustomerFormData = {
  ...EMPTY_FORM_VALUES,
  customer_type: 'individual',
  first_name: 'Ion',
  last_name: 'Pop',
  cnp: '1900101220018',
  email: 'ion@test.ro',
  phone: '0721234567',
  city: 'Cluj',
  county: 'Cluj',
};

const businessForm: CustomerFormData = {
  ...EMPTY_FORM_VALUES,
  customer_type: 'business',
  company_name: 'HARDTECH MOTORS S.R.L.',
  cui: 'RO49548767',
  legal_form: 'SRL',
  representative_first_name: 'Maria',
  representative_last_name: 'Ionescu',
  representative_cnp: '2850515220018',
  email: 'office@hardtech.ro',
  phone: '0721234567',
  city: 'Cluj',
  county: 'Cluj',
};

describe('formValuesToInsert — individual', () => {
  it('projects PF identity fields onto the payload', () => {
    const out = formValuesToInsert(individualForm, null);

    expect(out.customer_type).toBe('individual');
    expect(out.first_name).toBe('Ion');
    expect(out.last_name).toBe('Pop');
    expect(out.cnp).toBe('1900101220018');
  });

  it('nulls every PJ-only field on PF submit', () => {
    const out = formValuesToInsert(individualForm, null);

    expect(out.cui).toBeNull();
    expect(out.company_name).toBeNull();
    expect(out.legal_form).toBeNull();
    expect(out.reg_commerce).toBeNull();
    expect(out.representative_cnp).toBeNull();
    expect(out.representative_first_name).toBeNull();
    expect(out.representative_last_name).toBeNull();
    expect(out.representative_id_series).toBeNull();
    expect(out.representative_birth_date).toBeNull();
    expect(out.contact_phone).toBeNull();
    expect(out.contact_email).toBeNull();
    expect(out.contact_same_as_representative).toBe(false);
  });

  it('strips spaces from phone before persisting', () => {
    const out = formValuesToInsert(
      { ...individualForm, phone: '0722 123 456' },
      null
    );
    expect(out.phone).toBe('0722123456');
  });

  it('coerces empty strings to null for optional address fields', () => {
    const out = formValuesToInsert(
      { ...individualForm, street: '', building: '', postal_code: '' },
      null
    );
    expect(out.street).toBeNull();
    expect(out.building).toBeNull();
    expect(out.postal_code).toBeNull();
  });
});

describe('formValuesToInsert — business', () => {
  it('projects PJ identity fields onto the payload', () => {
    const out = formValuesToInsert(businessForm, null);

    expect(out.customer_type).toBe('business');
    expect(out.company_name).toBe('HARDTECH MOTORS S.R.L.');
    expect(out.cui).toBe('RO49548767');
    expect(out.legal_form).toBe('SRL');
    expect(out.representative_first_name).toBe('Maria');
    expect(out.representative_cnp).toBe('2850515220018');
  });

  it('uppercases representative_id_series', () => {
    const out = formValuesToInsert(
      { ...businessForm, representative_id_series: 'cj' },
      null
    );
    expect(out.representative_id_series).toBe('CJ');
  });

  it('nulls every PF-only ID field on PJ submit', () => {
    const out = formValuesToInsert(
      {
        ...businessForm,
        id_series: 'CJ',
        id_number: '123456',
        id_issued_by: 'SPCLEP',
      },
      null
    );

    expect(out.cnp).toBeNull();
    expect(out.id_series).toBeNull();
    expect(out.id_number).toBeNull();
    expect(out.id_issued_by).toBeNull();
    expect(out.id_issue_date).toBeNull();
    expect(out.id_expiry_date).toBeNull();
  });
});

describe('formValuesToInsert — consent dates', () => {
  it('stamps gdpr_consent_date to now when toggled on for the first time', () => {
    const before = Date.now();
    const out = formValuesToInsert(
      { ...individualForm, gdpr_consent: true },
      null
    );
    const after = Date.now();

    expect(out.gdpr_consent).toBe(true);
    expect(out.gdpr_consent_date).not.toBeNull();
    const ts = new Date(out.gdpr_consent_date!).getTime();
    expect(ts).toBeGreaterThanOrEqual(before);
    expect(ts).toBeLessThanOrEqual(after);
  });

  it('preserves the original gdpr_consent_date on edit', () => {
    const original = '2024-03-15T10:00:00Z';
    const existingCustomer = { gdpr_consent_date: original } as Customer;

    const out = formValuesToInsert(
      { ...individualForm, gdpr_consent: true },
      existingCustomer
    );
    expect(out.gdpr_consent_date).toBe(original);
  });

  it('clears gdpr_consent_date when consent is revoked', () => {
    const out = formValuesToInsert(
      { ...individualForm, gdpr_consent: false },
      { gdpr_consent_date: '2024-03-15T10:00:00Z' } as Customer
    );
    expect(out.gdpr_consent_date).toBeNull();
  });

  it('nulls marketing_consent_channels when consent is off', () => {
    const out = formValuesToInsert(
      {
        ...individualForm,
        marketing_consent: false,
        marketing_consent_channels: ['email', 'sms'],
      },
      null
    );
    expect(out.marketing_consent_channels).toBeNull();
  });

  it('nulls marketing_consent_channels when consent is on but channels empty', () => {
    const out = formValuesToInsert(
      { ...individualForm, marketing_consent: true, marketing_consent_channels: [] },
      null
    );
    expect(out.marketing_consent_channels).toBeNull();
  });

  it('persists marketing_consent_channels when both consent and channels are present', () => {
    const out = formValuesToInsert(
      {
        ...individualForm,
        marketing_consent: true,
        marketing_consent_channels: ['email', 'sms'],
      },
      null
    );
    expect(out.marketing_consent_channels).toEqual(['email', 'sms']);
  });
});

describe('formValuesToInsert — vehicle interest', () => {
  it('clears trade_in_descriere when trade_in is false', () => {
    const out = formValuesToInsert(
      {
        ...individualForm,
        trade_in: false,
        trade_in_descriere: 'Logan 2018',
      },
      null
    );
    expect(out.trade_in_descriere).toBeNull();
  });

  it('preserves trade_in_descriere when trade_in is true', () => {
    const out = formValuesToInsert(
      { ...individualForm, trade_in: true, trade_in_descriere: 'Logan 2018' },
      null
    );
    expect(out.trade_in_descriere).toBe('Logan 2018');
  });

  it('passes buget through unchanged, including 0 and undefined', () => {
    expect(formValuesToInsert({ ...individualForm, buget: 50000 }, null).buget).toBe(50000);
    expect(formValuesToInsert({ ...individualForm, buget: 0 }, null).buget).toBe(0);
    expect(formValuesToInsert({ ...individualForm, buget: undefined }, null).buget).toBeNull();
  });
});
