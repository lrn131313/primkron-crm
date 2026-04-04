# Bundle Optimization Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reduce initial bundle from 1.15MB to ~400-500KB by isolating heavy libraries (pdfmake, recharts, fullcalendar) into lazy-loaded chunks.

**Architecture:** Split `reportExport.ts` into CSV-only and PDF-only files so CSV consumers don't pull in pdfmake. Transform `pdfConfig.ts` into a lazy loader. Add `manualChunks` to Vite config to isolate heavy vendor libraries into dedicated cacheable chunks.

**Tech Stack:** Vite 6, Rollup, React 18, pdfmake, recharts, @fullcalendar

---

## File Structure

| File | Action | Responsibility |
|------|--------|---------------|
| `src/lib/csvExport.ts` | **Create** | CSV export + currency helpers (zero heavy deps) |
| `src/lib/pdfExport.ts` | **Create** | PDF export with dynamic pdfmake import |
| `src/lib/reportExport.ts` | **Delete** | Replaced by csvExport + pdfExport |
| `src/lib/pdf/pdfConfig.ts` | **Modify** | Lazy loader: `getPdfMake()` async function |
| `src/lib/pdf/index.ts` | **Modify** | Use `getPdfMake()` instead of eager import |
| `vite.config.ts` | **Modify** | Add `manualChunks` for recharts, pdfmake, fullcalendar |
| 10+ consumer files | **Modify** | Update import paths from reportExport → csvExport/pdfExport |

---

### Task 1: Create `csvExport.ts` — CSV-only module

**Files:**
- Create: `src/lib/csvExport.ts`

- [ ] **Step 1: Create the CSV export file**

Extract CSV, currency helpers, and download utility from `reportExport.ts` into a new file with zero PDF dependencies:

```typescript
// src/lib/csvExport.ts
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
```

Note: `downloadBlob` is exported because `pdfExport.ts` will need it too.

- [ ] **Step 2: Run tsc**

Run: `npx tsc --noEmit`
Expected: zero errors (new file, no consumers yet)

---

### Task 2: Create `pdfExport.ts` — PDF export with dynamic import

**Files:**
- Create: `src/lib/pdfExport.ts`

- [ ] **Step 1: Create the PDF export file**

Move PDF export from `reportExport.ts` into a new file that uses dynamic import for pdfmake:

```typescript
// src/lib/pdfExport.ts
import type { TDocumentDefinitions } from 'pdfmake/interfaces';
import type { Currency } from '@/pages/reports/ReportsIndex';
import { downloadBlob } from '@/lib/csvExport';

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

export async function exportToPDF(config: PdfReportConfig) {
  const { getPdfMake, PDF_STYLES, PAGE_MARGINS } = await import('@/lib/pdf/pdfConfig');
  const pdfMake = await getPdfMake();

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

  const doc = pdfMake.createPdf(docDefinition);
  const blob: Blob = await (doc as unknown as { getBlob(): Promise<Blob> }).getBlob();
  downloadBlob(blob, `${config.title.replace(/\s+/g, '_')}.pdf`);
}
```

Key difference from original: `exportToPDF` is now `async` and loads pdfmake dynamically via `getPdfMake()` (created in Task 3).

- [ ] **Step 2: Run tsc**

Run: `npx tsc --noEmit`
Expected: errors about `getPdfMake` not existing yet (will be created in Task 3)

---

### Task 3: Transform `pdfConfig.ts` into lazy loader

**Files:**
- Modify: `src/lib/pdf/pdfConfig.ts`

- [ ] **Step 1: Rewrite pdfConfig.ts to lazy-load pdfmake**

Replace the entire file with:

