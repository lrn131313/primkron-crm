import type { Customer } from '@/hooks/useCustomers';
import { CUSTOMER_STATUSES } from '@/hooks/useCustomers';

// Pure CSV exporter for customer rows. Kept outside the CustomersIndex page
// so it can be unit-tested (escCsv injection protection, column ordering,
// status-label lookup) and reused by any module that needs to dump customers.

type CsvCell = string | null | undefined | boolean | number;

/**
 * Escape a single CSV cell:
 * - Neutralises formula-injection (=, +, -, @, TAB, CR) by prepending `'`
 * - Quote-wraps any value containing `,`, `"`, or `\n` and doubles internal `"`
 * - `null`/`undefined` → empty string
 */
function escCsv(v: CsvCell): string {
  if (v === null || v === undefined) return '';
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) {
    s = `'${s}`;
  }
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

const HEADERS = [
  'Tip',
  'Nume',
  'Prenume',
  'Firma',
  'CNP/CUI',
  'Reg. Comerț',
  'Email',
  'Telefon',
  'Județ',
  'Oraș',
  'Stradă',
  'Nr.',
  'Bloc',
  'Scară',
  'Etaj',
  'Apt.',
  'Cod Poștal',
  'Țară',
  'Serie CI',
  'Nr. CI',
  'Nr. Permis',
  'Data Nașterii',
  'Reprezentant',
  'Funcție Reprezentant',
  'Bancă',
  'IBAN',
  'Plătitor TVA',
  'Status',
  'Sursă Lead',
  'Categorie',
  'GDPR',
  'Data GDPR',
  'Adăugat la',
  'Actualizat la',
  'Ultimul Contact',
] as const;

function statusLabel(s: string | null): string {
  return CUSTOMER_STATUSES.find((st) => st.value === s)?.label || s || '';
}

function customerToRow(c: Customer): CsvCell[] {
  return [
    c.customer_type === 'business' ? 'Juridic' : 'Fizic',
    c.last_name,
    c.first_name,
    c.company_name,
    c.cnp || c.cui,
    c.reg_commerce,
    c.email,
    c.phone,
    c.county,
    c.city,
    c.street,
    c.street_number,
    c.building,
    c.staircase,
    c.floor,
    c.apartment,
    c.postal_code,
    c.country,
    c.id_series,
    c.id_number,
    c.driving_license_number,
    c.birth_date,
    `${c.representative_first_name || ''} ${c.representative_last_name || ''}`.trim() || null,
    c.representative_position,
    c.bank,
    c.iban,
    c.vat_payer ? 'Da' : 'Nu',
    statusLabel(c.lead_status),
    c.lead_source,
    c.customer_category,
    c.gdpr_consent ? 'Da' : 'Nu',
    c.gdpr_consent_date,
    c.created_at,
    c.updated_at,
    c.last_contact_date,
  ];
}

/** Build the full CSV text (UTF-8 BOM included) for a set of customer rows. */
export function buildCustomersCsv(customers: Customer[]): string {
  const header = HEADERS.map(escCsv).join(',');
  const rows = customers.map((c) => customerToRow(c).map(escCsv).join(','));
  const bom = '\uFEFF';
  return `${bom + header}\n${rows.join('\n')}`;
}

/**
 * Trigger a browser download for a CSV built from the supplied customers.
 * Returns the number of rows written. No-ops and returns 0 for an empty array.
 */
export function downloadCustomersCsv(customers: Customer[]): number {
  if (customers.length === 0) return 0;
  const csv = buildCustomersCsv(customers);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `clienti_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  return customers.length;
}
