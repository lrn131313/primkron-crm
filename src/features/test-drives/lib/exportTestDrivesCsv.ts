import type { TestDriveWithRelations } from '@/features/test-drives/hooks/useTestDrives';

// Pure CSV exporter for test-drive rows. Kept outside the TestDrivesIndex page
// so it can be unit-tested (escCsv injection protection, column ordering,
// status-label lookup) and reused by any module that needs to dump test drives.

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
  'Client',
  'Telefon',
  'Email',
  'Mașină',
  'Agent',
  'Data',
  'Durată (min)',
  'Rută',
  'KM Start',
  'KM Final',
  'KM Parcurși',
  'Interesat',
  'Status',
  'Observații',
] as const;

const STATUS_LABELS: Record<string, string> = {
  scheduled: 'Programat',
  completed: 'Finalizat',
  cancelled: 'Anulat',
  no_show: 'Neprezentat',
};

function statusLabel(s: string | null): string {
  if (!s) return '';
  return STATUS_LABELS[s] ?? s;
}

function customerName(td: TestDriveWithRelations): string {
  if (!td.customer) return '';
  if (td.customer.customer_type === 'business') {
    return td.customer.company_name || '';
  }
  return `${td.customer.first_name || ''} ${td.customer.last_name || ''}`.trim();
}

function testDriveToRow(td: TestDriveWithRelations): CsvCell[] {
  const kmDriven =
    td.test_drive_km_start != null && td.test_drive_km_end != null
      ? (td.test_drive_km_end - td.test_drive_km_start).toString()
      : '';
  return [
    customerName(td),
    td.customer?.phone || '',
    td.customer?.email || '',
    td.car ? `${td.car.make} ${td.car.model} (${td.car.year})` : '',
    td.agent?.full_name || '',
    td.test_drive_date ? new Date(td.test_drive_date).toLocaleString('ro-RO') : '',
    td.test_drive_duration?.toString() || '',
    td.test_drive_route || '',
    td.test_drive_km_start?.toString() || '',
    td.test_drive_km_end?.toString() || '',
    kmDriven,
    td.test_drive_interested ? 'Da' : 'Nu',
    statusLabel(td.status),
    '',
  ];
}

/** Build the full CSV text (UTF-8 BOM included) for a set of test-drive rows. */
export function buildTestDrivesCsv(testDrives: TestDriveWithRelations[]): string {
  const header = HEADERS.map(escCsv).join(',');
  const rows = testDrives.map((td) => testDriveToRow(td).map(escCsv).join(','));
  const bom = '\uFEFF';
  return `${bom + header}\n${rows.join('\n')}`;
}

/**
 * Trigger a browser download for a CSV built from the supplied test drives.
 * Returns the number of rows written. No-ops and returns 0 for an empty array.
 */
export function downloadTestDrivesCsv(testDrives: TestDriveWithRelations[]): number {
  if (testDrives.length === 0) return 0;
  const csv = buildTestDrivesCsv(testDrives);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `test-drives_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  return testDrives.length;
}
