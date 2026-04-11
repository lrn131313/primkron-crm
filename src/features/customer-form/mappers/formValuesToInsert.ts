import type { CustomerFormData } from '@/features/customer-form/schema';
import type { Customer, CustomerInsert } from '@/hooks/useCustomers';

type CustomerInsertPayload = Omit<CustomerInsert, 'dealership_id' | 'added_by'>;

/**
 * Build the shared (type-agnostic) part of the insert payload — fields that
 * are persisted regardless of customer_type. Type-specific fields are added
 * by the per-type adapters below.
 */
function baseInsert(
  data: CustomerFormData,
  existingCustomer: Customer | null
): CustomerInsertPayload {
  return {
    customer_type: data.customer_type,
    email: data.email,
    phone: data.phone.replace(/\s/g, ''),
    city: data.city,
    county: data.county || null,
    street: data.street || null,
    street_number: data.street_number || null,
    building: data.building || null,
    staircase: data.staircase || null,
    floor: data.floor || null,
    apartment: data.apartment || null,
    postal_code: data.postal_code || null,
    country: data.country || 'Romania',
    driving_license_number: data.driving_license_number || null,
    birth_date: data.birth_date || null,
    gdpr_consent: data.gdpr_consent,
    gdpr_consent_date: data.gdpr_consent
      ? (existingCustomer?.gdpr_consent_date ?? new Date().toISOString())
      : null,
    marketing_consent: data.marketing_consent,
    marketing_consent_date: data.marketing_consent
      ? (existingCustomer?.marketing_consent_date ?? new Date().toISOString())
      : null,
    marketing_consent_channels:
      data.marketing_consent && data.marketing_consent_channels.length > 0
        ? data.marketing_consent_channels
        : null,
    lead_status: data.lead_status || 'nou',
    lead_source: data.lead_source || null,
    secondary_phone: data.secondary_phone?.trim() || null,
    model_interes: data.model_interes?.trim() || null,
    buget: data.buget ?? null,
    tip_finantare: data.tip_finantare || null,
    trade_in: data.trade_in || false,
    trade_in_descriere: data.trade_in ? data.trade_in_descriere?.trim() || null : null,
    competitor: data.competitor?.trim() || null,
    data_estimata_cumparare: data.data_estimata_cumparare || null,
  };
}

/**
 * Project Persoană Fizică-specific fields onto the payload and explicitly
 * null out every PJ-only field so a type switch on edit doesn't leak stale
 * representative data.
 */
function applyIndividualFields(
  payload: CustomerInsertPayload,
  data: CustomerFormData
): CustomerInsertPayload {
  return {
    ...payload,
    first_name: data.first_name || null,
    last_name: data.last_name || null,
    cnp: data.cnp || null,
    cui: null,
    representative_cnp: null,
    representative_id_series: null,
    representative_id_number: null,
    representative_id_issued_by: null,
    representative_id_issue_date: null,
    representative_id_expiry_date: null,
    id_series: data.id_series || null,
    id_number: data.id_number || null,
    id_issued_by: data.id_issued_by || null,
    id_issue_date: data.id_issue_date || null,
    id_expiry_date: data.id_expiry_date || null,
    company_name: null,
    legal_form: null,
    vat_payer: false,
    bank: data.bank || null,
    iban: data.iban || null,
    reg_commerce: null,
    representative_first_name: null,
    representative_last_name: null,
    representative_position: null,
    representative_birth_date: null,
    representative_driving_license: null,
    contact_phone: null,
    contact_email: null,
    contact_same_as_representative: false,
  };
}

/**
 * Project Persoană Juridică-specific fields onto the payload. Mirrors
 * applyIndividualFields — populates PJ fields, nulls PF-only fields.
 */
function applyBusinessFields(
  payload: CustomerInsertPayload,
  data: CustomerFormData
): CustomerInsertPayload {
  return {
    ...payload,
    company_name: data.company_name || null,
    legal_form: data.legal_form || null,
    cui: data.cui || null,
    cnp: null,
    representative_cnp: data.representative_cnp || null,
    representative_id_series: data.representative_id_series?.toUpperCase() || null,
    representative_id_number: data.representative_id_number || null,
    representative_id_issued_by: data.representative_id_issued_by || null,
    representative_id_issue_date: data.representative_id_issue_date || null,
    representative_id_expiry_date: data.representative_id_expiry_date || null,
    vat_payer: data.vat_payer || false,
    bank: data.bank || null,
    iban: data.iban || null,
    reg_commerce: data.reg_commerce || null,
    representative_first_name: data.representative_first_name || null,
    representative_last_name: data.representative_last_name || null,
    representative_position: data.representative_position || null,
    first_name: data.first_name || null,
    last_name: data.last_name || null,
    id_series: null,
    id_number: null,
    id_issued_by: null,
    id_issue_date: null,
    id_expiry_date: null,
    representative_birth_date: data.representative_birth_date || null,
    representative_driving_license: data.representative_driving_license || null,
    contact_phone: data.contact_phone || null,
    contact_email: data.contact_email || null,
    contact_same_as_representative: data.contact_same_as_representative || false,
  };
}

/**
 * Translate validated form data into the payload that the customers table
 * expects. Pure function — no React, no Supabase, no globals. The submit
 * hook calls this just before sending to the RPC. Unit-testable in isolation.
 */
export function formValuesToInsert(
  data: CustomerFormData,
  existingCustomer: Customer | null
): CustomerInsertPayload {
  const base = baseInsert(data, existingCustomer);
  return data.customer_type === 'individual'
    ? applyIndividualFields(base, data)
    : applyBusinessFields(base, data);
}
