# Server-Side PDF Generation — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move PDF generation from client-side pdfmake to server-side Chromium/Puppeteer on Vercel Functions, supporting 3 entity types (contract, sale, car_share) with 6 document templates.

**Architecture:** Vercel Function receives authenticated request → fetches data via user JWT (RLS enforced) → renders HTML template with Handlebars → Chromium converts to PDF → uploads to Supabase Storage → returns signed URL. Sync flow, no queue.

**Tech Stack:** `puppeteer-core` + `@sparticuz/chromium`, Handlebars, Zod, Supabase JS, Noto Sans woff2, Plain CSS print styles.

**Spec:** `docs/superpowers/specs/2026-04-06-server-side-pdf-generation-design.md`

---

## Phase 1: Infrastructure (Tasks 1-5)

Core Vercel Function, Chromium renderer, validation, data fetchers, shared templates.

### Task 1: Install dependencies and configure Vercel

**Files:**
- Modify: `package.json`
- Create: `api/generate-pdf.ts` (stub)

- [ ] **Step 1: Install server-side PDF dependencies**

```bash
npm install puppeteer-core@23.11.1 @sparticuz/chromium@131.0.1 handlebars@4.7.8 zod@3.24.2
```

Pin exact versions for Chromium reliability.

- [ ] **Step 2: Create `api/` directory with stub function**

Create `api/generate-pdf.ts`:

```typescript
import type { VercelRequest, VercelResponse } from '@vercel/node';

export const config = {
  maxDuration: 30,
  memory: 2048,
};

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed', code: 'METHOD_NOT_ALLOWED' });
  }

  return res.status(200).json({ status: 'ok', message: 'PDF endpoint ready' });
}
```

- [ ] **Step 3: Verify Vercel routing works locally**

```bash
npx vercel dev --listen 3001
```

Then test:
```bash
curl -X POST http://localhost:3001/api/generate-pdf
```

Expected: `{"status":"ok","message":"PDF endpoint ready"}`

- [ ] **Step 4: Commit**

```bash
git add api/generate-pdf.ts package.json package-lock.json
git commit -m "feat: scaffold Vercel Function for server-side PDF generation"
```

---

### Task 2: Request validation with Zod

**Files:**
- Create: `api/pdf/utils/validation.ts`
- Modify: `api/generate-pdf.ts`

- [ ] **Step 1: Create Zod validation schemas**

Create `api/pdf/utils/validation.ts`:

```typescript
import { z } from 'zod';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const ENTITY_DOCUMENT_MAP: Record<string, string[]> = {
  contract: ['cvcs', 'cvc_cadru', 'oferta', 'pvr'],
  sale: ['proces_verbal'],
  car_share: ['car_share'],
};

export const generatePdfSchema = z
  .object({
    entityType: z.enum(['contract', 'sale', 'car_share']),
    entityId: z.string().regex(UUID_REGEX, 'entityId must be a valid UUID'),
    documentType: z.string(),
    preview: z.boolean().optional().default(false),
  })
  .refine(
    (data) => ENTITY_DOCUMENT_MAP[data.entityType]?.includes(data.documentType),
    {
      message: 'Invalid entityType + documentType combination',
      path: ['documentType'],
    }
  );

export type GeneratePdfInput = z.infer<typeof generatePdfSchema>;
```

- [ ] **Step 2: Wire validation into the handler**

Update `api/generate-pdf.ts`:

```typescript
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { generatePdfSchema } from './pdf/utils/validation';

export const config = {
  maxDuration: 30,
  memory: 2048,
};

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed', code: 'METHOD_NOT_ALLOWED' });
  }

  // Validate request body
  const parsed = generatePdfSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Date invalide.',
      code: 'VALIDATION_ERROR',
    });
  }

  const { entityType, entityId, documentType, preview } = parsed.data;

  return res.status(200).json({ entityType, entityId, documentType, preview });
}
```

- [ ] **Step 3: Test validation**

```bash
# Valid request
curl -X POST http://localhost:3001/api/generate-pdf \
  -H "Content-Type: application/json" \
  -d '{"entityType":"contract","entityId":"550e8400-e29b-41d4-a716-446655440000","documentType":"oferta"}'
# Expected: 200

# Invalid combo
curl -X POST http://localhost:3001/api/generate-pdf \
  -H "Content-Type: application/json" \
  -d '{"entityType":"sale","entityId":"550e8400-e29b-41d4-a716-446655440000","documentType":"cvcs"}'
# Expected: 400 "Invalid entityType + documentType combination"
```

- [ ] **Step 4: Commit**

```bash
git add api/pdf/utils/validation.ts api/generate-pdf.ts
git commit -m "feat: add Zod request validation for PDF endpoint"
```

---

### Task 3: JWT authentication and Supabase clients

**Files:**
- Create: `api/pdf/utils/auth.ts`
- Modify: `api/generate-pdf.ts`

- [ ] **Step 1: Create auth utility**

Create `api/pdf/utils/auth.ts`:

```typescript
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '';
const SUPABASE_ANON_KEY = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || '';
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

export interface AuthenticatedUser {
  id: string;
  dealership_id: string;
  full_name: string;
}

/**
 * Validates JWT and returns user profile with dealership_id.
 * Uses the user's JWT so RLS is enforced on subsequent queries.
 */
export async function authenticateRequest(authHeader: string | undefined) {
  if (!authHeader?.startsWith('Bearer ')) {
    throw new AuthError('Token lipsă sau invalid.', 401);
  }

  const token = authHeader.replace('Bearer ', '');
  const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  const { data: { user }, error: authError } = await userClient.auth.getUser(token);
  if (authError || !user) {
    throw new AuthError('Nu ești autentificat.', 401);
  }

  // Fetch profile with dealership_id (RLS enforced)
  const { data: profile, error: profileError } = await userClient
    .from('profiles')
    .select('id, dealership_id, full_name')
    .eq('id', user.id)
    .single();

  if (profileError || !profile?.dealership_id) {
    throw new AuthError('Profilul nu a fost găsit.', 403);
  }

  return {
    user: profile as AuthenticatedUser,
    userClient,
  };
}

/**
 * Service role client — ONLY for Storage upload and record updates.
 * Never use for data reads.
 */
export function getServiceClient() {
  return createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
}

export class AuthError extends Error {
  constructor(
    message: string,
    public statusCode: number
  ) {
    super(message);
    this.name = 'AuthError';
  }
}
```

