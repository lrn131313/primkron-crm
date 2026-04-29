import {
  CONTRACT_STATUSES,
  type Contract,
  type ContractStatus,
  getContractTypeInfo,
} from '@/hooks/useContracts';

type CsvCell = string | null | undefined | boolean | number;

/**
 * Escape a single CSV cell — neutralises formula injection, quote-wraps when needed.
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
  'Nr. Document',
  'Tip',
  'Status',
  'Client',
  'Mașină',
  'Valoare',
  'Avans',
  'Metodă Plată',
  'Data Creare',
  'Data Semnare',
  'Agent',
] as const;

function statusLabel(s: ContractStatus): string {
  return CONTRACT_STATUSES.find((st) => st.value === s)?.label || s || '';
}

function customerName(c: Contract): string {
  if (!c.customer) return '';
  return c.customer.customer_type === 'business'
    ? c.customer.company_name || ''
    : `${c.customer.first_name || ''} ${c.customer.last_name || ''}`.trim();
}

function carLabel(c: Contract): string {
  if (!c.car) return '';
  return `${c.car.make} ${c.car.model} (${c.car.year})`;
}

function contractToRow(c: Contract): CsvCell[] {
  return [
    c.contract_number,
    getContractTypeInfo(c.document_type).label,
    statusLabel(c.status),
    customerName(c),
    carLabel(c),
    c.sale_price || 0,
    c.down_payment || 0,
    c.payment_method,
    c.created_at,
    c.signed_date,
    c.creator?.full_name,
  ];
}

/** Build full CSV text (UTF-8 BOM) for a set of contract rows. */
export function buildContractsCsv(contracts: Contract[]): string {
  const header = HEADERS.map(escCsv).join(',');
  const rows = contracts.map((c) => contractToRow(c).map(escCsv).join(','));
  const bom = '﻿';
  return `${bom + header}\n${rows.join('\n')}`;
}

/**
 * Trigger browser download. Returns row count written; 0 for empty input.
 */
export function downloadContractsCsv(contracts: Contract[]): number {
  if (contracts.length === 0) return 0;
  const csv = buildContractsCsv(contracts);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `documente_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  return contracts.length;
}
