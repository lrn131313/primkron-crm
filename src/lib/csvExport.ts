import { convertAmount } from '@/lib/money';
import type { Currency } from '@/pages/reports/ReportsIndex';

// ---------- CSV EXPORT ----------

interface CsvColumn<T> {
  header: string;
  /**
   * `null` e permis fiindcă `currencyVal` întoarce `null` când suma nu se poate
   * converti. Celula rămâne goală în fișier — un gol se observă și se întreabă,
   * pe când textul „null" arată a defect de program, iar un zero arată a date.
   */
  accessor: (row: T) => string | number | null | undefined;
}

export function exportToCSV<T>(rows: T[], columns: CsvColumn<T>[], filename: string) {
  const BOM = '\uFEFF';
  const sep = ';';
  const header = columns.map((c) => `"${c.header}"`).join(sep);
  const body = rows.map((row) =>
    columns
      .map((c) => {
        const val = c.accessor(row);
        if (val == null) return '""';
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

/**
 * Aduce o sumă în moneda aleasă pentru export.
 *
 * Avea două defecte tăcute. Presupunea că orice valoare primită e în LEI („RON
 * stays as-is"), deci o coloană în euro exportată cu comutatorul pe euro ieșea
 * împărțită la curs. Și cădea pe `DEFAULT_EXCHANGE_RATE` — 4,97 scris de mână
 * prin 2024 — când cursul real lipsea: fișierul se descărca arătând normal, cu
 * fiecare cifră greșită cu câteva procente, și nimeni n-avea de unde ști.
 *
 * Acum moneda sursă e obligatorie, iar fără curs real întoarce `null`. Coloana
 * din CSV rămâne goală în loc să conțină o cifră inventată — un gol se observă
 * și se întreabă, o cifră plauzibilă se folosește.
 */
export function currencyVal(
  v: number | null | undefined,
  /** Moneda în care e STOCATĂ valoarea. Vezi src/lib/money/currencyRegistry.ts. */
  sourceCurrency: Currency,
  targetCurrency: Currency,
  exchangeRate?: number
): number | null {
  return convertAmount(v ?? 0, sourceCurrency, targetCurrency, exchangeRate);
}

/**
 * `v` acceptă `null` fiindcă `currencyVal` întoarce `null` când suma nu se
 * poate converti (lipsește cursul), iar cele 17 apeluri `fmtNum(currencyVal(…))`
 * i-ar fi pasat direct.
 *
 * Proiectul are `strict: false`, deci `null` intra tăcut într-un parametru
 * `number` și abia la rulare ar fi crăpat cu `null.toLocaleString()` — în plin
 * export, după ce utilizatorul apasă „Descarcă". Tipul spune acum adevărul, iar
 * rezultatul e un „—" vizibil în fișier.
 */
export function fmtNum(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return '—';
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