- [ ] **Step 2: Wire auth into handler**

Update `api/generate-pdf.ts` — add auth before validation response:

```typescript
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { generatePdfSchema } from './pdf/utils/validation';
import { authenticateRequest, AuthError } from './pdf/utils/auth';

export const config = {
  maxDuration: 30,
  memory: 2048,
};

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed', code: 'METHOD_NOT_ALLOWED' });
  }

  try {
    // 1. Authenticate
    const { user, userClient } = await authenticateRequest(req.headers.authorization);

    // 2. Validate body
    const parsed = generatePdfSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Date invalide.',
        code: 'VALIDATION_ERROR',
      });
    }

    const { entityType, entityId, documentType, preview } = parsed.data;

    // TODO: Tasks 4-7 will add data fetching, rendering, upload
    return res.status(200).json({ user: user.id, entityType, entityId, documentType });
  } catch (error) {
    if (error instanceof AuthError) {
      return res.status(error.statusCode).json({ error: error.message, code: 'UNAUTHORIZED' });
    }
    console.error('[generate-pdf] Unexpected error:', error);
    return res.status(500).json({
      error: 'Eroare internă la generarea PDF.',
      code: 'RENDER_FAILED',
    });
  }
}
```

- [ ] **Step 3: Commit**

```bash
git add api/pdf/utils/auth.ts api/generate-pdf.ts
git commit -m "feat: add JWT auth + Supabase clients for PDF endpoint"
```

---

### Task 4: Chromium PDF renderer

**Files:**
- Create: `api/pdf/renderer.ts`

- [ ] **Step 1: Create the Chromium renderer**

Create `api/pdf/renderer.ts`:

```typescript
import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';

// Disable JavaScript in rendered pages (security: no script execution in templates)
chromium.setGraphicsMode = false;

/**
 * Renders HTML string to PDF buffer using headless Chromium.
 * Retries once on Chromium launch failure (cold start transient errors).
 */
export async function renderHtmlToPdf(html: string): Promise<Buffer> {
  let lastError: Error | null = null;

  for (let attempt = 0; attempt < 2; attempt++) {
    let browser;
    try {
      browser = await puppeteer.launch({
        args: [
          ...chromium.args,
          '--disable-javascript',
          '--font-render-hinting=none',
        ],
        defaultViewport: chromium.defaultViewport,
        executablePath: await chromium.executablePath(),
        headless: chromium.headless,
      });

      const page = await browser.newPage();
      await page.setContent(html, { waitUntil: 'networkidle0' });

      const pdfBuffer = await page.pdf({
        format: 'A4',
        margin: { top: '20mm', bottom: '20mm', left: '15mm', right: '15mm' },
        printBackground: true,
        preferCSSPageSize: true,
      });

      return Buffer.from(pdfBuffer);
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      console.warn(`[renderer] Attempt ${attempt + 1} failed:`, lastError.message);
    } finally {
      if (browser) {
        await browser.close().catch(() => {});
      }
    }
  }

  throw new Error(`Chromium render failed after 2 attempts: ${lastError?.message}`);
}
```

- [ ] **Step 2: Commit**

```bash
git add api/pdf/renderer.ts
git commit -m "feat: add Chromium PDF renderer with retry logic"
```

---

### Task 5: Shared HTML templates (base layout + fonts + styles)

**Files:**
- Create: `api/pdf/templates/shared/_base.html`
- Create: `api/pdf/templates/shared/_styles.css`
- Create: `api/pdf/utils/handlebars-helpers.ts`
- Create: `api/pdf/utils/template-engine.ts`

- [ ] **Step 1: Download Noto Sans woff2 for embedding**

```bash
mkdir -p api/pdf/templates/shared/fonts
curl -o api/pdf/templates/shared/fonts/NotoSans-Regular.woff2 \
  "https://fonts.gstatic.com/s/notosans/v38/o-0mIpQlx3QUlC5A4PNB6Ryti20_6n1iPHjc5aPdu2ui.woff2"
curl -o api/pdf/templates/shared/fonts/NotoSans-Bold.woff2 \
  "https://fonts.gstatic.com/s/notosans/v38/o-0NIpQlx3QUlC5A4PNjXhFlY9aA5Wl6PQ.woff2"
```

- [ ] **Step 2: Create shared print CSS**

Create `api/pdf/templates/shared/_styles.css`:

```css
@page {
  size: A4;
  margin: 20mm 15mm;
}

* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}

body {
  font-family: 'Noto Sans', sans-serif;
  font-size: 10pt;
  line-height: 1.4;
  color: #1a1a1a;
}

h1 { font-size: 14pt; font-weight: 700; text-align: center; margin-bottom: 4pt; }
h2 { font-size: 12pt; font-weight: 700; margin: 10pt 0 4pt; }
h3 { font-size: 11pt; font-weight: 700; margin: 8pt 0 3pt; }

.subtitle { font-size: 11pt; text-align: center; color: #555; margin-bottom: 12pt; }
.text-center { text-align: center; }
.text-right { text-align: right; }
.text-small { font-size: 8pt; color: #666; }
.text-bold { font-weight: 700; }

.mb-2 { margin-bottom: 2pt; }
.mb-4 { margin-bottom: 4pt; }
.mb-8 { margin-bottom: 8pt; }
.mb-12 { margin-bottom: 12pt; }
.mt-8 { margin-top: 8pt; }
.mt-16 { margin-top: 16pt; }

table { width: 100%; border-collapse: collapse; margin: 6pt 0; }
th, td { padding: 4pt 6pt; text-align: left; font-size: 10pt; border: 0.5pt solid #d1d5db; }
th { background: #f3f4f6; font-weight: 700; }

.no-border th, .no-border td { border: none; padding: 2pt 4pt; }
.specs-table td:first-child { font-weight: 700; width: 40%; color: #555; }

.signature-block { display: flex; justify-content: space-between; margin-top: 30pt; }
.signature-box { width: 45%; text-align: center; }
.signature-line { border-top: 1pt solid #333; margin-top: 40pt; padding-top: 4pt; font-size: 9pt; }

.logo { max-width: 120px; max-height: 60px; margin: 0 auto 8pt; display: block; }

.page-break { page-break-before: always; }
.no-break { page-break-inside: avoid; }

.header { text-align: center; margin-bottom: 12pt; }
.footer { font-size: 8pt; color: #999; text-align: center; margin-top: 20pt; }

.price-highlight { font-size: 13pt; font-weight: 700; }
.price-label { font-size: 11pt; margin: 2pt 0; }

.checklist-item { margin: 2pt 0; }
.checklist-item::before { content: "☐ "; }
.checklist-item.checked::before { content: "☑ "; }
```

