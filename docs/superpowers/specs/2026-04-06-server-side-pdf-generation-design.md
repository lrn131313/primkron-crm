# Server-Side PDF Generation — Design Spec

**Date**: 2026-04-06
**Status**: Reviewed (6 reviewers + validation pass)
**Author**: Claude + User

## Problem

PDF-urile legale (contracte, PVR, oferte) sunt generate client-side cu pdfmake. Probleme:

1. **Inconsistență cross-device** — output diferit pe Windows/Mac/iOS/Android
2. **Securitate** — CNP, date contractuale procesate în browser
3. **Bundle size** — pdfmake adaugă ~274KB pe client
4. **Layout** — pdfmake DSL e limitativ pentru layout A4 legal precis
5. **Scalabilitate** — fiecare client renderizează independent

## Solution

Mutăm PDF rendering pe server via **Vercel Function** cu **Chromium headless** (HTML/CSS → PDF). Frontend-ul trimite un request, primește URL-ul PDF-ului generat.

## Architecture

### Flow (Sync)

```
Frontend                    Vercel Function                    Supabase
   |                             |                                |
   |-- POST /api/generate-pdf -->|                                |
   |   { entityType, entityId,   |                                |
   |     documentType, token }   |                                |
   |                             |-- validate JWT (user client) -->|
   |                             |<-- user profile + dealership ---|
   |                             |-- fetch data (user JWT/RLS) --->|
   |                             |<-- snapshot data ---------------|
   |                             |-- verify dealership_id match    |
   |                             |                                |
   |                             |-- select HTML template          |
   |                             |-- inject data into template     |
   |                             |-- Chromium render → PDF blob    |
   |                             |-- upload blob (service role) -->|
   |                             |<-- file path ------------------|
   |                             |-- update record (service role)->|
   |                             |                                |
   |<-- { pdfUrl, signedUrl } ---|                                |
   |                             |                                |
   |-- window.open(signedUrl)    |                                |
```

### Why Sync (not Queue/Async)

- Un user generează un document la un moment dat
- 500 dealerships × ~5 docs/zi = ~2500 docs/zi, distribuite pe 10+ ore
- 3-8 secunde per document, well within 300s Vercel timeout
- Zero infra extra (tabele de jobs, polling, realtime channels)
- Async se adaugă later doar dacă apare bulk export

### Tech Stack

| Component | Technology | Why |
|-----------|-----------|-----|
| Serverless runtime | Vercel Function (Node.js) | Zero infra, Fluid Compute, auto-scale |
| Browser engine | `puppeteer-core` + `@sparticuz/chromium` | Proven on Vercel, A4 print CSS support. Pin versions exact. |
| Templates | HTML + Plain CSS + Handlebars | Print CSS nativ, fără build step, predictibil pt A4 |
| Data layer (read) | Supabase JS client (user JWT) | RLS enforced, tenant isolation la nivel DB |
| Data layer (write) | Supabase JS client (service role) | Doar pt upload Storage + update pdf_url |
| Storage | Supabase Storage (`dealership_assets`) | Existent, signed URLs |
| Fonts | Noto Sans (woff2, embedded) | Suport complet diacritice românești (ă, â, î, ș, ț) |

### Vercel Limits (confirmed 2026-04-06)

| Limit | Hobby | Pro |
|-------|-------|-----|
| Memory | 2 GB | 4 GB |
| Duration (Fluid Compute) | 300s | 800s |
| Bundle size | 250 MB | 250 MB |

### Chromium Reliability Notes

- `@sparticuz/chromium` pe Vercel funcționează pt volume mici-medii (2500 docs/zi)
- Pin exact versions (`puppeteer-core@X.Y.Z` + `@sparticuz/chromium@X.Y.Z`)
- Retry 1x dacă Chromium launch fail (cold start transient errors)
- Sentry alerting pe render failures
- Dacă devine instabil la scale, migrăm la Gotenberg (Docker) pe VPS

## Entity Types

Spec-ul acoperă **3 fluxuri de generare PDF** (nu doar contracte):

### 1. Contracte (`entityType: 'contract'`)

