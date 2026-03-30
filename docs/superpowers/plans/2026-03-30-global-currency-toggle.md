# Global RON/EUR Currency Toggle — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add a global RON/EUR display toggle — EUR is view-only, all data stays in RON.
**Architecture:** CurrencyContext + useCurrency hook + formatPrice utility + BNR edge function + Header toggle
**Tech Stack:** React 18, Supabase, shadcn/ui, TypeScript

---

## Scope Summary

- **53 files** currently contain `formatCurrency`, `formatEur`, `price_eur`, or `exchange_rate` references
- All prices in DB are stored in RON (except invoices which have their own `currency` column)
- Reports module already has a local RON/EUR toggle (`ReportsIndex.tsx:108`) — this becomes global
- 7 report sub-components import `{ Currency, formatCurrency }` from ReportsIndex — all will switch to the shared utility
- Car forms currently have `price_eur` + `exchange_rate` fields with auto-calc watchers — these get removed
- Service orders have their own `exchange_rate` column per order — keep as-is (service-specific)
- PDF/document templates hardcode EUR prices for contracts — keep EUR in CVC/Oferta templates (legal requirement)

---

## Task 1: Create currency utilities

**Create:** `src/lib/currency.ts`

### What to build

`formatPrice(value, currency, exchangeRate)` function:
- Params: `value: number | null | undefined`, `currency: 'RON' | 'EUR'` (default `'RON'`), `exchangeRate: number` (default `4.97`)
- Null/undefined → return `'—'`
- If `currency === 'EUR'`: divide value by exchangeRate (values are stored in RON, display in EUR)
- Use `Intl.NumberFormat('ro-RO', { style: 'currency', currency, minimumFractionDigits: 0, maximumFractionDigits: 0 })`
- Export `type Currency = 'RON' | 'EUR'`
- Export `const DEFAULT_EXCHANGE_RATE = 4.97`
- Export `const EXCHANGE_RATE_CACHE_KEY = 'crm-exchange-rate'`
- Export `const CURRENCY_STORAGE_KEY = 'crm-currency'`
- Export `const CACHE_TTL_MS = 24 * 60 * 60 * 1000` (24h)

Also add a `formatCompactPrice(value, currency, exchangeRate)` for KPI cards — same logic but uses `k`/`M` suffixes like the existing `formatRevenue` in `StatsCards.tsx:240-243`.

**Reference patterns:**
- `CarDetailPage.tsx:148-156` — local `formatCurrency` with `Intl.NumberFormat`
- `CarDetailsSheet.tsx:69-77` — same pattern, RON-only
- `ReportsIndex.tsx:34-43` — multiplies by hardcoded 5.0 rate (wrong direction, fix: division)
- `StatsCards.tsx:240-243` — `formatRevenue` with k/M suffixes

**Verification:** `npx tsc --noEmit` — no imports needed yet, just export checks.

---

## Task 2: Create CurrencyContext + useCurrency hook

**Create:** `src/contexts/CurrencyContext.tsx`

### What to build

Provider + context following the same pattern as `CompareContext.tsx` (existing context in `src/contexts/`):

**State:**
- `currency: Currency` — `'RON'` | `'EUR'`, persisted to `localStorage` key `crm-currency`
- `exchangeRate: number` — cached in `localStorage` key `crm-exchange-rate` with JSON `{ rate, fetchedAt }`
- `isLoading: boolean` — true while fetching rate
- `toggleCurrency()` — switches between RON/EUR, dispatches `CustomEvent('currency-changed')`
- `setCurrency(c: Currency)` — set directly

**Fetch logic on mount:**
1. Read cached rate from localStorage
2. If cache exists and `Date.now() - fetchedAt < CACHE_TTL_MS` → use cached rate
3. Otherwise → call Supabase Edge Function `fetch-bnr-rate`
4. On success → store `{ rate, fetchedAt: Date.now() }` in localStorage
5. On error → use `DEFAULT_EXCHANGE_RATE` (4.97), log warning

**Also create convenience hook:** `useCurrencyFormat()` that returns:
- `{ currency, exchangeRate, formatPrice: (v) => formatPrice(v, currency, exchangeRate), formatCompact: (v) => formatCompactPrice(v, currency, exchangeRate) }`

This avoids every consumer needing to destructure and pass parameters.

**Verification:** `npx tsc --noEmit`

---

## Task 3: Create Edge Function fetch-bnr-rate

**Create:** `supabase/functions/fetch-bnr-rate/index.ts`