- [ ] **Step 3: Create Handlebars helpers**

Create `api/pdf/utils/handlebars-helpers.ts`:

```typescript
import Handlebars from 'handlebars';

const MONTHS_RO = [
  'ianuarie', 'februarie', 'martie', 'aprilie', 'mai', 'iunie',
  'iulie', 'august', 'septembrie', 'octombrie', 'noiembrie', 'decembrie',
];

export function registerHelpers() {
  Handlebars.registerHelper('formatDate', (dateStr: string | null) => {
    if (!dateStr) return '_______________';
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return dateStr;
    return `${d.getDate().toString().padStart(2, '0')} ${MONTHS_RO[d.getMonth()]} ${d.getFullYear()}`;
  });

  Handlebars.registerHelper('formatDateShort', (dateStr: string | null) => {
    if (!dateStr) return '__.__.____';
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return dateStr;
    return `${d.getDate().toString().padStart(2, '0')}.${(d.getMonth() + 1).toString().padStart(2, '0')}.${d.getFullYear()}`;
  });

  Handlebars.registerHelper('formatCurrency', (amount: number | null) => {
    if (amount == null) return '0';
    return new Intl.NumberFormat('ro-RO', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    }).format(amount);
  });

  Handlebars.registerHelper('or', (value: unknown, fallback: string) => {
    if (value == null || value === '') return typeof fallback === 'string' ? fallback : '-';
    return String(value);
  });

  Handlebars.registerHelper('ifEq', function (this: unknown, a: unknown, b: unknown, options: Handlebars.HelperOptions) {
    return a === b ? options.fn(this) : options.inverse(this);
  });

  Handlebars.registerHelper('translateFuel', (fuel: string | null) => {
    const map: Record<string, string> = {
      diesel: 'Diesel', petrol: 'Benzină', electric: 'Electric',
      hybrid: 'Hibrid', lpg: 'GPL', cng: 'GNC',
    };
    return fuel ? map[fuel] || fuel : '-';
  });

  Handlebars.registerHelper('translateTransmission', (t: string | null) => {
    const map: Record<string, string> = { manual: 'Manuală', automatic: 'Automată' };
    return t ? map[t] || t : '-';
  });

  Handlebars.registerHelper('translateDrivetrain', (d: string | null) => {
    const map: Record<string, string> = { fwd: 'Față', rwd: 'Spate', awd: '4x4', '4wd': '4x4' };
    return d ? map[d] || d : '-';
  });

  Handlebars.registerHelper('checked', function (value: boolean) {
    return value ? 'checked' : '';
  });
}
```

- [ ] **Step 4: Create template engine (compile + render)**

Create `api/pdf/utils/template-engine.ts`:

```typescript
import fs from 'node:fs';
import path from 'node:path';
import Handlebars from 'handlebars';
import { registerHelpers } from './handlebars-helpers';

// Register helpers once at module load (persists across warm invocations)
registerHelpers();

// Cache compiled templates in module scope
const templateCache = new Map<string, HandlebarsTemplateDelegate>();

function getTemplateDir(): string {
  // Vercel bundles files relative to the api/ directory
  return path.join(__dirname, 'templates');
}

function loadAndCompile(templatePath: string): HandlebarsTemplateDelegate {
  if (templateCache.has(templatePath)) {
    return templateCache.get(templatePath)!;
  }

  const fullPath = path.join(getTemplateDir(), templatePath);
  const source = fs.readFileSync(fullPath, 'utf-8');
  const compiled = Handlebars.compile(source);
  templateCache.set(templatePath, compiled);
  return compiled;
}

function loadFile(filePath: string): string {
  return fs.readFileSync(path.join(getTemplateDir(), filePath), 'utf-8');
}

function loadFontAsBase64(fontPath: string): string {
  const buffer = fs.readFileSync(path.join(getTemplateDir(), fontPath));
  return buffer.toString('base64');
}

/**
 * Renders a complete HTML page ready for Chromium PDF rendering.
 * Injects base layout, styles, fonts, and template-specific content.
 */
export function renderTemplate(
  entityType: string,
  documentType: string,
  data: Record<string, unknown>
): string {
  // Load shared resources
  const styles = loadFile('shared/_styles.css');
  const regularFontB64 = loadFontAsBase64('shared/fonts/NotoSans-Regular.woff2');
  const boldFontB64 = loadFontAsBase64('shared/fonts/NotoSans-Bold.woff2');

  // Resolve template path
  const templateMap: Record<string, string> = {
    'contract:cvcs': 'contract/cvcs.html',
    'contract:cvc_cadru': 'contract/cvcs.html',
    'contract:oferta': 'contract/oferta.html',
    'contract:pvr': 'contract/pvr.html',
    'sale:proces_verbal': 'sale/proces-verbal.html',
    'car_share:car_share': 'car/car-share.html',
  };

  const templatePath = templateMap[`${entityType}:${documentType}`];
  if (!templatePath) {
    throw new Error(`Template not found: ${entityType}:${documentType}`);
  }

  // Compile and render the specific template
  const template = loadAndCompile(templatePath);
  const bodyHtml = template({ ...data, documentType });

  // Assemble full HTML page
  return `<!DOCTYPE html>