| ID | Nume | Complexitate |
|----|------|-------------|
| `cvcs` | Contract Vânzare-Cumpărare Standard | HIGH — multi-page, clauze, semnături |
| `cvc_cadru` | Contract Vânzare-Cumpărare Cadru | HIGH (shared template cu cvcs, secțiuni condiționale) |
| `oferta` | Ofertă Comercială | MEDIUM — single page, specs |
| `pvr` | Proces Verbal de Recepție | MEDIUM — checklist, semnături |

**Data source**: `contracts` table + joins (customer, car, dealership)
**Data type**: `PdfContractData`

### 2. Vânzări (`entityType: 'sale'`)

| ID | Nume | Complexitate |
|----|------|-------------|
| `proces_verbal` | Proces Verbal de Livrare | MEDIUM — sale handover, checklist |

**Data source**: `sales` table + joins (customer, car, dealership)
**Data type**: `PdfSaleData` — full interface in `src/lib/pdf/types.ts` (includes `sale_price`, `discount_amount`, `total_paid`, `remaining_amount`, `payment_method`, `delivery_date`, `created_at` + boolean checklist fields)
**Storage behavior**: NEW — current code only generates blob + opens in browser. Server-side will also upload to Storage. Verify `sales` table has `pdf_url` column (add migration if not).
**Routing note**: Current code uses a separate `generateSalePdf()` function (not the same as `generatePdf()`). Server-side `generate-pdf.ts` must dispatch to different data-fetching AND template-rendering logic based on `entityType`, not just a different template.

### 3. Car Share (`entityType: 'car_share'`)

| ID | Nume | Complexitate |
|----|------|-------------|
| `car_share` | Fișă Mașină Partajată | LOW — single page, specs + photos |

**Data source**: `cars` table + dealership
**Data types**: `ShareCarData` + `ShareDealershipData` (defined in `src/lib/pdf/carSharePdf.ts`, NOT in `types.ts`). These are structurally different from `PdfCarData`/`PdfDealershipData` — `ShareCarData` has `price_eur`, `price_ron`, `seats`, `primary_image_url` which don't exist on `PdfCarData`.
**Storage behavior**: NEW — current code generates blob + triggers download via `<a>` element. Server-side will return blob for direct download (no Storage upload — car shares are sent externally, not archived).
**Fetch note**: Current `ShareCarDialog.tsx` maps from an in-memory `Car` prop. Server-side `fetchCarShareData.ts` must query the `cars` table directly for fields specific to `ShareCarData`.
**Note**: Used by `ShareCarDialog.tsx`. Stays as a valid entityType.

### Future (planned in document_series)

| ID | Nume | Notes |
|----|------|-------|
| `antecontract` | Antecontract | Planned |
| `factura` | Factură | **ANAF e-Factura**: PDF e doar vizualizare, documentul legal e XML UBL 2.1 |
| `chitanta` | Chitanță | Planned |

### Template Structure

Fiecare template = un fișier HTML cu Handlebars placeholders:

```
api/pdf/templates/
  contract/
    cvcs.html              — Contract Vânzare-Cumpărare (+ cvc_cadru via conditionals)
    oferta.html            — Ofertă
    pvr.html               — Proces Verbal Recepție
  sale/
    proces-verbal.html     — Proces Verbal Livrare
  car/
    car-share.html         — Fișă Mașină Partajată
  shared/
    _base.html             — Layout comun (A4, margini, header/footer)
    _styles.css            — Print CSS comun
    _fonts.css             — @font-face Noto Sans woff2 embed
```

**Base layout** (`_base.html`):
- A4 size (210mm × 297mm)
- Margins: 20mm top/bottom, 15mm left/right
- Header: logo dealership + date
- Footer: page numbers + document number
- Print CSS: `@page`, `page-break-inside: avoid`, widow/orphan control
- CSP meta tag: `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:;">`

**Font embedding** (`_fonts.css`):
- Noto Sans Regular + Bold as base64 woff2 in `@font-face`
- Covers full Romanian charset: ă, â, î, ș, ț (and uppercase variants)
- No external font dependencies at render time

**Data injection**: Handlebars double-stash only (`{{customer.full_name}}`, `{{#if car.vat_deductible}}`)

> **SECURITY RULE**: Never use triple-stash `{{{ }}}` in templates. All user data must go through Handlebars auto-escaping. This prevents HTML injection in the Chromium renderer.

## API Contract

### Endpoint

`POST /api/generate-pdf`

### Request