```typescript
// src/lib/pdf/pdfConfig.ts
// TODO: Audit #32 — For production legal documents, consider moving PDF generation
// to a server-side Edge Function with Puppeteer for byte-identical output.
import type pdfMakeType from 'pdfmake/build/pdfmake';

let cachedPdfMake: typeof pdfMakeType | null = null;

/**
 * Lazy-loads pdfmake + fonts on first call, caches for subsequent calls.
 * This keeps ~1.88MB out of the initial bundle.
 */
export async function getPdfMake(): Promise<typeof pdfMakeType> {
  if (cachedPdfMake) return cachedPdfMake;

  const [{ default: pdfMake }, pdfFonts] = await Promise.all([
    import('pdfmake/build/pdfmake'),
    import('pdfmake/build/vfs_fonts'),
  ]);

  (pdfMake as unknown as { vfs: typeof pdfFonts }).vfs = pdfFonts;

  pdfMake.fonts = {
    Roboto: {
      normal: 'Roboto-Regular.ttf',
      bold: 'Roboto-Medium.ttf',
      italics: 'Roboto-Italic.ttf',
      bolditalics: 'Roboto-MediumItalic.ttf',
    },
  };

  cachedPdfMake = pdfMake;
  return pdfMake;
}

export const PDF_STYLES: Record<string, object> = {
  contractTitle: {
    fontSize: 14,
    bold: true,
    alignment: 'center' as const,
    margin: [0, 0, 0, 6],
  },
  contractSubtitle: {
    fontSize: 11,
    alignment: 'center' as const,
    margin: [0, 0, 0, 16],
  },
  chapterTitle: {
    fontSize: 11,
    bold: true,
    margin: [0, 12, 0, 4],
  },
  body: {
    fontSize: 10,
    lineHeight: 1.3,
  },
  bodyBold: {
    fontSize: 10,
    bold: true,
    lineHeight: 1.3,
  },
  small: {
    fontSize: 8,
    color: '#666666',
  },
  tableHeader: {
    fontSize: 10,
    bold: true,
    fillColor: '#f3f4f6',
  },
  ofertaTitle: {
    fontSize: 16,
    bold: true,
    alignment: 'center' as const,
    margin: [0, 0, 0, 4],
  },
  ofertaSubtitle: {
    fontSize: 12,
    alignment: 'center' as const,
    color: '#555555',
    margin: [0, 0, 0, 16],
  },
  priceLabel: {
    fontSize: 11,
    margin: [0, 2, 0, 2],
  },
  priceFinal: {
    fontSize: 13,
    bold: true,
    margin: [0, 4, 0, 4],
  },
};

export const PAGE_MARGINS: [number, number, number, number] = [40, 60, 40, 50];
```