<html lang="ro">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:;">
  <style>
    @font-face {
      font-family: 'Noto Sans';
      font-weight: 400;
      font-style: normal;
      src: url(data:font/woff2;base64,${regularFontB64}) format('woff2');
    }
    @font-face {
      font-family: 'Noto Sans';
      font-weight: 700;
      font-style: normal;
      src: url(data:font/woff2;base64,${boldFontB64}) format('woff2');
    }
    ${styles}
  </style>
</head>
<body>
${bodyHtml}
</body>
</html>`;
}
```

- [ ] **Step 5: Commit**

```bash
git add api/pdf/templates/ api/pdf/utils/handlebars-helpers.ts api/pdf/utils/template-engine.ts
git commit -m "feat: add shared HTML templates, print CSS, font embedding, and template engine"
```

---

## Phase 2: Data Fetchers (Tasks 6-8)

One fetcher per entity type, using user JWT (RLS enforced).

### Task 6: Contract data fetcher

**Files:**
- Create: `api/pdf/data/fetchContractData.ts`

- [ ] **Step 1: Create contract data fetcher**

Replicate the query from `src/hooks/usePdfGenerator.ts:23-89` but adapted for server-side:

Create `api/pdf/data/fetchContractData.ts`:

```typescript
import type { SupabaseClient } from '@supabase/supabase-js';

export interface ContractPdfData {
  dealership: {
    company_name: string; cui: string; reg_commerce: string | null;
    address: string | null; city: string | null; county: string | null;
    postal_code: string | null; phone: string | null; email: string;
    iban: string | null; bank_name: string | null; bank_branch: string | null;
    logo_base64: string | null; signature_base64: string | null;
  };
  customer: {
    customer_type: string; first_name: string | null; last_name: string | null;
    company_name: string | null; cnp: string | null; cui: string | null;
    id_series: string | null; id_number: string | null; reg_commerce: string | null;
    representative_first_name: string | null; representative_last_name: string | null;
    representative_cnp: string | null;
    representative_id_series: string | null; representative_id_number: string | null;
    street: string | null; street_number: string | null; building: string | null;
    staircase: string | null; floor: string | null; apartment: string | null;
    city: string; county: string | null; postal_code: string | null;
    phone: string; email: string; iban: string | null; bank: string | null;
  } | null;
  car: {
    make: string; model: string; year: number; vin: string;
    engine_serial: string | null; engine: string | null; engine_capacity_cc: number | null;
    mileage: number | null; color_exterior: string | null; color_type: string | null;
    transmission: string | null; fuel_type: string | null; body_type: string | null;
    horsepower: number | null; drivetrain: string | null; emission_standard: string | null;
    co2_emissions: number | null; civ_series: string | null; features: string[] | null;
    num_keys: number | null; trim: string | null; doors: number | null;
    generation: string | null; fabrication_date: string | null;
    vat_deductible: boolean | null; registered_in_romania: boolean | null;
    certificat_autenticitate_seria: string | null; certificat_autenticitate_numar: string | null;
  };
  contract: {
    contract_number: string; sale_price: number; down_payment: number | null;
    discount: number | null; payment_method: string | null; signed_date: string | null;
    delivery_term_days: number | null; notes: string | null;
    contract_data: Record<string, unknown> | null; offer_benefits: string[] | null;
  };
  agentName: string;
  documentType: string;
}

export async function fetchContractData(
  supabase: SupabaseClient,
  contractId: string,
  dealershipId: string,
  agentName: string
): Promise<ContractPdfData> {
  // Fetch contract with joins (RLS enforced via user JWT)
  const { data: contract, error } = await supabase
    .from('contracts')
    .select(`
      *,
      customer:customers!contracts_customer_id_fkey(
        id, first_name, last_name, company_name, customer_type, cnp, cui,
        representative_cnp, representative_id_series, representative_id_number,
        id_series, id_number, reg_commerce, representative_first_name, representative_last_name,
        street, street_number, building, staircase, floor, apartment,
        city, county, postal_code, phone, email, iban, bank
      ),
      car:cars!contracts_car_id_fkey(
        id, make, model, year, vin, engine_serial, engine, engine_capacity_cc,
        mileage, color_exterior, color_type, transmission, fuel_type, body_type,
        horsepower, drivetrain, emission_standard, co2_emissions,
        civ_series, features, num_keys, trim, doors, generation,
        fabrication_date, vat_deductible, registered_in_romania,
        certificat_autenticitate_seria, certificat_autenticitate_numar
      )
    `)
    .eq('id', contractId)
    .single();

  if (error) throw new Error(`Eroare la încărcarea contractului: ${error.message}`);
  if (!contract) throw new Error('Contractul nu a fost găsit.');

  // Verify tenant isolation (defense-in-depth)
  if (contract.dealership_id !== dealershipId) {
    throw new Error('Nu ai acces la acest contract.');
  }

  // Fetch dealership settings
  const { data: ds } = await supabase
    .from('dealership_settings')
    .select('company_name, cui, reg_commerce, address, city, county, postal_code, phone, email, iban, bank_name, bank_branch, logo_url, signature_url')
    .eq('dealership_id', dealershipId)
    .single();

  if (!ds) throw new Error('Setările dealership-ului nu au fost găsite.');

  // Convert images to base64 (inline in HTML)
  const [logoBase64, signatureBase64] = await Promise.all([
    ds.logo_url ? urlToBase64(ds.logo_url) : null,
    ds.signature_url ? urlToBase64(ds.signature_url) : null,
  ]);

  return {
    dealership: { ...ds, logo_base64: logoBase64, signature_base64: signatureBase64 },
    customer: contract.customer,
    car: contract.car,
    contract: {
      contract_number: contract.contract_number,
      sale_price: contract.sale_price,
      down_payment: contract.down_payment,
      discount: contract.discount,
      payment_method: contract.payment_method,
      signed_date: contract.signed_date,
      delivery_term_days: contract.delivery_term_days,
      notes: contract.notes,
      contract_data: contract.contract_data,
      offer_benefits: contract.offer_benefits,
    },
    agentName,
    documentType: '',
  };
}

async function urlToBase64(url: string): Promise<string | null> {
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    const buffer = await response.arrayBuffer();
    const base64 = Buffer.from(buffer).toString('base64');
    const contentType = response.headers.get('content-type') || 'image/png';
    return `data:${contentType};base64,${base64}`;
  } catch {
    return null;
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add api/pdf/data/fetchContractData.ts
git commit -m "feat: add contract data fetcher with RLS-enforced queries"
```