```typescript
{
  entityType: 'contract' | 'sale' | 'car_share';
  entityId: string;        // UUID (contractId, saleId, or carId)
  documentType: string;    // 'cvcs' | 'cvc_cadru' | 'oferta' | 'pvr' | 'proces_verbal' | 'car_share'
  preview?: boolean;       // true = return blob, don't save to storage
}
```

**Validation**: Zod schema validates `entityType`, `entityId` (UUID format), and `documentType` against an exact allowlist. Invalid combinations (e.g., `entityType: 'sale'` + `documentType: 'cvcs'`) return 400.

### Headers

```
Authorization: Bearer <supabase-jwt>
Content-Type: application/json
```

### Response (success — 200)

```typescript
{
  pdfUrl: string;         // Permanent URL in Supabase Storage
  signedUrl: string;      // Signed URL with 4h TTL
  fileName: string;       // e.g. "CVC-000123-20260406T143022.pdf"
}
```

### Response (preview — 200)

```typescript
// Returns raw PDF blob with Content-Type: application/pdf
// Content-Disposition: inline; filename="CVC-000123-preview.pdf"
```

### Response (error — 4xx/5xx)

```typescript
{
  error: string;          // Human-readable Romanian message
  code: string;           // 'UNAUTHORIZED' | 'NOT_FOUND' | 'RENDER_FAILED' | 'VALIDATION_ERROR'
}
```

## Security

1. **JWT validation** — Every request validates Supabase JWT. No anonymous access.
2. **RLS-enforced data fetch** — Initial data fetch uses user's JWT (RLS active). Tenant isolation at DB level.
3. **Dealership verification** — Function also verifies `entity.dealership_id === user.dealership_id` as defense-in-depth.
4. **Service role scoped** — `SUPABASE_SERVICE_ROLE_KEY` used ONLY for Storage upload and record update. Never for data reads.
5. **Data snapshot** — Data is fetched once and frozen. PDF reflects the exact state at generation time.
6. **Signed URLs** — 4h TTL for downloads. Improvement over current permanent public URLs.
7. **Audit trail** — `log_activity()` RPC called after successful generation (existing pattern).
8. **No PII in logs** — Function logs entity ID and type, never CNP/personal data.
9. **Template safety** — Handlebars `{{ }}` auto-escapes HTML. `{{{ }}}` is banned. Chromium launched with `--disable-javascript` (no script execution in templates).
10. **Input validation** — Zod schema on request body. `documentType` validated against exact allowlist.

## Storage

### Path Convention (versioned)

```
{dealershipId}/documents/{entityType}/{documentType}/{documentNumber}-{ISO-timestamp}.pdf
```

Example: `abc123/documents/contract/cvcs/CVC-000456-20260406T143022.pdf`

- Every generation creates a new file (no overwrite)
- Previous versions preserved for audit trail
- `pdf_url` on contract/sale record points to latest version

### Bucket

`dealership_assets` (existing bucket, underscore not hyphen)

## Frontend Changes

### `usePdfGenerator.ts` — Refactor

Before (client-side):
```typescript
const { generatePdf } = await import('@/lib/pdf');
const blob = await generatePdf(documentType, ...);
```

After (server-side):
```typescript
const response = await fetch('/api/generate-pdf', {
  method: 'POST',
  headers: {
    'Authorization': `Bearer ${session.access_token}`,
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({ entityType: 'contract', entityId: contractId, documentType }),
});
const { signedUrl } = await response.json();
window.open(signedUrl, '_blank');
```

### `useSalePdfGenerator.ts` — Refactor

Same endpoint with `entityType: 'sale'`:
```typescript
body: JSON.stringify({ entityType: 'sale', entityId: saleId, documentType: 'proces_verbal' }),
```

### `ShareCarDialog.tsx` — Refactor

Same endpoint with `entityType: 'car_share'`:
```typescript
body: JSON.stringify({ entityType: 'car_share', entityId: carId, documentType: 'car_share' }),
```

### `usePdfPreview.ts` — Refactor

Same endpoint with `preview: true`. Returns blob directly → `URL.createObjectURL()`.

### Bundle impact

