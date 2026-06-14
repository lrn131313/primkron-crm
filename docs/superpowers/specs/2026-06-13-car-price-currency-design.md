# Car price currency — EUR-canonical + per-contract lei conversion

**Date:** 2026-06-13 · **Status:** Design approved (user 2026-06-13), pending implementation
**Memory:** `project_car_price_currency.md`, `reference_partner_draft_highlight_rule.md`

## Context & decision

Partner ruling: the car **sale price is in EUR** (entered when registering the car in inventory, auto-picked-up at the sale; changed via the car edit form). Conversion to **lei** (where a document legally requires it — the national înstrăinare-dobândire form `cvc_national`) is done at **BNR rate or BNR rate +1%**, with the rate **auto-fetched** (`useBnrRate`) and a **manual override** possible. Lei-conversion control lives **per-contract** (no dealership-level default) — user's choice during brainstorming.

Verified current state:
- `cars.list_price` is **EUR** (real magnitudes: Duster 15500 = €15,500, Porsche 95000). `cars.price_ron` = RON purchase cost.
- Contract chips (`car.list_price`, `sale.sale_price`, `sale.discount`) format EUR via `formatContractPriceEUR` (`src/lib/contractFieldFormat.ts`) — correct.
- Contract form labels are already EUR ("Preț Vânzare (EUR)") — `src/features/document-form/components/DateTab.tsx`.
- `sale.price_lei` / `price_lei_words` currently = `sale_price × live BNR rate` (no per-contract control, no markup, not snapshotted) — `documentVariablesContext.tsx:266`.
- **Bug:** `src/lib/currency.ts` `formatPrice` assumes "all values RON" (used in ~56 files); `list_price` (EUR) is fed to it → mis-displayed. Car form `list_price` input even has a **"RON" suffix** (`src/features/car-form/components/pricing/PricingTab.tsx:402`). `CarPricingCard` margin = `list_price (EUR) − total_cost (RON)` (mixed currencies, hidden by the RON-assuming formatter).

## Scope (user: full — conversion + targeted inventory fix)

### Part A — Per-contract lei conversion (the partner's request)

**Schema** — new nullable columns on `contracts` (migration via Supabase MCP/Management API):
- `lei_rate_mode TEXT NOT NULL DEFAULT 'bnr'` — CHECK in (`'bnr'`, `'bnr_plus1'`, `'manual'`).
- `lei_manual_rate NUMERIC` — used only when mode = `'manual'`.
- `lei_rate_used NUMERIC` — the effective rate snapshotted at "Marchează generat" (immutable afterwards, like frozen chips).

**Conversion logic** (shared helper, e.g. `src/lib/leiConversion.ts`, mirrored to `api/` if the PDF needs it):
- effective rate: `bnr` → fetched BNR rate · `bnr_plus1` → BNR × 1.01 · `manual` → `lei_manual_rate`.
- `price_lei = round(sale_price × effectiveRate)`; `price_lei_words = numberToWordsRo(...)`.
- Draft: compute from the live/selected rate. On "Marchează generat": snapshot `effectiveRate` → `lei_rate_used`; thereafter chips use `lei_rate_used`.

**UI** — in the *Date* step (`DateTab.tsx`), a "Conversie în lei" section, shown when the document type renders lei (start with `cvc_national`):
- radio **Curs BNR** / **Curs BNR +1%**; optional **manual rate** number input (shows when relevant); live preview "X € = Y lei".
- Persist `lei_rate_mode` + `lei_manual_rate` via the existing document-form insert/update path (`formValuesToInsert.ts` + schema).

**Chips** (`documentVariablesContext.tsx`): `sale.price_lei`, `sale.price_lei_words`, `sale.bnr_rate` use the chosen/snapshotted rate instead of only the live BNR.

### Part B — Inventory EUR-correct (targeted)

- **Car form** (`PricingTab.tsx`): `list_price` → label "Preț Vânzare (EUR)" + suffix "EUR" (was "RON"). `price_ron` stays "Preț Achiziție (RON)".
- **Display:** add `sourceCurrency?: 'RON' | 'EUR'` (default `'RON'`) to `formatPrice` (`src/lib/currency.ts`) + thread through `useCurrencyFormat`. Pass `'EUR'` at the `list_price` / `sale_price` call sites (CarsList, CarsGridView, CarsMobileCards, CarPricingCard, CarDetailsSheet, CarFinancialsTab "Preț Vânzare") so the RON/EUR toggle converts correctly (€15.500 ↔ 77.500 RON). RON-genuine fields (`price_ron`, `total_cost`, invoices, service) keep the default.
- **Margin** (`CarPricingCard`): convert `list_price` EUR→RON (× rate) before subtracting `total_cost` (RON); show margin in a single consistent currency.

### Part C — Testing
- Unit: lei conversion (bnr / +1% / manual / snapshot-freeze) + `formatPrice` with `sourceCurrency`.
- Render: a real PDF of `cvc_national` showing lei = sale_price × chosen rate.
- Browser: car form shows "EUR"; inventory list/detail shows the EUR price correctly under both toggle states; contract Date tab conversion section + preview.

## Out of scope (separate follow-ups, flagged)
- Reports currency-coherence pass (~16 files mix RON/EUR).
- Full currency-model v2 (explicit per-field currency across all ~56 files).

## Open items to verify during planning
1. **Auto-pickup**: confirm/wire that generating a contract from a car/sale passes `cars.list_price` as the default `sale_price` (Explore found it comes via `?salePrice=` URL param — verify the entry points set it).
2. Which document types beyond `cvc_national` should expose the conversion section (currently only the national form renders lei).
3. Rounding rule for lei (whole lei vs 2 decimals) — default: whole lei (matches current `Math.round`).

## Delivery
Separate branch, implemented **after** `feat/editor-pagination` merges to main (keep branches clean). This doc + the writing-plans plan are produced now; implementation when the user is ready.