### What to build

Follow the CORS pattern from `anaf-proxy/index.ts:10-24`:
- Same `ALLOWED_ORIGINS` list: `['https://primkron.ro', 'https://www.primkron.ro', 'http://localhost:8080', 'http://localhost:5173']`
- Same `getCorsHeaders(req)` helper
- Handle OPTIONS preflight

**Logic:**
1. Fetch `https://www.bnr.ro/nbrfxrates.xml` (BNR's daily exchange rate feed)
2. Parse XML — find `<Rate currency="EUR">` element, extract text content
3. Return `{ rate: parseFloat(eurRate), date: cubeDate }` where `cubeDate` is from the `<Cube date="...">` attribute
4. If fetch fails or parsing fails → return `{ rate: 4.97, date: null, fallback: true }`

**XML structure** (BNR format):
```xml
<DataSet>
  <Body>
    <Cube date="2026-03-30">
      <Rate currency="EUR">4.9700</Rate>
    </Cube>
  </Body>
</DataSet>
```

Use Deno's built-in XML parsing or regex extraction (simple enough for one element).

**Auth:** No auth required — this is a public CORS proxy. Call with `supabase.functions.invoke('fetch-bnr-rate')`.

**Verification:** `supabase functions serve fetch-bnr-rate` → test with curl.

---

## Task 4: Create CurrencyToggle component + wire into Header

**Create:** `src/components/layout/CurrencyToggle.tsx`

### CurrencyToggle component

Compact button group styled like the existing Reports toggle (`ReportsIndex.tsx:182-198`) but smaller (h-7 to match Header button sizes):

```
[RON] [EUR]
```

- Use `Button` with `variant="default"` for active, `variant="ghost"` for inactive
- Size: `h-7 px-2 text-xs font-semibold` (matches Header's `h-7` buttons at lines 180, 220)
- When `isLoading` and currency is EUR → show a tiny spinner or pulse animation
- Call `useCurrency().toggleCurrency()` on click
- Hidden for `saas_admin` role (no dealership prices)
- Hidden on mobile (`hidden sm:flex`) to save space — or use a smaller single-toggle icon

### Modify: `src/App.tsx`

Add `CurrencyProvider` wrapping inside `CompareProvider` (line 96):
```
<CompareProvider>
  <CurrencyProvider>
    ...
  </CurrencyProvider>
</CompareProvider>
```

### Modify: `src/components/layout/Header.tsx`

Insert `<CurrencyToggle />` between Notifications (line 235) and User Menu (line 237):
```tsx
{/* Currency Toggle */}
{!isSaasAdmin && <CurrencyToggle />}
```

**Verification:** `npx tsc --noEmit` then browser check at `http://localhost:8080` — toggle should appear in header, switching should persist across page reloads.

---

## Task 5: Remove price_eur / exchange_rate from Car forms

### Modify: `src/hooks/useCarForm.ts`

1. **Schema (lines 52-57):** Remove `price_eur` and `exchange_rate` fields from zod schema
2. **Field list (line 282-283):** Remove `'price_eur'` and `'exchange_rate'` from the fields array
3. **Default values (lines 459-460):** Remove `price_eur: null` and `exchange_rate: 5.0`
4. **Edit prefill (lines 575-576):** Remove `price_eur: car.price_eur` and `exchange_rate: car.exchange_rate`
5. **Watchers (lines 668-670):** Remove `priceEur`, `exchangeRate` watch calls
6. **Auto-calc effect (lines 688-696):** Remove the entire `useEffect` that calculates `price_ron` from `price_eur * exchange_rate`
7. **Sync effect (lines 698-703):** Remove the `useEffect` that resets `price_ron` when `exchange_rate` is cleared
8. **Total cost calc (lines 706-708):** Replace `const rate = Number(exchangeRate) || 5.0` with a fixed reference. Since costs can still be entered in EUR via `costCurrency`, use a static fallback or fetch from context. **Decision:** inject `exchangeRate` from `useCurrency()` into the hook params, or keep `costCurrency` local and use the global rate.
9. **Submit handler (line 850-851):** Replace `const rate = data.exchange_rate || 5.0` — use the global exchange rate from context or a parameter passed to the hook
10. **Return (line 911):** `costCurrency` and `setCostCurrency` remain (costs can still be toggled locally between RON/EUR display for data entry)

**Make `price_ron` editable:** Change from auto-calculated read-only to a direct input field. The user types the RON purchase price directly.

### Modify: `src/components/cars/CarFormContent.tsx`

1. **Lines 1574-1640:** Remove the `price_eur` FormField (lines 1575-1596) and `exchange_rate` FormField (lines 1599-1622)
2. **Line 1625-1650:** Change `price_ron` field: remove "= Preț RON (auto)" label → "Preț Achiziție RON", remove `readOnly`, remove `bg-muted`, make it a normal number input
3. **Grid:** Change `grid-cols-1 sm:grid-cols-3` (line 1574) → `grid-cols-1 sm:grid-cols-2` or single column for price_ron
4. **Lines 1667 and 2082:** Cost toggle references `form.getValues('exchange_rate')` → replace with global exchange rate from `useCurrency()` passed as prop or accessed directly

### Modify: `src/components/cars/CarFormDialog.tsx` (legacy dialog)

Same changes as above for parity — remove `price_eur`, `exchange_rate` fields (lines 81-82 schema, 282-283 fields, 459-460 defaults, 575-576 prefill, 672-674 watchers, lines 1500-1523 FormFields).

**Verification:** `npx tsc --noEmit`, then browser: navigate to `/cars/new` → Pricing tab should show only Preț RON input, no EUR/rate fields.

---

## Task 6: DB Migration

**Create:** `supabase/migrations/YYYYMMDD_drop_car_price_eur_exchange_rate.sql`

### SQL changes

```sql
-- 1. Drop columns from cars table
ALTER TABLE cars DROP COLUMN IF EXISTS price_eur;
ALTER TABLE cars DROP COLUMN IF EXISTS exchange_rate;

-- 2. Update get_shared_car_data function (referenced in migration 20260320560000)
-- Remove line: 'price_eur', v_car.price_eur,
-- The function builds a JSONB object — remove the price_eur key from it
```

**Check before writing:**
- Read `supabase/migrations/20260320560000_fix_get_shared_car_columns.sql` line 35 for the `price_eur` reference
- Check if `total_cost` is a generated column or trigger-computed — if generated column references `exchange_rate`, it must be updated. From `20260203134743` migration — check the total_cost computation.
- Check if any RLS policies reference these columns (unlikely)

**Also update:** `src/integrations/supabase/types.ts` — after running `supabase db push`, regenerate types:
- Lines 1006, 1042: `exchange_rate` and `price_eur` in cars Row type
- Lines 1118, 1154: cars Insert type
- Lines 1230, 1266: cars Update type

**Run:** `supabase db push` (per memory: always push immediately)

**Verification:** `supabase db push` succeeds, then `npx supabase gen types typescript --local > src/integrations/supabase/types.ts` and `npx tsc --noEmit`.

---

## Task 7: Update price displays — Cars module

### Files to modify

| File | Current | Change |
|------|---------|--------|
| `src/components/cars/CarDetailPage.tsx` | Local `formatCurrency` (line 148-156), shows `price_eur` + `exchange_rate` + `price_ron` rows (1752-1760) | Replace local fn with `useCurrencyFormat()`. Remove "Pret EUR" and "Curs Valutar" rows. Show single "Preț Achiziție" row using `formatPrice(car.price_ron)` |
| `src/components/cars/CarDetailsSheet.tsx` | Local `formatCurrency` (line 69-77), RON-only | Replace with `useCurrencyFormat()`. All price displays use `fp(value)` |
| `src/components/cars/CarsList.tsx` | Local `formatPrice` (line 339) | Replace with `useCurrencyFormat()`. Update `list_price` display at lines 487, 634 |
| `src/components/cars/CarsGridView.tsx` | Local `formatPrice` (line 83) | Replace with `useCurrencyFormat()`. Update line 305 |
| `src/components/layout/GlobalSearch.tsx` | Inline `Intl.NumberFormat` for car price (line 234-239) | Replace with `formatPrice` from `useCurrencyFormat()` |
| `src/components/cars/ShareCarDialog.tsx` | References `price_eur` | Remove EUR reference, show RON price only |
| `src/components/compare/compare-utils.ts` | `price_eur` in compare fields (line 42) | Remove `price_eur` entry, keep `price_ron` |
| `src/components/customers/ReservationsTab.tsx` | Local `formatCurrency` (line 46) | Replace with `useCurrencyFormat()` |
| `src/components/customers/ReservationViewDialog.tsx` | Local `formatCurrency` (line 37), shows `list_price` (line 215) | Replace with `useCurrencyFormat()` |

**Verification:** `npx tsc --noEmit`, then browser: check `/cars` list view, grid view, car detail page, car sheet, global search car results.

---

## Task 8: Update price displays — Dashboard & Reports

### Files to modify

| File | Current | Change |
|------|---------|--------|
| `src/components/dashboard/StatsCards.tsx` | `formatRevenue` (line 240-243) hardcodes "RON" suffix | Replace with `useCurrencyFormat().formatCompact(value)` for revenue/uncollected cards |
| `src/components/dashboard/RecentSalesCard.tsx` | Local `formatCurrency` (line 37) | Replace with `useCurrencyFormat()` |
| `src/pages/reports/ReportsIndex.tsx` | Local `currency` state (line 108), local `formatCurrency` (line 34-43), currency toggle UI (lines 182-198), exports `Currency` type and `formatCurrency` | **Remove:** local state, local toggle UI, exported formatCurrency. **Use:** `useCurrency()` for state, import `formatPrice` from `src/lib/currency.ts`. **Re-export** `Currency` type from `src/lib/currency.ts` for backward compat or update all importers |
| `src/components/reports/InventoryReports.tsx` | Imports `{ Currency, formatCurrency }` from ReportsIndex (line 31) | Change import to `src/lib/currency.ts`, use `useCurrencyFormat()` |
| `src/components/reports/SalesAgentReports.tsx` | Same import pattern (line 19) | Same change |
| `src/components/reports/AgentReports.tsx` | Same (line 24) | Same change |
| `src/components/reports/ServiceReports.tsx` | Same (line 18) | Same change |
| `src/components/reports/EntrepreneurDashboard.tsx` | Same (line 13) | Same change |
| `src/components/reports/PipelineForecastReport.tsx` | Same (line 19) | Same change |
| `src/components/reports/FinancialReports.tsx` | Same (line 19) | Same change |

**Key change in Reports:** All 7 report components currently receive `currency` as a prop from ReportsIndex. After this change, they get it from `useCurrency()` context directly — no prop drilling needed. Remove the `currency` prop from each component.

**Verification:** `npx tsc --noEmit`, browser: check `/dashboard` KPIs, `/reports` with toggle in header (not in reports page anymore).

---

## Task 9: Update price displays — Sales, Invoices, Contracts

### Files to modify

| File | Current | Change |
|------|---------|--------|
| `src/pages/contracts/DocumentDetailPage.tsx` | Local `formatCurrency` (line 367) | Replace with `useCurrencyFormat()`. **Note:** contracts store `sale_price` in EUR — check if conversion makes sense or if contracts should always display in their stored currency |
| `src/components/contracts/ContractsList.tsx` | Local `formatCurrency` (line 76) | Replace with `useCurrencyFormat()` |
| `src/components/contracts/ContractDetailsSheet.tsx` | Local `formatCurrency` (line 86) | Replace with `useCurrencyFormat()` |
| `src/pages/invoices/InvoicesPage.tsx` | Local `formatCurrency` (line 240) uses `invoice.currency` param | **Keep invoice.currency** — invoices have their own currency field. Use `formatPrice(value, invoice.currency, exchangeRate)` — don't override invoice currency with global toggle |
| `src/pages/invoices/InvoiceDetailPage.tsx` | Local `formatCurrency` (line 205) uses `invoice.currency` param | Same — respect `invoice.currency`. Don't convert, just format |

**Important distinction:** Invoices have a stored `currency` column (can be RON or EUR). The global toggle should NOT override this. Use `formatPrice(amount, invoice.currency)` for invoices — they display in their original currency regardless of toggle.

**Contracts:** `sale_price` and `down_payment` are stored in the contract's currency (often EUR). Similar to invoices — check if contract has a `currency` field. If yes, respect it. If not, these are likely in RON and should follow the global toggle.

**Verification:** `npx tsc --noEmit`, browser: `/documente`, `/documente/:id`, `/facturi`, `/facturi/:id`.

---

## Task 10: Update price displays — Service, Pipeline, Customers

### Files to modify

| File | Current | Change |
|------|---------|--------|
| `src/components/service/ServiceKPICards.tsx` | Uses per-order `exchange_rate` (line 51) | **Keep service-specific logic.** Service orders have their own `currency` and `exchange_rate`. KPI aggregation should convert to display currency using the order's own rate for accuracy. Only change the display format function. |
| `src/components/service/ServiceList.tsx` | References `order.exchange_rate` (lines 206, 392) | Keep per-order rates. Replace local format helpers with `formatPrice(value, order.currency)` |
| `src/components/service/ServiceDetailsSheet.tsx` | Local `formatCurrency` (line 40), shows exchange_rate equivalents (lines 211-219) | Replace format fn. Keep the "Echivalent" display for orders with non-RON currency |
| `src/components/service/ServiceFormDialog.tsx` | Local `formatCurrency` (line 89), `exchange_rate` state (line 188) | **Keep service exchange_rate** — this is per-order, not global. Replace format fn only |
| `src/components/pipeline/DealDetailsSheet.tsx` | Local `formatCurrency` (line 59) | Replace with `useCurrencyFormat()` |
| `src/components/pipeline/PipelineList.tsx` | Local `formatCurrency` (line 141) | Replace with `useCurrencyFormat()` |
| `src/components/pipeline/MobilePipelineView.tsx` | Local `formatCurrency` (line 48) | Replace with `useCurrencyFormat()` |
| `src/components/customers/CustomerDetailKPIs.tsx` | Local `formatCurrency` (line 25) | Replace with `useCurrencyFormat()` |

**Key decision for Service module:** Service orders have their own currency/exchange_rate because they may bill in EUR. Don't remove those — only replace the formatting utility function. The global toggle should not affect how service order amounts are stored or calculated.

**Verification:** `npx tsc --noEmit`, browser: `/service`, `/pipeline`, `/customers/:id`.

---

## Task 11: Update PDF & Document generation

### Files to modify

| File | Current | Change |
|------|---------|--------|
| `src/lib/pdf/utils/formatters.ts` | `formatCurrency` (line 36) — no currency param, just formats number | Add optional `currency` param, default `'RON'`. Keep existing behavior as backward compat |
| `src/lib/pdf/carSharePdf.ts` | References `price_eur` (line 15, 79) | Remove `price_eur` from interface. Show `price_ron` only. Add conversion note if global currency is EUR: "≈ X EUR (curs BNR)" |
| `src/pages/share/SharedCarPage.tsx` | Shows `price_eur` (lines 26, 192-194) | Remove `price_eur` display. Show `price_ron` with optional EUR equivalent |
| `src/lib/pdf/templates/ofertaTemplate.ts` | Hardcodes EUR prices (lines 154, 159, 171) | **Keep EUR** — Oferta template is a legal/commercial document that uses EUR by convention in Romanian auto industry |
| `src/lib/pdf/templates/cvcTemplate.ts` | Hardcodes EUR (lines 229, 234) | **Keep EUR** — CVC (Contract de Vânzare-Cumpărare) uses EUR in Romanian practice |
| `src/lib/pdf/templates/procesVerbalTemplate.ts` | Hardcodes RON (line 173) | Keep RON — Proces Verbal is in RON |

**PDFs are special:** Legal documents (CVC, Oferta) traditionally use EUR in Romania's auto market. Don't convert these. Only update the car share PDF and public share page.

**Verification:** `npx tsc --noEmit`, browser: generate a car share link → check `/share/:token` page shows correct prices.

---

## Task 12: Cleanup, tests & polish

### Cleanup tasks

1. **Remove `CarFormDialog.tsx`** if the 3-layer refactor plan (`2026-03-30-car-form-3-layer-refactor.md`) has been executed. If not, keep it in sync.
2. **Update tests:**
   - `src/components/cars/__tests__/CarFormDialog.test.tsx` — remove `price_eur`/`exchange_rate` field tests
   - `src/components/cars/__tests__/CarDetailsSheet.test.tsx` — update price assertions
   - `src/test/car-fields-integration.test.ts` — remove `price_eur`/`exchange_rate` field references
3. **Update Supabase types:** regenerate after migration push
4. **Remove stale exports:** Remove `Currency` and `formatCurrency` exports from `ReportsIndex.tsx` once all importers are updated
5. **Admin pages:** `src/pages/admin/AdminDealerDetail.tsx` — check for `price_eur`/`exchange_rate` references

### Format & verify

```bash
npx @biomejs/biome format --write src/lib/currency.ts src/contexts/CurrencyContext.tsx src/components/layout/CurrencyToggle.tsx
npx @biomejs/biome format --write src/components/layout/Header.tsx src/App.tsx
npx @biomejs/biome format --write $(git diff --name-only)
npx tsc --noEmit
```

### Browser verification checklist

- [ ] Header: toggle visible between notifications and user menu
- [ ] Toggle: clicking EUR switches all prices, persists on reload
- [ ] `/dashboard` — KPI cards show selected currency
- [ ] `/cars` — list view prices, grid view prices
- [ ] `/cars/:id` — detail page, no EUR/rate rows, price shows in selected currency
- [ ] `/cars/new` — pricing tab has only Preț RON input
- [ ] `/reports` — no local toggle anymore, uses header toggle
- [ ] `/pipeline` — deal values in selected currency
- [ ] `/customers/:id` — KPIs, reservations, sales tab
- [ ] `/service` — keeps per-order currency (not affected by toggle)
- [ ] `/facturi` — keeps invoice currency (not affected by toggle)
- [ ] `/documente/:id` — contract detail displays correctly
- [ ] `/share/:token` — public car page shows RON price
- [ ] Rate cache: clear localStorage → toggle to EUR → should fetch from edge function
- [ ] Fallback: block edge function → should use 4.97

---

## File Impact Summary

### New files (4)
| File | Purpose |
|------|---------|
| `src/lib/currency.ts` | `formatPrice`, `formatCompactPrice`, constants, `Currency` type |
| `src/contexts/CurrencyContext.tsx` | `CurrencyProvider`, `useCurrency`, `useCurrencyFormat` |
| `src/components/layout/CurrencyToggle.tsx` | Header toggle button group |
| `supabase/functions/fetch-bnr-rate/index.ts` | BNR XML CORS proxy edge function |

### Modified files (~40)
| Category | Files | Nature of change |
|----------|-------|-----------------|
| Core | `App.tsx`, `Header.tsx` | Add provider + toggle |
| Car forms | `useCarForm.ts`, `CarFormContent.tsx`, `CarFormDialog.tsx` | Remove price_eur/exchange_rate |
| Car displays | `CarDetailPage.tsx`, `CarDetailsSheet.tsx`, `CarsList.tsx`, `CarsGridView.tsx`, `GlobalSearch.tsx`, `ShareCarDialog.tsx` | Replace local formatCurrency |
| Dashboard | `StatsCards.tsx`, `RecentSalesCard.tsx` | Replace local formatCurrency/formatRevenue |
| Reports | `ReportsIndex.tsx` + 7 sub-components | Remove local toggle, switch to global context |
| Pipeline | `DealDetailsSheet.tsx`, `PipelineList.tsx`, `MobilePipelineView.tsx` | Replace local formatCurrency |
| Customers | `CustomerDetailKPIs.tsx`, `ReservationsTab.tsx`, `ReservationViewDialog.tsx` | Replace local formatCurrency |
| Contracts | `DocumentDetailPage.tsx`, `ContractsList.tsx`, `ContractDetailsSheet.tsx` | Replace local formatCurrency |
| Service | `ServiceKPICards.tsx`, `ServiceList.tsx`, `ServiceDetailsSheet.tsx` | Replace format fn only (keep per-order rates) |
| Invoices | `InvoicesPage.tsx`, `InvoiceDetailPage.tsx` | Replace format fn (keep invoice.currency) |
| PDF | `formatters.ts`, `carSharePdf.ts` | Add currency param, remove price_eur |
| Share | `SharedCarPage.tsx` | Remove price_eur display |
| Compare | `compare-utils.ts` | Remove price_eur field |
| Tests | 3 test files | Update/remove price_eur assertions |
| Types | `supabase/types.ts` | Regenerated after migration |

### Migration (1)
| File | Change |
|------|--------|
| `supabase/migrations/YYYYMMDD_drop_car_price_eur_exchange_rate.sql` | DROP price_eur, exchange_rate from cars; update get_shared_car_data function |

---

## Execution Order & Dependencies

```
Task 1 (currency.ts) ──────────────┐
                                    ├── Task 4 (Toggle + Provider + Header)
Task 2 (CurrencyContext) ──────────┘

Task 3 (Edge Function) ─── independent, can run in parallel with 1-2

Task 5 (Car form cleanup) ─── depends on Task 1 (needs formatPrice for cost toggle)
Task 6 (DB Migration) ─── depends on Task 5 (form must not reference dropped columns)

Task 7 (Cars module) ──┐
Task 8 (Dashboard) ────┤
Task 9 (Sales) ────────┼── all depend on Tasks 1-2, can run in parallel
Task 10 (Service etc) ─┤
Task 11 (PDF) ─────────┘

Task 12 (Cleanup) ─── runs last, after all others
```

**Parallelizable:** Tasks 1+2+3 can start together. Tasks 7-11 can run in parallel after 4 is done.