- Remove `pdfmake` from client dependencies (~274KB saved)
- Remove `src/lib/pdf/templates/` (move to `api/pdf/templates/`)
- Remove `src/lib/pdf/carSharePdf.ts` (migrated to server)
- Keep `src/lib/pdf/types.ts` (shared interfaces, used by both frontend and API)

## Error Handling

If Chromium fails:
1. Function catches error
2. Retries 1x with fresh Chromium instance
3. If retry fails, returns error: `{ error: 'Generarea PDF a eșuat. Încearcă din nou.', code: 'RENDER_FAILED' }`
4. Sentry alert for engineering team
5. During migration period, client-side pdfmake remains available as natural fallback via feature flag

No dual-engine fallback. Retry + error is simpler and more maintainable than maintaining two template systems.

## Migration Strategy

1. Deploy Vercel Function alongside existing client-side generation
2. Add feature flag `SERVER_PDF=true` in dealership settings
3. Migrate one template at a time (oferta first — simplest)
4. Validate output matches expected layout for each template
5. Migrate `car_share` template
6. Migrate `proces_verbal` (sale flow)
7. Once all templates validated, remove client-side pdfmake code + `src/lib/pdf/templates/`
8. Remove feature flag

## Testing

- **Unit tests**: template rendering (Handlebars + mock data → HTML string)
- **Integration tests**: full flow (request → PDF blob → validate pages/content)
- **Visual regression**: `pdf-to-png` + `pixelmatch` against golden files
- **Diacritics test**: explicit test that ă, â, î, ș, ț render correctly in output PDF
- **Multi-page test**: contract with long clauses, verify page breaks and header/footer
- **Load test**: 50 concurrent requests to verify Vercel scaling
- **Entity type tests**: contract, sale, and car_share flows each tested independently

## File Structure

```
api/
  generate-pdf.ts              — Vercel Function entry point (auth, validation, routing)
  pdf/
    renderer.ts                — Chromium PDF renderer (launch, render, retry)
    templates/
      contract/
        cvcs.html              — CVC + CVC Cadru (conditional sections)
        oferta.html            — Offer template
        pvr.html               — PVR template
      sale/
        proces-verbal.html     — Sale handover template
      car/
        car-share.html         — Car share template
      shared/
        _base.html             — Shared A4 layout
        _styles.css            — Print CSS (plain CSS, no Tailwind)
        _fonts.css             — Noto Sans woff2 embedded
    data/
      fetchContractData.ts     — Contract queries (user JWT, RLS enforced)
      fetchSaleData.ts         — Sale queries (user JWT, RLS enforced)
      fetchCarShareData.ts     — Car share queries (user JWT, RLS enforced)
    utils/
      handlebars-helpers.ts    — Romanian date/currency formatters
      image-loader.ts          — Logo/signature to base64
      validation.ts            — Zod schemas for request validation
```

## Implementation Notes

- **Vercel routing**: The catch-all rewrite in `vercel.json` (`/(.*) → /index.html`) does NOT affect `/api/*` routes because Vercel Functions take priority over rewrites. No rewrite changes needed.
- **`representative_cnp`**: Currently fetched by both `usePdfGenerator.ts` and `useSalePdfGenerator.ts` but absent from `PdfCustomerData` type. Verify during implementation whether any pdfmake template uses it. If so, add to server-side types. Required by Romanian law for company representative identification on commercial contracts.
- **Server-side routing**: `generate-pdf.ts` must dispatch to 3 separate pipelines based on `entityType`: (1) contract → `fetchContractData` + contract templates, (2) sale → `fetchSaleData` + sale templates, (3) car_share → `fetchCarShareData` + car template. These are fundamentally different data sources and types, not just different templates.

## Out of Scope

- E-signature integration (separate project — certsign.ro, QES required for legally binding digital contracts)
- Bulk export (add queue later if needed)
- Template editor UI (templates are code, edited by devs)
- PDF/A compliance (not required by Romanian law for private commercial contracts)
- DRPCIV official forms (those are administrative forms for registration, not private sale contracts)

## Review History

Reviewed by 6 reviewers (Gemini, DeepSeek, Codex, Qwen, Perplexity, Grok) on 2026-04-06.
Validation pass confirmed: 7 real findings fixed, 5 partial noted, 4 false positives dismissed.
Key changes from review: polymorphic API, RLS-enforced reads, versioned storage paths, embedded fonts, plain CSS, removed dual-engine fallback.
