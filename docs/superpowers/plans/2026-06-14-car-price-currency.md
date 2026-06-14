# Car Price Currency — EUR-canonical + per-contract lei conversion — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make EUR the canonical car sale price end-to-end — add a per-contract lei-conversion control (BNR / BNR+1% / manual rate, snapshotted at generate) for the national form, and fix the inventory display layer that currently mis-treats the EUR `list_price` as RON.

**Architecture:** Two independent parts on one branch (`feat/car-price-currency`, already created off `main`). **Part A** (Tasks 1–8) adds 3 nullable columns to `contracts` (`lei_rate_mode`, `lei_manual_rate`, `lei_rate_used`), a shared `leiConversion.ts` helper, a "Conversie în lei" UI section in the contract form's Date step, resolver wiring so the lei chips use the chosen rate, and a snapshot at "Marchează generat". **Part B** (Tasks 9–13) adds a `sourceCurrency` param to `formatPrice`, threads it through `useCurrencyFormat`, flips the car-form input + display call sites to EUR, and fixes the EUR−RON margin bug. Task 14 is full verification.

**Tech Stack:** React 18, Vite (SWC), TypeScript, TailwindCSS, shadcn/ui (Radix), TanStack Query v5, React Hook Form + Zod, Supabase, Vitest. UI text Romanian. Commits authored `stanoiloren20@gmail.com`. Migrations applied via Supabase Management API curl (MCP not connected this session).

---

## Conventions for every task

- **Typecheck:** `npm run typecheck` (NEVER bare `npx tsc` — root tsconfig has `"files": []` and lies).
- **Tests:** `npx vitest run <path>` for a file; `npx vitest run` for all.
- **Lint/format:** `npx biome check --write <paths>` before commit. Biome only — NEVER add `biome-ignore` without explicit user approval.
- **Commit (author-pinned):**
  ```bash
  git -c user.email=stanoiloren20@gmail.com -c user.name=lrn131313 commit -m "<msg>"
  ```
  Never `--no-verify`. Run `mcp__gitnexus__detect_changes({scope:"unstaged", repo:"primkron-crm"})` before each commit and note scope.
- **Migration apply (Management API fallback):** source `.env.local` for `$SUPABASE_ACCESS_TOKEN`, then
  ```bash
  set -a && source .env.local && set +a
  Q="$(cat supabase/migrations/<file>.sql)"
  curl -s -X POST "https://api.supabase.com/v1/projects/rlimecnytanppzmgbtlp/database/query" \
    -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" -H "Content-Type: application/json" \
    -d "$(jq -n --arg q "$Q" '{query:$q}')"
  ```

---

## File Structure

**Created:**
- `src/lib/leiConversion.ts` — pure helpers: `LeiRateMode` type, `effectiveLeiRate()`, `leiFromEur()`.
- `src/lib/__tests__/leiConversion.test.ts` — unit tests for the above.
- `src/lib/__tests__/currency.test.ts` — unit tests for `formatPrice` `sourceCurrency` (create if absent; else extend).
- `supabase/migrations/20260614120000_contract_lei_conversion.sql` — 3 columns + CHECK.

**Modified — Part A:**
- `src/integrations/supabase/types.ts` — add 3 columns to `contracts` Row/Insert/Update.
- `src/hooks/useContracts.ts` — `Contract` interface (+3 fields), `CreateContractInput` (+mode/manual), `UpdateContractInput` (+lei_rate_used).
- `src/hooks/useContractMutations.ts` — `createContractRow` insert (+mode/manual); confirm `useContract` SELECT carries the columns.
- `src/features/document-form/schema.ts` — `lei_rate_mode`, `lei_manual_rate`.
- `src/features/document-form/mappers/emptyValues.ts`, `contractToFormValues.ts`, `formValuesToInsert.ts` — thread the 2 fields.
- `src/features/document-form/components/DateTab.tsx` — "Conversie în lei" section.
- `src/components/contracts/document-editor/documentVariablesContext.tsx` — resolver uses chosen rate; expose `leiRate`.
- `src/components/contracts/document-editor/DocumentActions.tsx` — snapshot `lei_rate_used` at generate.

**Modified — Part B:**
- `src/lib/currency.ts` — `formatPrice` gains `sourceCurrency`.
- `src/contexts/CurrencyContext.tsx` — `useCurrencyFormat` threads `sourceCurrency`.
- `src/features/car-form/components/pricing/PricingTab.tsx` — `list_price` label/suffix → EUR.
- `src/components/cars/CarsList.tsx`, `CarsGridView.tsx`, `CarsMobileCards.tsx`, `CarDetailsSheet.tsx` — mark EUR.
- `src/components/cars/detail/CarPricingCard.tsx`, `CarFinancialsTab.tsx` — mark EUR + margin fix.
- `src/components/customers/CarsTab.tsx`, `src/components/sales/detail/SaleInfoTab.tsx` — mark `list_price` EUR.

**Out of scope (flagged, NOT touched):** reports currency-coherence (`useReportData.ts`), full per-field currency v2, sales-domain `sales.sale_price` display (only car `list_price`/contract `sale_price` here). Already-correct hardcoded-EUR sites (`SharedCarPage`, `TestDriveInfoTab`, `GlobalSearch`, `ServiceInfoDetailTab`) are left alone — they don't use the toggle.

---

# PART A — Per-contract lei conversion

## Task 1: `leiConversion.ts` shared helper