---

### Task 7: Sale data fetcher

**Files:**
- Create: `api/pdf/data/fetchSaleData.ts`

- [ ] **Step 1: Create sale data fetcher**

Replicate query from `src/hooks/useSalePdfGenerator.ts:11-90`:

Create `api/pdf/data/fetchSaleData.ts`:

```typescript
import type { SupabaseClient } from '@supabase/supabase-js';

export interface SalePdfData {
  dealership: {
    company_name: string; cui: string; reg_commerce: string | null;
    address: string | null; city: string | null; county: string | null;
    phone: string | null; email: string; iban: string | null;
    bank_name: string | null; logo_base64: string | null; signature_base64: string | null;
  };
  customer: {
    customer_type: string; first_name: string | null; last_name: string | null;
    company_name: string | null; cnp: string | null; cui: string | null;
    id_series: string | null; id_number: string | null; reg_commerce: string | null;
    representative_first_name: string | null; representative_last_name: string | null;
    representative_cnp: string | null;
    representative_id_series: string | null; representative_id_number: string | null;
    street: string | null; street_number: string | null; building: string | null;
    staircase: string | null; floor: string | null; apartment: string | null;
    city: string; county: string | null; postal_code: string | null;
    phone: string; email: string; iban: string | null; bank: string | null;
  };
  car: {
    make: string; model: string; year: number; vin: string;
    engine_serial: string | null; engine: string | null; engine_capacity_cc: number | null;
    mileage: number | null; color_exterior: string | null; transmission: string | null;
    fuel_type: string | null; horsepower: number | null; civ_series: string | null;
    features: string[] | null; num_keys: number | null;
  };
  sale: {
    sale_price: number; discount_amount: number; total_paid: number;
    remaining_amount: number | null; payment_method: string | null;
    delivery_date: string | null; created_at: string;
    pdi_done: boolean; detailing_done: boolean; rca_issued: boolean;
    invoice_issued: boolean; plates_done: boolean; handover_signed: boolean;
  };
  agentName: string;
}

export async function fetchSaleData(
  supabase: SupabaseClient,
  saleId: string,
  dealershipId: string,
  agentName: string
): Promise<SalePdfData> {
  const { data: sale, error } = await supabase
    .from('sales')
    .select(`
      *,
      customer:customers!customer_id(
        id, first_name, last_name, company_name, customer_type, cnp, cui,
        representative_cnp, representative_id_series, representative_id_number,
        id_series, id_number, reg_commerce, representative_first_name, representative_last_name,
        street, street_number, building, staircase, floor, apartment,
        city, county, postal_code, phone, email, iban, bank
      ),
      car:cars!car_id(
        id, make, model, year, vin, engine_serial, engine, engine_capacity_cc,
        mileage, color_exterior, transmission, fuel_type, horsepower, civ_series,
        features, num_keys
      ),
      agent:profiles!fk_sale_agent(id, full_name)
    `)
    .eq('id', saleId)
    .single();

  if (error) throw new Error(`Eroare la încărcarea vânzării: ${error.message}`);
  if (!sale) throw new Error('Vânzarea nu a fost găsită.');
  if (sale.dealership_id !== dealershipId) throw new Error('Nu ai acces la această vânzare.');

  const { data: ds } = await supabase
    .from('dealership_settings')
    .select('company_name, cui, reg_commerce, address, city, county, phone, email, iban, bank_name, logo_url, signature_url')
    .eq('dealership_id', dealershipId)
    .single();

  if (!ds) throw new Error('Setările dealership-ului nu au fost găsite.');

  const [logoBase64, signatureBase64] = await Promise.all([
    ds.logo_url ? urlToBase64(ds.logo_url) : null,
    ds.signature_url ? urlToBase64(ds.signature_url) : null,
  ]);

  return {
    dealership: { ...ds, logo_base64: logoBase64, signature_base64: signatureBase64 },
    customer: sale.customer,
    car: sale.car,
    sale: {
      sale_price: sale.sale_price, discount_amount: sale.discount_amount ?? 0,
      total_paid: sale.total_paid ?? 0, remaining_amount: sale.remaining_amount,
      payment_method: sale.payment_method, delivery_date: sale.delivery_date,
      created_at: sale.created_at,
      pdi_done: sale.pdi_done ?? false, detailing_done: sale.detailing_done ?? false,
      rca_issued: sale.rca_issued ?? false, invoice_issued: sale.invoice_issued ?? false,
      plates_done: sale.plates_done ?? false, handover_signed: sale.handover_signed ?? false,
    },
    agentName: sale.agent?.full_name || agentName,
  };
}

async function urlToBase64(url: string): Promise<string | null> {
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    const buffer = await response.arrayBuffer();
    const base64 = Buffer.from(buffer).toString('base64');
    const contentType = response.headers.get('content-type') || 'image/png';
    return `data:${contentType};base64,${base64}`;
  } catch {
    return null;
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add api/pdf/data/fetchSaleData.ts
git commit -m "feat: add sale data fetcher with RLS-enforced queries"
```

---

### Task 8: Car share data fetcher

**Files:**
- Create: `api/pdf/data/fetchCarShareData.ts`

- [ ] **Step 1: Create car share data fetcher**

Create `api/pdf/data/fetchCarShareData.ts`:

```typescript
import type { SupabaseClient } from '@supabase/supabase-js';

export interface CarSharePdfData {
  car: {
    make: string; model: string; year: number;
    price_eur: number | null; price_ron: number | null;
    mileage: number | null; fuel_type: string | null; transmission: string | null;
    engine: string | null; engine_capacity_cc: number | null; horsepower: number | null;
    color_exterior: string | null; body_type: string | null; doors: number | null;
    seats: number | null; drivetrain: string | null; vin: string | null;
    features: string[] | null; primary_image_base64: string | null;
  };
  dealership: {
    company_name: string; phone: string | null; email: string;
    address: string | null; city: string | null; county: string | null;
    logo_base64: string | null;
  };
}

export async function fetchCarShareData(
  supabase: SupabaseClient,
  carId: string,
  dealershipId: string
): Promise<CarSharePdfData> {
  const { data: car, error } = await supabase
    .from('cars')
    .select('id, make, model, year, price_eur, price_ron, mileage, fuel_type, transmission, engine, engine_capacity_cc, horsepower, color_exterior, body_type, doors, seats, drivetrain, vin, features, dealership_id')
    .eq('id', carId)
    .single();

  if (error) throw new Error(`Eroare la încărcarea mașinii: ${error.message}`);
  if (!car) throw new Error('Mașina nu a fost găsită.');
  if (car.dealership_id !== dealershipId) throw new Error('Nu ai acces la această mașină.');

  const { data: ds } = await supabase
    .from('dealership_settings')
    .select('company_name, phone, email, address, city, county, logo_url')
    .eq('dealership_id', dealershipId)
    .single();

  if (!ds) throw new Error('Setările dealership-ului nu au fost găsite.');

  // Fetch primary image
  const { data: images } = await supabase
    .from('car_images')
    .select('url')
    .eq('car_id', carId)
    .eq('is_primary', true)
    .limit(1);

  const primaryImageUrl = images?.[0]?.url || null;

  const [logoBase64, primaryImageBase64] = await Promise.all([
    ds.logo_url ? urlToBase64(ds.logo_url) : null,
    primaryImageUrl ? urlToBase64(primaryImageUrl) : null,
  ]);

  return {
    car: {
      make: car.make, model: car.model, year: car.year,
      price_eur: car.price_eur, price_ron: car.price_ron,
      mileage: car.mileage, fuel_type: car.fuel_type, transmission: car.transmission,
      engine: car.engine, engine_capacity_cc: car.engine_capacity_cc,
      horsepower: car.horsepower, color_exterior: car.color_exterior,
      body_type: car.body_type, doors: car.doors, seats: car.seats,
      drivetrain: car.drivetrain, vin: car.vin, features: car.features,
      primary_image_base64: primaryImageBase64,
    },
    dealership: { ...ds, logo_base64: logoBase64 },
  };
}

async function urlToBase64(url: string): Promise<string | null> {
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    const buffer = await response.arrayBuffer();
    const base64 = Buffer.from(buffer).toString('base64');
    const contentType = response.headers.get('content-type') || 'image/png';
    return `data:${contentType};base64,${base64}`;
  } catch {
    return null;
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add api/pdf/data/fetchCarShareData.ts
git commit -m "feat: add car share data fetcher"
```

---

## Phase 3: Wire the handler (Task 9)

### Task 9: Complete the main handler — routing, rendering, upload

**Files:**
- Modify: `api/generate-pdf.ts` (final version)

- [ ] **Step 1: Complete the handler with full pipeline**

Rewrite `api/generate-pdf.ts`:

```typescript
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { generatePdfSchema } from './pdf/utils/validation';
import { authenticateRequest, getServiceClient, AuthError } from './pdf/utils/auth';
import { renderTemplate } from './pdf/utils/template-engine';
import { renderHtmlToPdf } from './pdf/renderer';
import { fetchContractData } from './pdf/data/fetchContractData';
import { fetchSaleData } from './pdf/data/fetchSaleData';
import { fetchCarShareData } from './pdf/data/fetchCarShareData';

export const config = {
  maxDuration: 30,
  memory: 2048,
};

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed', code: 'METHOD_NOT_ALLOWED' });
  }

  try {
    // 1. Authenticate
    const { user, userClient } = await authenticateRequest(req.headers.authorization);

    // 2. Validate
    const parsed = generatePdfSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Date invalide.',
        code: 'VALIDATION_ERROR',
      });
    }

    const { entityType, entityId, documentType, preview } = parsed.data;

    // 3. Fetch data (RLS enforced via user JWT)
    let templateData: Record<string, unknown>;
    let documentNumber: string;

    switch (entityType) {
      case 'contract': {
        const data = await fetchContractData(userClient, entityId, user.dealership_id, user.full_name);
        data.documentType = documentType;
        templateData = data as unknown as Record<string, unknown>;
        documentNumber = data.contract.contract_number;
        break;
      }
      case 'sale': {
        const data = await fetchSaleData(userClient, entityId, user.dealership_id, user.full_name);
        templateData = data as unknown as Record<string, unknown>;
        documentNumber = `PV-${entityId.slice(0, 8).toUpperCase()}`;
        break;
      }
      case 'car_share': {
        const data = await fetchCarShareData(userClient, entityId, user.dealership_id);
        templateData = data as unknown as Record<string, unknown>;
        documentNumber = `SHARE-${entityId.slice(0, 8).toUpperCase()}`;
        break;
      }
      default:
        return res.status(400).json({ error: 'Tip entitate invalid.', code: 'VALIDATION_ERROR' });
    }

    // 4. Render HTML template
    const html = renderTemplate(entityType, documentType, templateData);

    // 5. Convert to PDF via Chromium
    const pdfBuffer = await renderHtmlToPdf(html);

    // Validate output
    if (pdfBuffer.length < 1024) {
      throw new Error('PDF generat este gol sau corupt.');
    }

    // 6. Preview mode — return blob directly
    if (preview || entityType === 'car_share') {
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `inline; filename="${documentNumber}-preview.pdf"`);
      return res.send(pdfBuffer);
    }

    // 7. Upload to Storage (service role)
    const serviceClient = getServiceClient();
    const timestamp = new Date().toISOString().replace(/[:.]/g, '').slice(0, 15);
    const safeName = documentNumber.replace(/\//g, '-');
    const storagePath = `${user.dealership_id}/documents/${entityType}/${documentType}/${safeName}-${timestamp}.pdf`;

    const { error: uploadError } = await serviceClient.storage
      .from('dealership_assets')
      .upload(storagePath, pdfBuffer, {
        contentType: 'application/pdf',
        upsert: false,
      });

    if (uploadError) {
      console.warn('[generate-pdf] Upload failed:', uploadError.message);
    }

    // 8. Get signed URL (4h TTL)
    const { data: urlData } = await serviceClient.storage
      .from('dealership_assets')
      .createSignedUrl(storagePath, 4 * 60 * 60);

    const signedUrl = urlData?.signedUrl || '';
    const { data: publicUrlData } = serviceClient.storage
      .from('dealership_assets')
      .getPublicUrl(storagePath);

    // 9. Update record with pdf_url
    if (entityType === 'contract') {
      await serviceClient
        .from('contracts')
        .update({ pdf_url: publicUrlData.publicUrl, status: 'generated' })
        .eq('id', entityId);
    }
    // Sale pdf_url update — only if column exists (migration needed)

    return res.status(200).json({
      pdfUrl: publicUrlData.publicUrl,
      signedUrl,
      fileName: `${safeName}-${timestamp}.pdf`,
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return res.status(error.statusCode).json({ error: error.message, code: 'UNAUTHORIZED' });
    }
    const message = error instanceof Error ? error.message : 'Eroare necunoscută';
    console.error('[generate-pdf] Error:', message);
    return res.status(500).json({
      error: message.startsWith('Eroare') || message.startsWith('Nu ') ? message : 'Generarea PDF a eșuat. Încearcă din nou.',
      code: 'RENDER_FAILED',
    });
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add api/generate-pdf.ts
git commit -m "feat: complete PDF handler — auth, validate, fetch, render, upload"
```