Key changes:
- Removed `import pdfMake from 'pdfmake/build/pdfmake'` (was eager, 1.88MB)
- Removed `import pdfFonts from 'pdfmake/build/vfs_fonts'` (was eager)
- Removed `export { pdfMake }` (no more eager export)
- Added `getPdfMake()` async function with caching
- Styles and margins remain static exports (they're just plain objects, zero cost)

- [ ] **Step 2: Run tsc**

Run: `npx tsc --noEmit`
Expected: errors in `src/lib/pdf/index.ts` and other files that import `pdfMake` from pdfConfig

---

### Task 4: Update `src/lib/pdf/index.ts` to use `getPdfMake()`

**Files:**
- Modify: `src/lib/pdf/index.ts`

- [ ] **Step 1: Update index.ts**

Change line 1 from:
```typescript
import { pdfMake } from './pdfConfig';
```
to:
```typescript
import { getPdfMake } from './pdfConfig';
```

Then update both functions that use `pdfMake.createPdf(...)`:

In `generatePdf()` (around line 72-73), change:
```typescript
  const doc = pdfMake.createPdf(docDefinition);
```
to:
```typescript
  const pdfMake = await getPdfMake();
  const doc = pdfMake.createPdf(docDefinition);
```

In `generateSalePdf()` (around line 99-100), same change:
```typescript
  const doc = pdfMake.createPdf(docDefinition);
```
to:
```typescript
  const pdfMake = await getPdfMake();
  const doc = pdfMake.createPdf(docDefinition);
```

- [ ] **Step 2: Run tsc**

Run: `npx tsc --noEmit`
Expected: errors in `carSharePdf.ts` and template files that still import `pdfMake`

---

### Task 5: Update `carSharePdf.ts` to use `getPdfMake()`

**Files:**
- Modify: `src/lib/pdf/carSharePdf.ts`

- [ ] **Step 1: Read and update carSharePdf.ts**

Change line 2 from:
```typescript
import { PAGE_MARGINS, PDF_STYLES, pdfMake } from './pdfConfig';
```
to:
```typescript
import { PAGE_MARGINS, PDF_STYLES, getPdfMake } from './pdfConfig';
```

Then find where `pdfMake.createPdf(...)` is called and add `const pdfMake = await getPdfMake();` before it. The function that calls it must be `async` (it likely already is since it returns a Promise/Blob).

- [ ] **Step 2: Run tsc**

Run: `npx tsc --noEmit`
Expected: errors in template files

---

### Task 6: Update PDF template files to remove eager `pdfMake` imports

**Files:**
- Modify: `src/lib/pdf/templates/procesVerbalTemplate.ts`
- Modify: `src/lib/pdf/templates/cvcTemplate.ts`
- Modify: `src/lib/pdf/templates/ofertaTemplate.ts`
- Modify: `src/lib/pdf/templates/pvrTemplate.ts`

- [ ] **Step 1: Check template imports**

Read each template file's first 5 lines. Templates import `PAGE_MARGINS` and `PDF_STYLES` from `../pdfConfig` — these are still static exports, so no change needed if they don't import `pdfMake`.

Verify: `grep "pdfMake" src/lib/pdf/templates/*.ts`

If any template imports `pdfMake`, change the import to `getPdfMake` and update usage.

- [ ] **Step 2: Run tsc**

Run: `npx tsc --noEmit`
Expected: errors only in consumer files (reportExport.ts still exists with old imports)

---

### Task 7: Update all consumer imports — CSV-only pages

**Files:**
- Modify: `src/pages/contracts/DocumentsListPage.tsx:31`
- Modify: `src/pages/pipeline/PipelineIndex.tsx:30`
- Modify: `src/pages/contracts/ContractsIndex.tsx:31`
- Modify: `src/pages/tasks/TasksIndex.tsx:43`
- Modify: `src/components/reports/IntrastatReport.tsx:25`

These files import ONLY `exportToCSV` (and possibly `currencyVal`/`fmtNum`) from `reportExport`. Update them:

- [ ] **Step 1: Update imports in all 5 files**

In each file, change:
```typescript
import { exportToCSV } from '@/lib/reportExport';
```
to:
```typescript
import { exportToCSV } from '@/lib/csvExport';
```

For files that also import `currencyVal` or `fmtNum`, update those too:
```typescript
import { currencyVal, exportToCSV } from '@/lib/csvExport';
```

- [ ] **Step 2: Run tsc**

Run: `npx tsc --noEmit`
Expected: errors only in report components that use `exportToPDF`

---

### Task 8: Update report components — PDF consumers

**Files:**
- Modify: `src/components/reports/PipelineForecastReport.tsx:19`
- Modify: `src/components/reports/LeadReports.tsx:18`
- Modify: `src/components/reports/InventoryReports.tsx:31`
- Modify: `src/components/reports/AgentReports.tsx:23`
- Modify: `src/components/reports/EntrepreneurDashboard.tsx:13`
- Modify: `src/components/reports/SalesAgentReports.tsx:19`
- Modify: `src/components/reports/FinancialReports.tsx:19`
- Modify: `src/components/reports/ServiceReports.tsx:18`

These components use a mix of CSV and PDF functions. Split the imports:

- [ ] **Step 1: Update each report component**

For components that use BOTH CSV and PDF (e.g., LeadReports, InventoryReports, SalesAgentReports, FinancialReports, ServiceReports):

Change:
```typescript
import { currencyVal, exportToCSV, exportToPDF, fmtNum } from '@/lib/reportExport';
```
to:
```typescript
import { currencyVal, exportToCSV, fmtNum } from '@/lib/csvExport';
import { exportToPDF } from '@/lib/pdfExport';
```

For components that use ONLY PDF (e.g., PipelineForecastReport, EntrepreneurDashboard):

Change:
```typescript
import { exportToPDF } from '@/lib/reportExport';
```
to:
```typescript
import { exportToPDF } from '@/lib/pdfExport';
```

Also change any CSV-only imports:
```typescript
import { currencyVal, fmtNum } from '@/lib/reportExport';
```
to:
```typescript
import { currencyVal, fmtNum } from '@/lib/csvExport';
```

**IMPORTANT:** `exportToPDF` is now async. Find where it's called in each component. If the call site is already in an async handler (e.g., `onClick={async () => { ... }}`), just add `await`. If not, wrap in async.

- [ ] **Step 2: Run tsc**

Run: `npx tsc --noEmit`
Expected: zero errors (all consumers migrated)

---

### Task 9: Delete `reportExport.ts`

**Files:**
- Delete: `src/lib/reportExport.ts`

- [ ] **Step 1: Verify no remaining imports**

Run: `grep -r "reportExport" src/ --include="*.ts" --include="*.tsx"`
Expected: zero results

- [ ] **Step 2: Delete the file**

```bash
rm src/lib/reportExport.ts
```

- [ ] **Step 3: Run tsc**

Run: `npx tsc --noEmit`
Expected: zero errors

---

### Task 10: Add `manualChunks` to Vite config

**Files:**
- Modify: `vite.config.ts:7-10`

- [ ] **Step 1: Add manualChunks to build config**

Change:
```typescript
  build: {
    sourcemap: true,
  },
```
to:
```typescript
  build: {
    sourcemap: true,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('pdfmake') || id.includes('vfs_fonts')) return 'pdfmake';
          if (id.includes('recharts')) return 'recharts';
          if (id.includes('@fullcalendar')) return 'fullcalendar';
        },
      },
    },
  },
```

- [ ] **Step 2: Run build and compare**

Run: `npx vite build 2>&1 | grep -E "index-|pdfmake|recharts|fullcalendar|chart-" | tail -20`

Expected: 
- `index-*.js` should be significantly smaller (~400-500KB instead of 1.15MB)
- `pdfmake-*.js` chunk should exist (~1.88MB, loaded only on demand)
- `recharts-*.js` chunk should exist (~200KB, loaded only on reports)
- `fullcalendar-*.js` chunk should exist (~280KB, loaded only on calendar)

- [ ] **Step 3: Run tsc**

Run: `npx tsc --noEmit`
Expected: zero errors

---

### Task 11: Final verification build

**Files:** None (verification only)

- [ ] **Step 1: Full build**

Run: `npx vite build 2>&1 | tail -30`

Verify:
- No warnings about chunks > 500KB (except pdfmake which is expected)
- index chunk is under 600KB
- pdfmake, recharts, fullcalendar are separate named chunks

- [ ] **Step 2: Run tsc**

Run: `npx tsc --noEmit`
Expected: zero errors

---

## Excluded

- **Supabase client** — eagerly loaded but necessary for auth, deferring creates waterfall
- **Sentry** — must initialize at boot for error tracking
- **Radix UI** — tree-shaking works, no barrel exports
- **date-fns** — well-distributed, only ~40KB

## Execution Order

Tasks 1-3 are foundational (create new files, transform pdfConfig). Tasks 4-6 update the PDF internal chain. Tasks 7-8 update all consumers. Task 9 deletes the old file. Task 10-11 add Vite config and verify.

Execute strictly one at a time: edit → tsc → next.