**Files:**
- Create: `src/lib/leiConversion.ts`
- Test: `src/lib/__tests__/leiConversion.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
// src/lib/__tests__/leiConversion.test.ts
import { describe, expect, it } from 'vitest';
import { effectiveLeiRate, leiFromEur } from '../leiConversion';

describe('effectiveLeiRate', () => {
  it('returns the raw BNR rate in bnr mode', () => {
    expect(effectiveLeiRate({ mode: 'bnr', bnrRate: 4.9714, manualRate: null })).toBe(4.9714);
  });
  it('applies +1% in bnr_plus1 mode', () => {
    expect(effectiveLeiRate({ mode: 'bnr_plus1', bnrRate: 5, manualRate: null })).toBeCloseTo(5.05, 10);
  });
  it('returns the manual rate in manual mode', () => {
    expect(effectiveLeiRate({ mode: 'manual', bnrRate: 4.97, manualRate: 5.1 })).toBe(5.1);
  });
  it('returns null when the BNR rate is missing (bnr / bnr_plus1)', () => {
    expect(effectiveLeiRate({ mode: 'bnr', bnrRate: null, manualRate: null })).toBeNull();
    expect(effectiveLeiRate({ mode: 'bnr_plus1', bnrRate: null, manualRate: 7 })).toBeNull();
  });
  it('returns null for manual mode without a positive manual rate', () => {
    expect(effectiveLeiRate({ mode: 'manual', bnrRate: 4.97, manualRate: null })).toBeNull();
    expect(effectiveLeiRate({ mode: 'manual', bnrRate: 4.97, manualRate: 0 })).toBeNull();
  });
});

describe('leiFromEur', () => {
  it('rounds to whole lei', () => {
    expect(leiFromEur(31000, 4.9714)).toBe(154113); // Math.round(154113.4)
  });
  it('rounds half up', () => {
    expect(leiFromEur(10, 5.05)).toBe(51); // 50.5 → 51
  });
});
```

- [ ] **Step 2: Run the test, verify it fails**

Run: `npx vitest run src/lib/__tests__/leiConversion.test.ts`
Expected: FAIL — `Cannot find module '../leiConversion'`.

- [ ] **Step 3: Write the implementation**

```ts
// src/lib/leiConversion.ts
/**
 * EUR→RON lei conversion for contracts. Car prices are EUR-canonical;
 * the national form (`cvc_national`) legally requires the lei amount.
 * The rate is chosen per-contract (BNR feed / BNR+1% / manual) and
 * snapshotted into `contracts.lei_rate_used` at "Marchează generat".
 */
export type LeiRateMode = 'bnr' | 'bnr_plus1' | 'manual';

/**
 * Resolve the effective EUR→RON rate for the chosen mode.
 * Returns null when the rate cannot be determined (no BNR feed for
 * bnr/bnr_plus1, or no positive manual rate) — callers then leave the
 * lei chips unresolved rather than emit a wrong legal amount.
 */
export function effectiveLeiRate(params: {
  mode: LeiRateMode;
  bnrRate: number | null;
  manualRate: number | null;
}): number | null {
  switch (params.mode) {
    case 'manual':
      return params.manualRate != null && params.manualRate > 0 ? params.manualRate : null;
    case 'bnr_plus1':
      return params.bnrRate != null ? params.bnrRate * 1.01 : null;
    default:
      return params.bnrRate;
  }
}

/** Whole-lei amount for a EUR value at a given rate (matches the existing Math.round rule). */
export function leiFromEur(eur: number, rate: number): number {
  return Math.round(eur * rate);
}
```

- [ ] **Step 4: Run the test, verify it passes**

Run: `npx vitest run src/lib/__tests__/leiConversion.test.ts`
Expected: PASS (7 tests).

- [ ] **Step 5: Lint + commit**

```bash
npx biome check --write src/lib/leiConversion.ts src/lib/__tests__/leiConversion.test.ts
git add src/lib/leiConversion.ts src/lib/__tests__/leiConversion.test.ts
git -c user.email=stanoiloren20@gmail.com -c user.name=lrn131313 commit -m "feat(currency): leiConversion helper (effectiveLeiRate + leiFromEur)"
```

---

## Task 2: DB migration — 3 columns on `contracts` + generated types

**Files:**
- Create: `supabase/migrations/20260614120000_contract_lei_conversion.sql`
- Modify: `src/integrations/supabase/types.ts` (contracts Row/Insert/Update)

- [ ] **Step 1: Write the migration**

```sql
-- supabase/migrations/20260614120000_contract_lei_conversion.sql
-- Per-contract lei conversion for the national form (cvc_national).
-- Car prices are EUR-canonical; lei = sale_price (EUR) × effective rate.
-- lei_rate_used is the rate snapshotted at "Marchează generat" (audit /
-- stability record — the lei text is already frozen into body_html via
-- freezeChips, so no immutability trigger is needed).
ALTER TABLE public.contracts
  ADD COLUMN IF NOT EXISTS lei_rate_mode TEXT NOT NULL DEFAULT 'bnr',
  ADD COLUMN IF NOT EXISTS lei_manual_rate NUMERIC,
  ADD COLUMN IF NOT EXISTS lei_rate_used NUMERIC;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'contracts_lei_rate_mode_check') THEN
    ALTER TABLE public.contracts
      ADD CONSTRAINT contracts_lei_rate_mode_check
      CHECK (lei_rate_mode IN ('bnr', 'bnr_plus1', 'manual'));
  END IF;
END $$;

COMMENT ON COLUMN public.contracts.lei_rate_mode  IS 'Lei conversion mode (national form): bnr | bnr_plus1 | manual';
COMMENT ON COLUMN public.contracts.lei_manual_rate IS 'Manual EUR→RON rate; used only when lei_rate_mode = manual';
COMMENT ON COLUMN public.contracts.lei_rate_used   IS 'Effective EUR→RON rate snapshotted at generate (audit/stability)';
```

(No new RLS — existing `contracts` policies cover all columns. Migration is additive + idempotent.)

- [ ] **Step 2: Apply via Management API + verify columns**

```bash
set -a && source .env.local && set +a
Q="$(cat supabase/migrations/20260614120000_contract_lei_conversion.sql)"
curl -s -X POST "https://api.supabase.com/v1/projects/rlimecnytanppzmgbtlp/database/query" \
  -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" -H "Content-Type: application/json" \
  -d "$(jq -n --arg q "$Q" '{query:$q}')"
# Verify:
VERIFY="SELECT column_name, data_type, column_default FROM information_schema.columns WHERE table_name='contracts' AND column_name IN ('lei_rate_mode','lei_manual_rate','lei_rate_used') ORDER BY column_name;"
curl -s -X POST "https://api.supabase.com/v1/projects/rlimecnytanppzmgbtlp/database/query" \
  -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" -H "Content-Type: application/json" \
  -d "$(jq -n --arg q "$VERIFY" '{query:$q}')" | jq
```
Expected: 3 rows — `lei_manual_rate` (numeric, null default), `lei_rate_mode` (text, default `'bnr'::text`), `lei_rate_used` (numeric, null default).