---

## Phase 4: HTML Templates (Tasks 10-12)

Convert each pdfmake template to HTML/Handlebars. Start with oferta (simplest).

### Task 10: Oferta template (first migration — pilot)

**Files:**
- Create: `api/pdf/templates/contract/oferta.html`

This is the pilot template. Once validated, the same pattern applies to all others.

- [ ] **Step 1: Create oferta HTML template**

Read the current `src/lib/pdf/templates/ofertaTemplate.ts` carefully and convert the pdfmake DSL to equivalent HTML. The template receives `{ dealership, customer, car, contract, agentName, documentType }`.

Create `api/pdf/templates/contract/oferta.html` — this will be a faithful reproduction of the current oferta layout in HTML/CSS using Handlebars.

> **Note for implementer**: Read `src/lib/pdf/templates/ofertaTemplate.ts` line by line. Each pdfmake `{ text: ... }` becomes an HTML element. Tables become `<table>`. The layout should visually match the current PDF output.

- [ ] **Step 2: Test with real data**

Deploy to Vercel preview and test with a real contract. Compare output with current pdfmake output visually.

- [ ] **Step 3: Commit**

```bash
git add api/pdf/templates/contract/oferta.html
git commit -m "feat: add oferta HTML template — first server-side template"
```

---

### Task 11: CVC template (most complex)

**Files:**
- Create: `api/pdf/templates/contract/cvcs.html`

- [ ] **Step 1: Convert CVC pdfmake to HTML**

Read `src/lib/pdf/templates/cvcTemplate.ts` — this is multi-page with legal clauses, buyer/seller sections, signatures. Convert faithfully.

The template handles both `cvcs` and `cvc_cadru` via `{{#ifEq documentType 'cvc_cadru'}}` conditionals.

- [ ] **Step 2: Test with real contract data**

- [ ] **Step 3: Commit**

```bash
git add api/pdf/templates/contract/cvcs.html
git commit -m "feat: add CVC contract HTML template (supports cvcs + cvc_cadru)"
```

---

### Task 12: PVR, Proces Verbal, and Car Share templates

**Files:**
- Create: `api/pdf/templates/contract/pvr.html`
- Create: `api/pdf/templates/sale/proces-verbal.html`
- Create: `api/pdf/templates/car/car-share.html`

- [ ] **Step 1: Convert PVR template**

Read `src/lib/pdf/templates/pvrTemplate.ts`, convert to HTML.

- [ ] **Step 2: Convert Proces Verbal (sale) template**

Read `src/lib/pdf/templates/procesVerbalTemplate.ts`, convert to HTML. Uses `sale.*` data.

- [ ] **Step 3: Convert Car Share template**

Read `src/lib/pdf/carSharePdf.ts`, convert to HTML. Uses `car.*` and `dealership.*` data.

- [ ] **Step 4: Test each template with real data**

- [ ] **Step 5: Commit**

```bash
git add api/pdf/templates/
git commit -m "feat: add PVR, proces verbal, and car share HTML templates"
```

---

## Phase 5: Frontend Refactor (Tasks 13-15)

### Task 13: Add feature flag and server PDF hook

**Files:**
- Create: `src/hooks/useServerPdf.ts`

- [ ] **Step 1: Create shared hook for server PDF calls**

Create `src/hooks/useServerPdf.ts`:

```typescript
import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';

interface ServerPdfInput {
  entityType: 'contract' | 'sale' | 'car_share';
  entityId: string;
  documentType: string;
  preview?: boolean;
}

interface ServerPdfResponse {
  pdfUrl: string;
  signedUrl: string;
  fileName: string;
}

async function callServerPdf(input: ServerPdfInput): Promise<ServerPdfResponse | Blob> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error('Nu ești autentificat.');

  const response = await fetch('/api/generate-pdf', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${session.access_token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(input),
  });

  if (!response.ok) {
    const body = await response.json().catch(() => ({ error: 'Eroare necunoscută' }));
    throw new Error(body.error || `HTTP ${response.status}`);
  }

  // Preview or car_share returns blob
  if (input.preview || input.entityType === 'car_share') {
    return response.blob();
  }

  return response.json();
}

export function useServerPdfGenerate() {
  return useMutation({
    mutationFn: async (input: ServerPdfInput) => {
      const result = await callServerPdf(input);

      if (result instanceof Blob) {
        const url = URL.createObjectURL(result);
        window.open(url, '_blank');
        setTimeout(() => URL.revokeObjectURL(url), 60000);
        return { pdfUrl: '', signedUrl: url, fileName: '' };
      }

      window.open(result.signedUrl, '_blank');
      return result;
    },
    onSuccess: () => toast.success('PDF generat cu succes!'),
    onError: (error: Error) => toast.error(error.message || 'Eroare la generarea PDF-ului.'),
  });
}

export function useServerPdfPreview() {
  return useMutation({
    mutationFn: async (input: Omit<ServerPdfInput, 'preview'>) => {
      const blob = await callServerPdf({ ...input, preview: true });
      if (!(blob instanceof Blob)) throw new Error('Preview expected blob response');
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank');
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    },
    onError: (error: Error) => toast.error(error.message || 'Eroare la previzualizare.'),
  });
}
```

