import { DEFAULT_EXCHANGE_RATE } from '@/lib/currency';
import type { Currency } from '@/pages/reports/ReportsIndex';

// ---------- CSV EXPORT ----------

interface CsvColumn<T> {
  header: string;
  accessor: (row: T) => string | number;
}

export function exportToCSV<T>(rows: T[], columns: CsvColumn<T>[], filename: string) {
  const BOM = '\uFEFF';
  const sep = ';';
  const header = columns.map((c) => `"${c.header}"`).join(sep);
  const body = rows.map((row) =>
    columns
      .map((c) => {
        const val = c.accessor(row);
        if (typeof val === 'number') return String(val);
        return `"${String(val).replace(/"/g, '""')}"`;
      })
      .join(sep)
  );
  const csv = BOM + [header, ...body].join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  downloadBlob(blob, `${filename}.csv`);
}

// ---------- CURRENCY HELPER ----------

/** Convert a RON value for export. RON stays as-is; EUR divides by rate. */
export function currencyVal(
  v: number | null | undefined,
  currency: Currency,
  exchangeRate?: number
): number {
  const val = v ?? 0;
  if (currency === 'EUR') return val / (exchangeRate || DEFAULT_EXCHANGE_RATE);
  return val;
}

export function fmtNum(v: number): string {
  return v.toLocaleString('ro-RO', { maximumFractionDigits: 0 });
}

// ---------- INTERNALS ----------

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