- [ ] **Step 3: Add the columns to the generated types**

In `src/integrations/supabase/types.ts`, locate the `contracts` table block (≈ lines 1857–2013). In its `Row:` object add:
```ts
      lei_rate_mode: string
      lei_manual_rate: number | null
      lei_rate_used: number | null
```
In its `Insert:` object add:
```ts
      lei_rate_mode?: string
      lei_manual_rate?: number | null
      lei_rate_used?: number | null
```
In its `Update:` object add:
```ts
      lei_rate_mode?: string
      lei_manual_rate?: number | null
      lei_rate_used?: number | null
```

- [ ] **Step 4: Typecheck**

Run: `npm run typecheck`
Expected: zero errors (the generated types now know the columns; no consumer uses them yet).

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/20260614120000_contract_lei_conversion.sql src/integrations/supabase/types.ts
git -c user.email=stanoiloren20@gmail.com -c user.name=lrn131313 commit -m "feat(currency): contracts lei_rate columns + migration (LIVE on prod)"
```

---

## Task 3: App-level contract types + create-insert pass-through

**Files:**
- Modify: `src/hooks/useContracts.ts:27` (Contract), `:256` (CreateContractInput), `:294` (UpdateContractInput)
- Modify: `src/hooks/useContractMutations.ts:96` (createContractRow insert)

- [ ] **Step 1: Extend the `Contract` interface**

In `src/hooks/useContracts.ts`, inside `export interface Contract {` (after `assigned_agent_id` / `contract_data`, before the editor payload block ~line 54), add:
```ts
  /** Lei conversion (national form). Mode + optional manual rate set in the
   *  form; `lei_rate_used` snapshotted at generate. */
  lei_rate_mode: string | null;
  lei_manual_rate: number | null;
  lei_rate_used: number | null;
```

- [ ] **Step 2: Extend the input types**

In `CreateContractInput` (≈ line 256), add (after `payment_method?`):
```ts
  lei_rate_mode?: 'bnr' | 'bnr_plus1' | 'manual';
  lei_manual_rate?: number | null;
```
In `UpdateContractInput` (≈ line 294), add an explicit field (mode/manual are inherited via `Partial<Omit<CreateContractInput,…>>`):
```ts
  lei_rate_used?: number | null;
```

- [ ] **Step 3: Pass the fields into the create insert**

In `src/hooks/useContractMutations.ts`, in `createContractRow`'s `.insert({ … })` (≈ lines 96–121), add after `payment_method`:
```ts
      lei_rate_mode: input.lei_rate_mode ?? 'bnr',
      lei_manual_rate: input.lei_manual_rate ?? null,
```

- [ ] **Step 4: Confirm the single-contract SELECT carries the columns**

The editor + form read these off the loaded `Contract`. Find the `useContract` (single) query in `src/hooks/useContracts.ts` and inspect its `.select(...)`:
- If it uses `.select('*')` (or `*` with joins) → nothing to do.
- If it uses an explicit column list → append `lei_rate_mode, lei_manual_rate, lei_rate_used` to the contracts columns.

Run to locate: `grep -n "\.select(" src/hooks/useContracts.ts`

- [ ] **Step 5: Typecheck**

Run: `npm run typecheck`
Expected: zero errors.

- [ ] **Step 6: Commit**

```bash
git add src/hooks/useContracts.ts src/hooks/useContractMutations.ts
git -c user.email=stanoiloren20@gmail.com -c user.name=lrn131313 commit -m "feat(currency): contract types + create-insert carry lei_rate fields"
```

---

## Task 4: Document-form schema + mappers

**Files:**
- Modify: `src/features/document-form/schema.ts`
- Modify: `src/features/document-form/mappers/emptyValues.ts`
- Modify: `src/features/document-form/mappers/contractToFormValues.ts`
- Modify: `src/features/document-form/mappers/formValuesToInsert.ts`

- [ ] **Step 1: Add the fields to the Zod schema**

In `src/features/document-form/schema.ts`, inside the `z.object({ … })` after `payment_method` / `signed_date` (≈ line 33), add:
```ts
    // Lei conversion (national form only — UI gated on cvc_national)
    lei_rate_mode: z.enum(['bnr', 'bnr_plus1', 'manual']).optional(),
    lei_manual_rate: z.coerce.number().min(0).optional(),
```

- [ ] **Step 2: Default in `emptyValues`**

In `emptyValues.ts`, in the returned object (after `payment_method`), add:
```ts
    lei_rate_mode: 'bnr',
    lei_manual_rate: undefined,
```

- [ ] **Step 3: Hydrate in `contractToFormValues`**

In `contractToFormValues.ts`, in the returned object (after `payment_method`), add:
```ts
    lei_rate_mode: (contract.lei_rate_mode as 'bnr' | 'bnr_plus1' | 'manual' | null) ?? 'bnr',
    lei_manual_rate: contract.lei_manual_rate ?? undefined,
```

- [ ] **Step 4: Persist in `formValuesToInsert`**

In `formValuesToInsert.ts`, in the `out` object literal (after `payment_method`), add:
```ts
    lei_rate_mode: data.lei_rate_mode ?? 'bnr',
    lei_manual_rate: data.lei_manual_rate ?? undefined,
```
(`formValuesToUpdate` reuses `formValuesToInsert`, so the update path inherits these automatically.)

- [ ] **Step 5: Typecheck + existing form tests**

Run: `npm run typecheck`
Expected: zero errors.
Run: `npx vitest run src/features/document-form`
Expected: existing tests still pass (if any exist; otherwise no matching files is fine).

- [ ] **Step 6: Commit**

```bash
git add src/features/document-form/schema.ts src/features/document-form/mappers/emptyValues.ts src/features/document-form/mappers/contractToFormValues.ts src/features/document-form/mappers/formValuesToInsert.ts
git -c user.email=stanoiloren20@gmail.com -c user.name=lrn131313 commit -m "feat(currency): document-form schema + mappers carry lei_rate_mode/lei_manual_rate"
```

---

## Task 5: "Conversie în lei" section in DateTab

**Files:**
- Modify: `src/features/document-form/components/DateTab.tsx`

- [ ] **Step 1: Add imports**

At the top of `DateTab.tsx`, add (merge with existing imports — `useMemo` from react, `RadioGroup`, `Label`, `useBnrRate`, helper):
```ts
import { useMemo } from 'react';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Label } from '@/components/ui/label';
import { useBnrRate } from '@/hooks/useBnrRate';
import { effectiveLeiRate, leiFromEur, type LeiRateMode } from '@/lib/leiConversion';
```

- [ ] **Step 2: Add watches + computed preview (inside the component, after the existing `useWatch` block ~line 37)**

```ts
  const salePrice = useWatch({ control: form.control, name: 'sale_price' });
  const leiRateMode = useWatch({ control: form.control, name: 'lei_rate_mode' });
  const leiManualRate = useWatch({ control: form.control, name: 'lei_manual_rate' });
  const showConversion = documentType === 'cvc_national';
  const { data: bnr } = useBnrRate(showConversion);

  const conversionPreview = useMemo(() => {
    if (!showConversion || salePrice == null) return null;
    const rate = effectiveLeiRate({
      mode: (leiRateMode ?? 'bnr') as LeiRateMode,
      bnrRate: bnr?.rate ?? null,
      manualRate: leiManualRate ?? null,
    });
    if (rate == null) return null;
    return { rate, lei: leiFromEur(salePrice, rate) };
  }, [showConversion, salePrice, leiRateMode, leiManualRate, bnr]);
