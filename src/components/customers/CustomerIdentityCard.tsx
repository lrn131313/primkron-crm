// Date Client card — contact + identification fields
import { Info } from 'lucide-react';
import { type FieldDef, FieldGrid } from '@/components/customers/FieldGrid';
import type { Customer } from '@/hooks/useCustomers';
import { safeFormatDate } from '@/lib/utils';

function getContactFields(customer: Customer): FieldDef[] {
  return [
    { label: 'Oraș', value: customer.city, copyable: true },
    { label: 'Județ', value: customer.county, copyable: true },
    {
      label: 'Stradă',
      value: customer.street
        ? `${customer.street}${customer.street_number ? ` nr. ${customer.street_number}` : ''}`
        : null,
      copyable: true,
    },
    {
      label: 'Bloc',
      value:
        customer.building != null
          ? `${customer.building}${customer.staircase ? `, Sc. ${customer.staircase}` : ''}${customer.floor ? `, Et. ${customer.floor}` : ''}${customer.apartment ? `, Ap. ${customer.apartment}` : ''}`
          : null,
    },
    { label: 'Cod Poștal', value: customer.postal_code },
    { label: 'Țară', value: customer.country },
    { label: 'Telefon', value: customer.phone, copyable: true, linkType: 'phone' },
    {
      label: 'Tel. Secundar',
      value: customer.secondary_phone,
      copyable: true,
      linkType: 'phone',
    },
    { label: 'Email', value: customer.email, copyable: true, linkType: 'email' },
    { label: 'Sursa Lead', value: customer.lead_source },
  ];
}

function getStatusGdprFields(customer: Customer): FieldDef[] {
  return [
    {
      label: 'GDPR',
      value: customer.gdpr_consent ? '✓ Da' : '✗ Nu',
      valueClassName: customer.gdpr_consent
        ? 'text-green-700 dark:text-green-400'
        : 'text-red-600 dark:text-red-400',
    },
    {
      label: 'Marketing',
      value: customer.marketing_consent ? '✓ Da' : 'Nu',
      valueClassName: customer.marketing_consent
        ? 'text-blue-700 dark:text-blue-400'
        : 'text-muted-foreground',
    },
    { label: 'Sursă', value: customer.lead_source },
    {
      label: 'Ul. contact',
      value: safeFormatDate(customer.last_contact_date, 'dd MMM yyyy'),
    },
    {
      label: 'Adăugat',
      value: safeFormatDate(customer.created_at, 'dd MMM yyyy'),
      valueClassName: 'text-muted-foreground',
    },
  ];
}

interface CustomerIdentityCardProps {
  customer: Customer;
  missingFields: string[];
}