- [ ] **Step 2: Commit**

```bash
git add src/hooks/useServerPdf.ts
git commit -m "feat: add useServerPdf hook for server-side PDF generation"
```

---

### Task 14: Wire server PDF into contract pages

**Files:**
- Modify: `src/pages/contracts/DocumentDetailPage.tsx`
- Modify: `src/components/contracts/ContractsList.tsx`
- Modify: `src/components/contracts/ContractDetailsSheet.tsx`
- Modify: `src/components/contracts/ContractFormDialog.tsx`

- [ ] **Step 1: Replace `usePdfGenerator` with `useServerPdfGenerate` in each file**

In each file, change:
```typescript
// Before
const pdfGenerator = usePdfGenerator();
pdfGenerator.mutate({ contractId, documentType });

// After
const pdfGenerator = useServerPdfGenerate();
pdfGenerator.mutate({ entityType: 'contract', entityId: contractId, documentType });
```

Do the same for `usePdfPreview` → `useServerPdfPreview`.

- [ ] **Step 2: Run `tsc --noEmit` to verify**

- [ ] **Step 3: Test in browser — generate a real PDF**

- [ ] **Step 4: Commit**

```bash
git add src/pages/contracts/ src/components/contracts/
git commit -m "refactor: use server-side PDF for contract documents"
```

---

### Task 15: Wire server PDF into sale and car share pages

**Files:**
- Modify: `src/hooks/useSalePdfGenerator.ts` or caller components
- Modify: `src/components/cars/ShareCarDialog.tsx`

- [ ] **Step 1: Replace sale PDF generation**

Find all callers of `useSalePdfGenerator` and replace with:
```typescript
const pdfGenerator = useServerPdfGenerate();
pdfGenerator.mutate({ entityType: 'sale', entityId: saleId, documentType: 'proces_verbal' });
```

- [ ] **Step 2: Replace car share PDF generation**

In `ShareCarDialog.tsx`, replace `generateCarSharePdf` with:
```typescript
const pdfGenerator = useServerPdfGenerate();
pdfGenerator.mutate({ entityType: 'car_share', entityId: carId, documentType: 'car_share' });
```

- [ ] **Step 3: Run `tsc --noEmit`**

- [ ] **Step 4: Test both flows in browser**

- [ ] **Step 5: Commit**

```bash
git add src/
git commit -m "refactor: use server-side PDF for sale and car share documents"
```

---

## Phase 6: Cleanup (Task 16)

### Task 16: Remove client-side pdfmake

**Files:**
- Delete: `src/lib/pdf/templates/` (4 files)
- Delete: `src/lib/pdf/pdfConfig.ts`
- Delete: `src/lib/pdf/index.ts`
- Delete: `src/lib/pdf/carSharePdf.ts`
- Delete: `src/lib/pdf/utils/formatters.ts`
- Delete: `src/lib/pdf/utils/imageLoader.ts`
- Delete: `src/hooks/usePdfGenerator.ts`
- Delete: `src/hooks/useSalePdfGenerator.ts`
- Keep: `src/lib/pdf/types.ts` (shared interfaces)
- Modify: `package.json` (remove pdfmake)

- [ ] **Step 1: Remove old files**

```bash
rm src/lib/pdf/templates/cvcTemplate.ts
rm src/lib/pdf/templates/ofertaTemplate.ts
rm src/lib/pdf/templates/pvrTemplate.ts
rm src/lib/pdf/templates/procesVerbalTemplate.ts
rm src/lib/pdf/pdfConfig.ts
rm src/lib/pdf/index.ts
rm src/lib/pdf/carSharePdf.ts
rm src/lib/pdf/utils/formatters.ts
rm src/lib/pdf/utils/imageLoader.ts
rm src/hooks/usePdfGenerator.ts
rm src/hooks/useSalePdfGenerator.ts
```

- [ ] **Step 2: Remove pdfmake dependency**

```bash
npm uninstall pdfmake
```

- [ ] **Step 3: Run `tsc --noEmit` — verify zero errors**

Fix any remaining imports.

- [ ] **Step 4: Run `npx vitest run` — verify tests pass**

Update/remove tests that depend on pdfmake.

- [ ] **Step 5: Verify bundle size decreased**

```bash
npm run build
# Check dist/assets/index-*.js size — should be ~274KB smaller
```

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "refactor: remove client-side pdfmake — PDF generation fully server-side"
```

---

## Summary

| Phase | Tasks | What it delivers |
|-------|-------|-----------------|
| 1. Infrastructure | 1-5 | Vercel Function, validation, auth, renderer, template engine |
| 2. Data Fetchers | 6-8 | Contract, sale, car share data pipelines (RLS enforced) |
| 3. Handler Wiring | 9 | Complete end-to-end pipeline |
| 4. HTML Templates | 10-12 | All 6 document templates converted to HTML/CSS |
| 5. Frontend Refactor | 13-15 | Client hooks call server endpoint |
| 6. Cleanup | 16 | Remove pdfmake, ~274KB bundle reduction |

**Total: 16 tasks, ~6 phases.**

Each phase delivers testable, deployable software. Phase 1-3 can be deployed without affecting the frontend. Phase 4 adds templates one at a time. Phase 5 switches the frontend over. Phase 6 cleans up.
