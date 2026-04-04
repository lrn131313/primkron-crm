import type { TDocumentDefinitions } from 'pdfmake/interfaces';
import { PAGE_MARGINS, PDF_STYLES, pdfMake } from '@/lib/pdf/pdfConfig';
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

// ---------- PDF EXPORT ----------

interface PdfTableSection {
  title: string;
  headers: string[];
  rows: (string | number)[][];
}

interface PdfKpi {
  label: string;
  value: string;
}

export interface PdfReportConfig {
  title: string;
  subtitle?: string;
  kpis?: PdfKpi[];
  tables: PdfTableSection[];
  currency: Currency;
}

export function exportToPDF(config: PdfReportConfig) {
  const content: TDocumentDefinitions['content'] = [];

  // Title
  content.push({
    text: config.title,
    style: 'ofertaTitle',
  });

  if (config.subtitle) {
    content.push({
      text: config.subtitle,
      style: 'ofertaSubtitle',
    });
  }

  // Date
  content.push({
    text: `Generat: ${new Date().toLocaleDateString('ro-RO', { day: '2-digit', month: 'long', year: 'numeric' })}`,
    style: 'small',
    margin: [0, 0, 0, 12] as [number, number, number, number],
  });

  // KPIs as a simple table
  if (config.kpis && config.kpis.length > 0) {
    const kpiRows = config.kpis.map((k) => [
      { text: k.label, style: 'body' },
      { text: k.value, style: 'bodyBold', alignment: 'right' as const },
    ]);
    content.push({
      table: {
        widths: ['*', 'auto'],
        body: kpiRows,
      },
      layout: 'noBorders',
      margin: [0, 0, 0, 16] as [number, number, number, number],
    });
  }

  // Tables
  config.tables.forEach((section) => {
    content.push({
      text: section.title,
      style: 'chapterTitle',
    });

    if (section.rows.length === 0) {
      content.push({
        text: 'Nu există date.',
        style: 'small',
        margin: [0, 4, 0, 12] as [number, number, number, number],
      });
      return;
    }

    const headerRow = section.headers.map((h) => ({ text: h, style: 'tableHeader' }));
    const bodyRows = section.rows.map((row) =>
      row.map((cell) => ({ text: String(cell), style: 'body' }))
    );

    content.push({
      table: {
        headerRows: 1,
        widths: section.headers.map(() => '*'),
        body: [headerRow, ...bodyRows.slice(0, 100)],
      },
      layout: 'lightHorizontalLines',
      margin: [0, 4, 0, 12] as [number, number, number, number],
    });

    if (bodyRows.length > 100) {
      content.push({
        text: `... și alte ${bodyRows.length - 100} rânduri (vezi export CSV pentru toate)`,
        style: 'small',
        margin: [0, 0, 0, 8] as [number, number, number, number],
      });
    }
  });

  const docDefinition: TDocumentDefinitions = {
    content,
    styles: PDF_STYLES,
    pageMargins: PAGE_MARGINS,
    defaultStyle: { font: 'Roboto', fontSize: 10 },
    info: {
      title: config.title,
      author: 'Primkron CRM',
    },
  };

  pdfMake.createPdf(docDefinition).download(`${config.title.replace(/\s+/g, '_')}.pdf`);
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

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