export function CustomerIdentityCard({ customer, missingFields }: CustomerIdentityCardProps) {
  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="flex items-center justify-between mb-4 h-8">
        <h3 className="text-sm font-semibold flex flex-wrap items-center gap-2">
          <Info className="h-4 w-4 text-primary" />
          Date Client
          {missingFields.length > 0 && (
            <span className="font-normal text-amber-600 dark:text-amber-400 basis-full sm:basis-auto">
              — date lipsă: {missingFields.join(', ')}
            </span>
          )}
        </h3>
      </div>

      <div>
        <div>
          {customer.customer_type === 'individual' ? (
            <>
              {/* PF: Contact */}
              <FieldGrid
                title="Contact"
                collapsible
                bare
                defaultExpanded
                storageKey={`crm:section_pf_contact:${customer.id}`}
                fields={getContactFields(customer)}
              />

              {/* PF: Identificare */}
              <FieldGrid
                title="Identificare"
                collapsible
                bare
                defaultExpanded
                storageKey={`crm:section_pf_ident:${customer.id}`}
                fields={[
                  { label: 'CNP', value: customer.cnp, copyable: true },
                  {
                    label: 'CI',
                    value:
                      customer.id_series && customer.id_number
                        ? `${customer.id_series} ${customer.id_number}`
                        : null,
                  },
                  { label: 'Emis de', value: customer.id_issued_by },
                  {
                    label: 'Data emiterii',
                    value: safeFormatDate(customer.id_issue_date, 'dd MMM yyyy'),
                  },
                  {
                    label: 'Data expirării',
                    value: safeFormatDate(customer.id_expiry_date, 'dd MMM yyyy'),
                  },
                  { label: 'Nr. Permis', value: customer.driving_license_number },
                  {
                    label: 'Data Naștere',
                    value: safeFormatDate(customer.birth_date, 'dd MMM yyyy'),
                  },
                ]}
              />

              {/* PF: Date Bancare */}
              <FieldGrid
                title="Date Bancare"
                collapsible
                bare
                defaultExpanded
                storageKey={`crm:section_pf_bank:${customer.id}`}
                fields={[
                  { label: 'Bancă', value: customer.bank },
                  { label: 'IBAN', value: customer.iban, copyable: true },
                ]}
              />

              {/* PF: Status & GDPR */}
              <FieldGrid
                title="Status & GDPR"
                collapsible
                bare
                defaultExpanded
                storageKey={`crm:section_pf_status:${customer.id}`}
                fields={getStatusGdprFields(customer)}
              />
            </>
          ) : (
            <>
              {/* PJ: Contact */}
              <FieldGrid
                title="Contact"
                collapsible
                bare
                defaultExpanded
                storageKey={`crm:section_pj_contact:${customer.id}`}
                fields={getContactFields(customer)}
              />

              {/* PJ: Date Firmă */}
              <FieldGrid
                title="Date Firmă"
                collapsible
                bare
                defaultExpanded
                storageKey={`crm:section_pj_firma:${customer.id}`}
                fields={[
                  { label: 'CUI', value: customer.cui, copyable: true },
                  { label: 'Formă Juridică', value: customer.legal_form },
                  {
                    label: 'Plătitor TVA',
                    value: customer.vat_payer != null ? (customer.vat_payer ? 'Da' : 'Nu') : null,
                  },
                  {
                    label: 'Reg. Comerț',
                    value: customer.reg_commerce,
                    copyable: true,
                  },
                ]}
              />

              {/* PJ: Reprezentant Legal (collapsible) */}
              <FieldGrid
                title="Reprezentant Legal"
                collapsible
                bare
                storageKey={`crm:rep_expanded:${customer.id}`}
                fields={[
                  {
                    label: 'Nume',
                    value: customer.representative_first_name
                      ? `${customer.representative_first_name} ${customer.representative_last_name || ''}`.trim()
                      : null,
                  },
                  { label: 'Funcție', value: customer.representative_position },
                  {
                    label: 'CNP',
                    value: customer.representative_cnp,
                    copyable: true,
                  },
                  {
                    label: 'Data Naștere',
                    value: safeFormatDate(customer.representative_birth_date, 'dd MMM yyyy'),
                  },
                  {
                    label: 'CI',
                    value:
                      customer.representative_id_series && customer.representative_id_number
                        ? `${customer.representative_id_series} ${customer.representative_id_number}`
                        : null,
                  },
                  {
                    label: 'Emis de',
                    value: customer.representative_id_issued_by,
                  },
                  {
                    label: 'Data emiterii',
                    value: safeFormatDate(customer.representative_id_issue_date, 'dd MMM yyyy'),
                  },
                  {
                    label: 'Data expirării',
                    value: safeFormatDate(customer.representative_id_expiry_date, 'dd MMM yyyy'),
                  },
                  {
                    label: 'Nr. Permis',
                    value: customer.representative_driving_license,
                  },
                ]}
              />

              {/* PJ: Persoana de Contact */}
              <FieldGrid
                title="Persoană de Contact"
                collapsible
                bare
                defaultExpanded
                storageKey={`crm:section_pj_contact_person:${customer.id}`}
                fields={[
                  {
                    label: 'Nume',
                    value: customer.first_name
                      ? `${customer.first_name} ${customer.last_name || ''}`.trim()
                      : null,
                  },
                  {
                    label: 'Telefon',
                    value: customer.contact_phone,
                    copyable: true,
                    linkType: 'phone',
                  },
                  {
                    label: 'Email',
                    value: customer.contact_email,
                    copyable: true,
                    linkType: 'email',
                  },
                ]}
              />

              {/* PJ: Date Bancare */}
              <FieldGrid
                title="Date Bancare"
                collapsible
                bare
                defaultExpanded
                storageKey={`crm:section_pj_bank:${customer.id}`}
                fields={[
                  { label: 'Bancă', value: customer.bank },
                  { label: 'IBAN', value: customer.iban, copyable: true },
                ]}
              />

              {/* PJ: Status & GDPR */}
              <FieldGrid
                title="Status & GDPR"
                collapsible
                bare
                defaultExpanded
                storageKey={`crm:section_pj_status:${customer.id}`}
                fields={getStatusGdprFields(customer)}
              />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
