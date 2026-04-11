import type { CustomerFormData } from '@/features/customer-form/schema';
import type { Customer } from '@/hooks/useCustomers';

/**
 * Strip the time portion from an ISO timestamp so it can populate a
 * `<DatePicker>` (which expects `YYYY-MM-DD`). Returns an empty string for
 * null/undefined inputs so the input renders blank instead of "Invalid Date".
 */
const toDateInput = (value: string | null | undefined): string =>
  (value || '').split('T')[0];

/**
 * Project a Customer row from the database onto the shape that the form's
 * RHF state expects. Pure function — no side effects, no React access. Used
 * by the EDIT reset effect, and trivially unit-testable.
 */
export function customerToFormValues(customer: Customer): CustomerFormData {
  return {
    customer_type: customer.customer_type as 'individual' | 'business',
    first_name: customer.first_name || '',
    last_name: customer.last_name || '',
    cnp: (customer.customer_type === 'individual' ? customer.cnp : '') || '',
    cui: (customer.customer_type === 'business' ? customer.cui : '') || '',
    id_series: customer.id_series || '',
    id_number: customer.id_number || '',
    id_issued_by: customer.id_issued_by || '',
    id_issue_date: toDateInput(customer.id_issue_date),
    id_expiry_date: toDateInput(customer.id_expiry_date),
    company_name: customer.company_name || '',
    legal_form: customer.legal_form || '',
    vat_payer: customer.vat_payer || false,
    bank: customer.bank || '',
    iban: customer.iban || '',
    reg_commerce: customer.reg_commerce || '',
    representative_first_name: customer.representative_first_name || '',
    representative_last_name: customer.representative_last_name || '',
    representative_position: customer.representative_position || '',
    representative_cnp: customer.representative_cnp || '',
    representative_id_series: customer.representative_id_series || '',
    representative_id_number: customer.representative_id_number || '',
    representative_id_issued_by: customer.representative_id_issued_by || '',
    representative_id_issue_date: toDateInput(customer.representative_id_issue_date),
    representative_id_expiry_date: toDateInput(customer.representative_id_expiry_date),
    representative_birth_date: toDateInput(customer.representative_birth_date),
    representative_driving_license: customer.representative_driving_license || '',
    contact_phone: customer.contact_phone || '',
    contact_email: customer.contact_email || '',
    contact_same_as_representative: customer.contact_same_as_representative || false,
    email: customer.email,
    phone: customer.phone,
    city: customer.city,
    county: customer.county || '',
    street: customer.street || '',
    street_number: customer.street_number || '',
    building: customer.building || '',
    staircase: customer.staircase || '',
    floor: customer.floor || '',
    apartment: customer.apartment || '',
    postal_code: customer.postal_code || '',
    country: customer.country || 'Romania',
    driving_license_number: customer.driving_license_number || '',
    birth_date: customer.birth_date || '',
    gdpr_consent: customer.gdpr_consent || false,
    marketing_consent: customer.marketing_consent || false,
    marketing_consent_channels: customer.marketing_consent_channels || [],
    lead_status: customer.lead_status || 'nou',
    lead_source: customer.lead_source || '',
    notes: '',
    secondary_phone: customer.secondary_phone || '',
    model_interes: customer.model_interes || '',
    buget: customer.buget ?? undefined,
    tip_finantare: customer.tip_finantare || '',
    trade_in: customer.trade_in || false,
    trade_in_descriere: customer.trade_in_descriere || '',
    competitor: customer.competitor || '',
    data_estimata_cumparare: toDateInput(customer.data_estimata_cumparare),
  };
}