```

- [ ] **Step 3: Render the section (place it inside the `showFinancial` block, after the `payment_method` FormField, before that block closes ~line 163)**

```tsx
        {showConversion && (
          <div className="flex flex-col gap-3 rounded-lg border border-border bg-muted/30 p-4">
            <h4 className="text-sm font-semibold">Conversie în lei</h4>
            <FormField
              control={form.control}
              name="lei_rate_mode"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Curs de conversie</FormLabel>
                  <FormControl>
                    <RadioGroup
                      value={field.value ?? 'bnr'}
                      onValueChange={field.onChange}
                      className="flex flex-col gap-2"
                    >
                      <div className="flex items-center gap-2">
                        <RadioGroupItem value="bnr" id="lei-mode-bnr" />
                        <Label htmlFor="lei-mode-bnr" className="font-normal">
                          Curs BNR{bnr?.rate != null ? ` (${bnr.rate.toFixed(4)} lei/€)` : ''}
                        </Label>
                      </div>
                      <div className="flex items-center gap-2">
                        <RadioGroupItem value="bnr_plus1" id="lei-mode-plus1" />
                        <Label htmlFor="lei-mode-plus1" className="font-normal">
                          Curs BNR +1%{bnr?.rate != null ? ` (${(bnr.rate * 1.01).toFixed(4)} lei/€)` : ''}
                        </Label>
                      </div>
                      <div className="flex items-center gap-2">
                        <RadioGroupItem value="manual" id="lei-mode-manual" />
                        <Label htmlFor="lei-mode-manual" className="font-normal">
                          Curs manual
                        </Label>
                      </div>
                    </RadioGroup>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            {leiRateMode === 'manual' && (
              <FormField
                control={form.control}
                name="lei_manual_rate"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Curs manual (lei/€)</FormLabel>
                    <div className="relative">
                      <FormControl>
                        <Input
                          {...field}
                          type="number"
                          min={0}
                          step={0.0001}
                          className="pr-16 h-8 text-sm"
                          value={field.value ?? ''}
                          onChange={(e) => field.onChange(e.target.value ? Number(e.target.value) : null)}
                        />
                      </FormControl>
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground/70 pointer-events-none select-none">
                        lei/€
                      </span>
                    </div>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
            {conversionPreview ? (
              <p className="text-sm text-muted-foreground">
                {new Intl.NumberFormat('ro-RO').format(salePrice ?? 0)} € ={' '}
                <span className="font-semibold text-foreground">
                  {new Intl.NumberFormat('ro-RO').format(conversionPreview.lei)} lei
                </span>{' '}
                (curs {conversionPreview.rate.toFixed(4)})
              </p>
            ) : (
              <p className="text-sm text-muted-foreground">
                Cursul BNR nu este disponibil — introdu un curs manual.
              </p>
            )}
          </div>
        )}
```

- [ ] **Step 4: Typecheck + lint**

Run: `npm run typecheck`
Expected: zero errors.
Run: `npx biome check --write src/features/document-form/components/DateTab.tsx`

- [ ] **Step 5: Browser verify (dev server on :8080)**

Start dev (`npm run dev` if not running). Navigate to a new `cvc_national` document (e.g. from a car → "Creează document" → national form). In the Date step:
- The "Conversie în lei" section appears (and does NOT appear for `oferta`/`cvc_cadru`).
- Selecting Curs BNR / BNR +1% / manual updates the live "X € = Y lei" preview.
- Manual mode reveals the manual-rate input.
- Zero console errors (Brave DevTools MCP: `list_console_messages`).

- [ ] **Step 6: Commit**

```bash
git add src/features/document-form/components/DateTab.tsx
git -c user.email=stanoiloren20@gmail.com -c user.name=lrn131313 commit -m "feat(currency): Conversie în lei section in contract Date step (cvc_national)"
```

---

## Task 6: Resolver uses the chosen rate + expose `leiRate`

**Files:**
- Modify: `src/components/contracts/document-editor/documentVariablesContext.tsx`

- [ ] **Step 1: Add imports + helper**

At the top, add:
```ts
import { effectiveLeiRate, leiFromEur, type LeiRateMode } from '@/lib/leiConversion';
```
Below `formatNumberRo` (≈ line 58), add:
```ts
/** The effective EUR→RON rate for a contract: the frozen snapshot once it
 *  leaves draft, otherwise computed live from the chosen mode + BNR feed. */
function computeContractLeiRate(contract: Contract, bnr: BnrRate | null): number | null {
  if (contract.status !== 'draft' && contract.lei_rate_used != null) {
    return contract.lei_rate_used;
  }
  const mode = (contract.lei_rate_mode ?? 'bnr') as LeiRateMode;
  return effectiveLeiRate({ mode, bnrRate: bnr?.rate ?? null, manualRate: contract.lei_manual_rate ?? null });
}

function leiRateLabel(mode: LeiRateMode, date: string | null | undefined): string {
  const d = formatDateRo(date);
  if (mode === 'manual') return 'curs manual';
  if (mode === 'bnr_plus1') return d ? `BNR +1% ${d}` : 'BNR +1%';
  return d ? `BNR ${d}` : 'BNR';
}
```

- [ ] **Step 2: Add `leiRate` to the API + the loading fallback**

In `DocumentVariablesAPI` (≈ line 22), add:
```ts
  /** Effective EUR→RON rate for the lei chips (null when unresolved). */
  leiRate: number | null;
```
In `useDocumentVariables`'s null fallback (≈ line 566), change the returned object to:
```ts
    return { resolve: () => null, catalog: [], leiRate: null };
```

- [ ] **Step 3: Thread `leiRate` into `buildResolver` + replace the lei cases**

Change `buildResolver`'s signature (≈ line 90) to accept the rate:
```ts
function buildResolver(
  contract: Contract,
  side: DocumentVariablesSideData | null,
  bnr: BnrRate | null,
  leiRate: number | null
): (table: string, field: string) => string | null {
```
Replace the three lei cases (≈ lines 262–273) with:
```ts
      case 'sale.bnr_rate': {
        if (leiRate == null) return null;
        const mode = (contract.lei_rate_mode ?? 'bnr') as LeiRateMode;
        return `${leiRate.toFixed(4)} lei/€ (${leiRateLabel(mode, bnr?.date)})`;
      }
      case 'sale.price_lei': {
        if (leiRate == null || contract.sale_price == null) return null;
        return `${new Intl.NumberFormat('ro-RO').format(leiFromEur(contract.sale_price, leiRate))} lei`;
      }
      case 'sale.price_lei_words': {
        if (leiRate == null || contract.sale_price == null) return null;
        return `${numberToWordsRo(contract.sale_price * leiRate)} lei`;
      }
```

- [ ] **Step 4: Compute + expose `leiRate` in the provider**

In `DocumentVariablesProvider`'s `useMemo` (≈ lines 554–557), change to:
```ts
  const value = useMemo<DocumentVariablesAPI>(() => {
    const leiRate = computeContractLeiRate(contract, bnr ?? null);
    const resolver = buildResolver(contract, sideData ?? null, bnr ?? null, leiRate);
    return { resolve: resolver, catalog: CHIP_CATALOG, leiRate };
  }, [contract, sideData, bnr]);
```

- [ ] **Step 5: Typecheck + lint**

Run: `npm run typecheck`
Expected: zero errors.
Run: `npx biome check --write src/components/contracts/document-editor/documentVariablesContext.tsx`

(Behavior is verified end-to-end by the PDF render test in Task 8 — the resolver is internal and not separately unit-tested.)

- [ ] **Step 6: Commit**

```bash
git add src/components/contracts/document-editor/documentVariablesContext.tsx
git -c user.email=stanoiloren20@gmail.com -c user.name=lrn131313 commit -m "feat(currency): lei chips resolve via chosen per-contract rate; expose leiRate"
```

---

## Task 7: Snapshot `lei_rate_used` at "Marchează generat"

**Files:**
- Modify: `src/components/contracts/document-editor/DocumentActions.tsx`

- [ ] **Step 1: Persist the rate alongside the status flip**

In `handleGenerate` (≈ lines 124–128), replace the `updateContract.mutateAsync` call with:
```ts
      await updateContract.mutateAsync({
        id: contract.id,
        status: 'generated',
        expected_status: contract.status,
        ...(contract.document_type === 'cvc_national' && variables.leiRate != null
          ? { lei_rate_used: variables.leiRate }
          : {}),
      });
```
(`variables` is already `useDocumentVariables()` at line 87. `variables.leiRate` reflects the live effective rate while the contract is still `draft`, so this snapshots exactly what `freezeChips` baked into `body_html`. `useUpdateContract` spreads unknown fields into the UPDATE payload, so `lei_rate_used` is written.)

- [ ] **Step 2: Typecheck + lint**

Run: `npm run typecheck`
Expected: zero errors (`lei_rate_used` is now on `UpdateContractInput`).
Run: `npx biome check --write src/components/contracts/document-editor/DocumentActions.tsx`

- [ ] **Step 3: Browser verify the freeze + snapshot**

On a `cvc_national` draft with a sale price and a chosen rate mode: insert the `Preț în lei` / `Curs BNR` chips in the body (if not already in the template), click "Marchează generat". Confirm:
- The lei chips show the correct frozen value.
- Query the row to confirm the snapshot:
  ```bash
  set -a && source .env.local && set +a
  Q="SELECT id, document_type, lei_rate_mode, lei_manual_rate, lei_rate_used, sale_price FROM contracts WHERE document_type='cvc_national' ORDER BY updated_at DESC LIMIT 3;"
  curl -s -X POST "https://api.supabase.com/v1/projects/rlimecnytanppzmgbtlp/database/query" \
    -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" -H "Content-Type: application/json" \
    -d "$(jq -n --arg q "$Q" '{query:$q}')" | jq
  ```
  Expected: the just-generated row has `lei_rate_used` populated (= BNR or BNR×1.01 or manual, per mode).

- [ ] **Step 4: Commit**

```bash
git add src/components/contracts/document-editor/DocumentActions.tsx
git -c user.email=stanoiloren20@gmail.com -c user.name=lrn131313 commit -m "feat(currency): snapshot lei_rate_used at Marchează generat (cvc_national)"
```

---

## Task 8: PDF render test — cvc_national lei (verification, no deploy)

**Files:**
- (Temp script, removed after — keep the tree clean.)

- [ ] **Step 1: Write a temp render script inside the repo (so node_modules resolves)**

Create `scripts/_tmp_lei_pdf.ts`:
```ts
import { generateHTML } from '@tiptap/html';
import { buildEditorExtensions } from '../src/components/contracts/document-editor/editorExtensions';
import { effectiveLeiRate, leiFromEur } from '../src/lib/leiConversion';

// Sanity: a 31.000 € car at BNR 4.9714 and BNR+1%
const rateBnr = effectiveLeiRate({ mode: 'bnr', bnrRate: 4.9714, manualRate: null });
const ratePlus = effectiveLeiRate({ mode: 'bnr_plus1', bnrRate: 4.9714, manualRate: null });
const rateManual = effectiveLeiRate({ mode: 'manual', bnrRate: 4.9714, manualRate: 5.05 });
console.log('BNR   31000€ =', leiFromEur(31000, rateBnr!), 'lei (rate', rateBnr, ')');
console.log('+1%   31000€ =', leiFromEur(31000, ratePlus!), 'lei (rate', ratePlus, ')');
console.log('man   31000€ =', leiFromEur(31000, rateManual!), 'lei (rate', rateManual, ')');
// Confirm the editor extension set still serialises (used by the real PDF path)
void buildEditorExtensions();
console.log('buildEditorExtensions OK');
```

- [ ] **Step 2: Run it**

Run: `npx tsx scripts/_tmp_lei_pdf.ts`
Expected: three lines with sensible whole-lei amounts (BNR ≈ 154113, +1% ≈ 155654, manual = 156550) and `buildEditorExtensions OK`. The amounts must match `Math.round(31000 × rate)`.

- [ ] **Step 3: Remove the temp script**

Run: `rm -f scripts/_tmp_lei_pdf.ts && git status --short`
Expected: clean tree (no `_tmp_` file).

(Optional deeper check: a full `renderBodyHtmlDocument` → `renderHtmlToPdf` of a real generated `cvc_national` is covered by the browser verify in Task 7 + the production PDF path; this task only locks the numeric conversion.)

- [ ] **Step 4: No commit** (verification only; nothing changed).

---

# PART B — Inventory EUR-correct (targeted)

## Task 9: `formatPrice` gains `sourceCurrency`

**Files:**
- Modify: `src/lib/currency.ts`
- Test: `src/lib/__tests__/currency.test.ts` (create or extend)

- [ ] **Step 1: Write the failing test**

```ts
// src/lib/__tests__/currency.test.ts
import { describe, expect, it } from 'vitest';
import { formatPrice } from '../currency';

const eur = (n: number) =>
  new Intl.NumberFormat('ro-RO', { style: 'currency', currency: 'EUR', minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(n);
const ron = (n: number) =>
  new Intl.NumberFormat('ro-RO', { style: 'currency', currency: 'RON', minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(n);

describe('formatPrice sourceCurrency', () => {
  it('defaults to RON source (backward compatible)', () => {
    expect(formatPrice(1000)).toBe(ron(1000));
  });
  it('EUR source in EUR target → no conversion', () => {
    expect(formatPrice(15500, { sourceCurrency: 'EUR', currency: 'EUR' })).toBe(eur(15500));
  });
  it('EUR source → RON target multiplies by rate', () => {
    expect(formatPrice(15500, { sourceCurrency: 'EUR', currency: 'RON', exchangeRate: 5 })).toBe(ron(77500));
  });
  it('RON source → EUR target divides by rate (legacy toggle behaviour)', () => {
    expect(formatPrice(77500, { sourceCurrency: 'RON', currency: 'EUR', exchangeRate: 5 })).toBe(eur(15500));
  });
  it('returns — when conversion is needed but no rate is available', () => {
    expect(formatPrice(15500, { sourceCurrency: 'EUR', currency: 'RON' })).toBe('—');
  });
});
```

- [ ] **Step 2: Run, verify it fails**

Run: `npx vitest run src/lib/__tests__/currency.test.ts`
Expected: FAIL — the EUR→RON case returns `'—'` or wrong value (no `sourceCurrency` yet).

- [ ] **Step 3: Update `formatPrice`**

Replace the function (lines 6–38) with:
```ts
export function formatPrice(
  value: number | null | undefined,
  options?: {
    sourceCurrency?: 'RON' | 'EUR';
    currency?: 'RON' | 'EUR';
    exchangeRate?: number;
    decimals?: number;
    showSymbol?: boolean;
  }
): string {
  if (value == null || value === 0) return '—';

  const {
    sourceCurrency = 'RON',
    currency = 'RON',
    exchangeRate,
    decimals = 0,
    showSymbol = true,
  } = options || {};

  let displayValue = value;
  if (sourceCurrency !== currency) {
    if (!exchangeRate || exchangeRate <= 0) return '—';
    displayValue =
      sourceCurrency === 'RON' && currency === 'EUR'
        ? value / exchangeRate // RON → EUR
        : value * exchangeRate; // EUR → RON
  }

  if (!showSymbol) {
    return new Intl.NumberFormat('ro-RO', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(displayValue);
  }

  return new Intl.NumberFormat('ro-RO', {
    style: 'currency',
    currency,
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(displayValue);
}
```
(First param renamed `ronValue` → `value`; all callers pass positionally so this is safe. Defaults preserve every existing behaviour.)

- [ ] **Step 4: Run, verify it passes + run the full suite**

Run: `npx vitest run src/lib/__tests__/currency.test.ts`
Expected: PASS (5 tests).
Run: `npx vitest run`
Expected: all green (no regression from the param rename).

- [ ] **Step 5: Lint + commit**

```bash
npx biome check --write src/lib/currency.ts src/lib/__tests__/currency.test.ts
git add src/lib/currency.ts src/lib/__tests__/currency.test.ts
git -c user.email=stanoiloren20@gmail.com -c user.name=lrn131313 commit -m "feat(currency): formatPrice sourceCurrency param (EUR↔RON correct)"
```

---

## Task 10: `useCurrencyFormat` threads `sourceCurrency`

**Files:**
- Modify: `src/contexts/CurrencyContext.tsx` (≈ lines 118–123)

- [ ] **Step 1: Add the optional 3rd argument**

Replace `useCurrencyFormat`:
```ts
export function useCurrencyFormat() {
  const { currency, exchangeRate } = useCurrency();
  return (
    value: number | null | undefined,
    decimals?: number,
    sourceCurrency: 'RON' | 'EUR' = 'RON'
  ) => {
    return formatPrice(value, { sourceCurrency, currency, exchangeRate, decimals });
  };
}
```
(3rd param defaults `'RON'` → every existing `fmt(x)` / `fmt(x, d)` call is unchanged.)

- [ ] **Step 2: Typecheck**

Run: `npm run typecheck`
Expected: zero errors.

- [ ] **Step 3: Commit**

```bash
git add src/contexts/CurrencyContext.tsx
git -c user.email=stanoiloren20@gmail.com -c user.name=lrn131313 commit -m "feat(currency): useCurrencyFormat accepts sourceCurrency (default RON)"
```

---

## Task 11: Car form `list_price` → EUR label + suffix

**Files:**
- Modify: `src/features/car-form/components/pricing/PricingTab.tsx` (list_price field ≈ lines 381–408)

- [ ] **Step 1: Flip the label**

Change the `list_price` `FormLabel` (≈ line 386) from:
```tsx
      <FormLabel className="text-xs text-primary font-semibold">Preț Vânzare</FormLabel>
```
to:
```tsx
      <FormLabel className="text-xs text-primary font-semibold">Preț Vânzare (EUR)</FormLabel>
```

- [ ] **Step 2: Flip the suffix**

Change the suffix span (≈ line 402) text from `RON` to `EUR`:
```tsx
        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground/70 pointer-events-none select-none">
          EUR
        </span>
```
(Leave `price_ron`'s "Preț Achiziție (RON)" label + RON suffix untouched.)

- [ ] **Step 3: Typecheck + browser verify**

Run: `npm run typecheck`
Open the car edit form → Pricing tab: "Preț Vânzare (EUR)" with EUR suffix; "Preț Achiziție (RON)" unchanged. Zero console errors.

- [ ] **Step 4: Commit**

```bash
git add src/features/car-form/components/pricing/PricingTab.tsx
git -c user.email=stanoiloren20@gmail.com -c user.name=lrn131313 commit -m "fix(currency): car form list_price labelled/suffixed EUR"
```

---

## Task 12: Mark EUR display call sites

**Files (each: change the `list_price` display from `fmt(x)` → `fmt(x, undefined, 'EUR')`):**
- `src/components/cars/CarsList.tsx:381`
- `src/components/cars/CarsGridView.tsx:388`
- `src/components/cars/CarsMobileCards.tsx:128`
- `src/components/cars/CarDetailsSheet.tsx:276`
- `src/components/cars/detail/CarPricingCard.tsx:33`
- `src/components/cars/detail/CarFinancialsTab.tsx:265` (Preț Vânzare = list_price) **and** the `fmt(car.msrp)` in the same MSRP card (msrp is a EUR sticker price shown beside list_price)
- `src/components/customers/CarsTab.tsx:311`
- `src/components/sales/detail/SaleInfoTab.tsx:157` (`sale.car.list_price`)

- [ ] **Step 1: Edit each call site**

Pattern — for a plain display:
```tsx
{fmt(car.list_price)}            →   {fmt(car.list_price, undefined, 'EUR')}
```
For `CarFinancialsTab` MSRP card, mark both:
```tsx
<DetailRow label="MSRP" value={fmt(car.msrp, undefined, 'EUR')} />
<DetailRow label="Preț Vânzare" value={fmt(car.list_price, undefined, 'EUR')} />
```
For `SaleInfoTab`:
```tsx
value: sale.car?.list_price != null ? fmt(sale.car.list_price, undefined, 'EUR') : null,
```
(`CarPricingCard:33` is also covered by Task 13 — apply the EUR mark there as part of this task; the margin computation is Task 13.)

- [ ] **Step 2: Sanity grep for any missed hook-based `list_price` display**

Run: `grep -rn "fmt(.*list_price\|useCurrencyFormat" src/components/cars src/components/customers src/components/sales`
Confirm every `fmt(...list_price...)` that uses the toggle-aware `fmt` now passes `'EUR'`. (Hardcoded-EUR sites — SharedCarPage, TestDriveInfoTab, GlobalSearch, ServiceInfoDetailTab — are intentionally NOT changed; they don't use `fmt`.)

- [ ] **Step 3: Typecheck + browser verify under both toggle states**

Run: `npm run typecheck`
On the inventory list + a car detail: with the currency toggle on **EUR**, the sale price shows the genuine EUR value (e.g. €15.500). Toggle to **RON** → it shows ≈ 77.500 RON (× BNR), NOT 15.500 RON. `price_ron` / costs still read as RON in both states. Zero console errors.

- [ ] **Step 4: Commit**

```bash
git add src/components/cars src/components/customers/CarsTab.tsx src/components/sales/detail/SaleInfoTab.tsx
git -c user.email=stanoiloren20@gmail.com -c user.name=lrn131313 commit -m "fix(currency): mark list_price/msrp display call sites as EUR source"
```

---

## Task 13: Margin EUR→RON fix

**Files:**
- Modify: `src/components/cars/detail/CarPricingCard.tsx` (≈ lines 15–20, 33)
- Modify: `src/components/cars/CarDetailsSheet.tsx` (≈ line 155)

- [ ] **Step 1: CarPricingCard — convert list_price to RON before subtracting**

Add the rate from context (merge import with the existing `useCurrencyFormat` import — both live in `@/contexts/CurrencyContext`):
```ts
import { useCurrency, useCurrencyFormat } from '@/contexts/CurrencyContext';
```
Replace the margin block (≈ lines 15–20):
```ts
  const fmt = useCurrencyFormat();
  const { exchangeRate } = useCurrency();
  const listPrice = car.list_price; // EUR
  const totalCost = car.total_cost; // RON
  const listPriceRon =
    listPrice != null && exchangeRate > 0 ? listPrice * exchangeRate : null;
  const margin =
    listPriceRon != null && totalCost != null ? listPriceRon - totalCost : null;
  const marginPct =
    margin != null && totalCost && totalCost > 0 ? (margin / totalCost) * 100 : null;
```
Mark the list_price display as EUR (≈ line 33):
```tsx
        <span className="text-sm font-bold">{listPrice != null ? fmt(listPrice, undefined, 'EUR') : '—'}</span>
```
`total_cost` (line ~37) and `margin` (line ~53) stay `fmt(...)` (RON default) — margin is now genuinely RON.

- [ ] **Step 2: CarDetailsSheet — fix `potentialProfit`**

Add `useCurrency` (merge with the existing currency import). Replace the `potentialProfit` line (≈ 155):
```ts
  const { exchangeRate } = useCurrency();
  const listPriceRon =
    car.list_price != null && exchangeRate > 0 ? car.list_price * exchangeRate : null;
  const potentialProfit = listPriceRon != null ? listPriceRon - (car.total_cost || 0) : null;
```
Mark the list_price display (≈ line 276) as EUR:
```tsx
            <p className="text-lg font-semibold">{fmt(car.list_price, undefined, 'EUR')}</p>
```
Find where `potentialProfit` is displayed and keep it as `fmt(potentialProfit)` (RON default — it's now a RON figure). If a guard like `potentialProfit > 0` exists, ensure it null-checks (`potentialProfit != null && potentialProfit >= 0`).

- [ ] **Step 3: Typecheck + lint**

Run: `npm run typecheck`
Run: `npx biome check --write src/components/cars/detail/CarPricingCard.tsx src/components/cars/CarDetailsSheet.tsx`

- [ ] **Step 4: Browser verify the margin**

On a car with `list_price` (EUR) and `total_cost` (RON): the "Marjă Potențială" is now `list_price×rate − total_cost` in RON, and the % is sensible (not a wild mixed-currency number). Toggle EUR/RON — the margin label converts consistently with the other RON figures. Zero console errors.

- [ ] **Step 5: Commit**

```bash
git add src/components/cars/detail/CarPricingCard.tsx src/components/cars/CarDetailsSheet.tsx
git -c user.email=stanoiloren20@gmail.com -c user.name=lrn131313 commit -m "fix(currency): margin converts list_price EUR→RON before subtracting cost"
```

---

## Task 14: Full verification

- [ ] **Step 1: Typecheck**

Run: `npm run typecheck`
Expected: zero errors.

- [ ] **Step 2: Full test suite**

Run: `npx vitest run`
Expected: all green; quote the summary line (should be prior count + the new lei/currency tests).

- [ ] **Step 3: Biome**

Run: `npx biome check src/`
Expected: no diagnostics (or run `--write` then re-check).

- [ ] **Step 4: gitnexus scope before any final commit**

Run `mcp__gitnexus__detect_changes({scope:"compare", base_ref:"main", repo:"primkron-crm"})` — confirm the changed surface matches Parts A+B and nothing unexpected leaked in. Note the result.

- [ ] **Step 5: Live browser sweep (Brave DevTools MCP, :8080)** — zero console errors on each:
  - cvc_national Date step: conversion section, 3 modes, manual input, live preview.
  - Generate a cvc_national → lei chips frozen; DB `lei_rate_used` populated.
  - Inventory list + car detail: EUR price correct under both toggle states; margin sane.
  - Car form Pricing: "Preț Vânzare (EUR)".

- [ ] **Step 6: Push the branch**

```bash
git push -u origin feat/car-price-currency
```
(Do NOT merge to main — that needs the user's explicit "DA", same as editor-pagination. Open a PR + let CI gate, then user decides.)

---

## Self-Review (completed during planning)

**Spec coverage:**
- Part A schema (`lei_rate_mode`/`lei_manual_rate`/`lei_rate_used`) → Task 2. ✅
- DateTab "Conversie în lei" (radio BNR/+1%/manual + manual input + live preview, gated cvc_national) → Task 5. ✅
- Chip updates (`sale.price_lei`/`price_lei_words`/`bnr_rate` use chosen/snapshotted rate) → Task 6. ✅
- Freeze-at-generate snapshot → Task 7 (note: lei is also baked into body_html by the existing `freezeChips`; `lei_rate_used` is the explicit rate record). ✅
- Shared `leiConversion.ts` helper → Task 1. ✅
- Part B `formatPrice` `sourceCurrency` + `useCurrencyFormat` thread → Tasks 9–10. ✅
- PricingTab EUR label/suffix → Task 11. ✅
- EUR call sites → Task 12 (8 sites; spec named 6, exploration found 2 more — included). ✅
- Margin EUR→RON → Task 13 (CarPricingCard + CarDetailsSheet). ✅
- Tests (unit + render + browser) → Tasks 1, 8, 9, 14. ✅

**Open items resolved (were in the spec):**
1. Auto-pickup — confirmed `car.list_price`(EUR) → `?salePrice=` → form `sale_price`; **no change needed**.
2. Doc types rendering lei — **only `cvc_national`**; conversion UI + snapshot both gated to it.
3. Rounding — **whole lei** (`Math.round`), preserved in `leiFromEur`.

**Design decisions (vs spec):**
- **No immutability trigger** for `lei_rate_used` (spec said "immutable like frozen chips"): the lei *text* is already frozen into `body_html` by `freezeChips`, and a hard trigger would conflict with revert-to-draft → re-generate. Instead the resolver only reads the snapshot when `status !== 'draft'`, and re-generate overwrites it. Equivalent immutability for the user, simpler + no revert conflict.

**Type/name consistency:** `LeiRateMode`, `effectiveLeiRate`, `leiFromEur` used identically across Tasks 1, 5, 6, 8. `sourceCurrency` param name identical across Tasks 9, 10, 12, 13. No placeholders.

**Independence:** Part A and Part B share nothing at runtime — Part B can be implemented/committed without Part A and vice versa. Each task produces a typechecking, test-green increment.
