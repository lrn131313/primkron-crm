# Rapoarte Module — Redesign + Data-Correctness Audit

**Status**: Approved (2026-04-27)
**Owner**: lrn131313
**Author**: Claude (audit) + user (decisions)
**Type**: Architecture refactor + data-correctness fixes

---

## 1. Context

The `/rapoarte` module is the analytical/reporting surface of the dealership-companion CRM. It serves owners and managers with KPIs, charts, and tables across 10 domains: Inventory, Sales+Agents, Sales-detail, Financial, Service, Leads, Pipeline, Agents, Intrastat, and Antreprenor Dashboard.

**Current state**:
- 13 source files, ~8269 LOC total
- `useReportData.ts` is a 1925-LOC monolith
- `InventoryReports.tsx` (1020 LOC) and `AgentReports.tsx` (1126 LOC) are oversized component files
- `ReportsIndex.tsx` is a god-orchestrator with prop-drilling and a `validTabs` literal duplicated 3×
- UI uses transparent KPI cards (`bg-muted/30`), inconsistent button heights, hidden scrollbars — visibly inconsistent with the canonical Customer module + DESIGN-SYSTEM.md
- A multi-reviewer audit (Gemini, DeepSeek, Qwen, Perplexity + 6 Explore agents) surfaced **15 P0 data-correctness bugs**, **12 UI/design drifts**, and a **monolith-decomposition opportunity**

The user wants the module aligned with the gold-standard Customer module pattern, design-system-compliant, with verified data correctness.

## 2. Problem statement

### Data correctness (P0)

1. **`.limit(10000)`** on every base query (cars, contracts, customers, profiles, pipeline, activity, service orders, stage transitions). 7 occurrences in `useReportData.ts` (lines 85, 110, 132, 175, 954, 1494, 1736). Silent truncation as data grows.
2. **`useCustomerActivity` truncates the wrong side**: orders ASC then limits 10000, so the **most recent** activities are dropped. Poisons `firstActivityMap`, `avgFirstContactDays`, cohort analysis.
3. **`useEntrepreneurDashboard`** accepts no filter param — KPIs always all-time, all-agents, all-brands.
4. **`usePipelineForecast`** accepts no filter param — stage metrics always global.
5. **`useInventoryReport` date asymmetry** — date filter applied only to *sold* cars, not *available* stock.
6. **`brands` filter silently ignored** in: useLeadReport, useLeadFunnel, AgentReports, ServiceReports, IntrastatReport.
7. **`useIntrastatReports.delete` cross-tenant**: `.delete().eq('id', id)` only — no `dealership_id` guard. **Security bug.**
8. **AgentReports `inRange()` returns `true` for null dates** (line 105, with comment `// include if no date`). Inflates counts.
9. **AgentReports tasks "on-time" metric** compares `t.created_at` vs `t.due_date`. By definition created_at ≤ due_date → every completed task counts as on-time. Should use `completed_at`.
10. **AgentReports KPI "Marjă medie" mismatch**: card displays `avgMargin` but `<CompareIndicator>` compares `totalMargin` vs `teamAvg.totalMargin` — average vs total.
11. **`useSignedContracts` missing `.is('deleted_at', null)`** while every other query filters it. Soft-deleted contracts appear in financial/sales reports.
12. **LeadReports.tsx:83 PDF export hardcodes `currency: 'EUR'`** — ignores currency toggle.
13. **LeadFunnelSection.tsx:267, 270, 273 hardcoded `€` symbol**.
14. **`avgDiscountPct`** = arithmetic mean of percentages instead of weighted: `Σdiscount / Σlist_price × 100`.
15. **Pipeline conversion-rate denominator** counts stage **EXITS** not ENTRIES (`stageEntryCounts` increments on `meta.old_stage`). Rate = "P(move to X | left Y)" not standard funnel rate. May be intentional; needs verification.

Plus: `marginRows` vs `agentSales` cohort divergence (different `c.car` filter), RPCs `useMonthlySalesRPC` + `useTopBrandsRPC` ignore filters, timezone fragility on monthly aggregates, `new Date()` inside `useMemo` causes staleness across day boundaries.

### UI / design-system drift (P1)

- Button heights `h-9` at ReportsIndex.tsx:240, 257, 404 (target: `h-8` = 32px)
- Filter bar `bg-muted/30` (transparency, WCAG AA contrast risk)
- KPI cards rendered as `<div bg-muted/30>` instead of `<Card>` across InventoryReports, FinancialReports, LeadReports, LeadFunnelSection, EntrepreneurDashboard (KpiCard sub), PipelineForecastReport, SalesAgentReports — directly causes the user's "old transparent-cards" complaint
- AgentReports cards use `rounded-md` instead of spec `rounded-lg`
- Card headers use `pb-3` instead of canonical `flex items-center justify-between mb-4 h-8`
- `useState<HTMLDivElement>` for export slot triggers re-renders on every tab switch — should be `useRef`
- Hidden tab scrollbar = a11y issue
- 10 tabs in one row, no logical grouping
- `SalesReportsPage` embedded as a tab — duplicates header + period selector + ignores global filters
- `validTabs` literal array DRY violation (3-place duplication)
- `key={i}` in `recentActivity.map`
- `CompareIndicator` defined inline inside AgentReports — re-instantiated every render

### Refactor opportunities (P2)

- `useReportData.ts` 1925 LOC → split per domain
- `InventoryReports.tsx` 1020 LOC, `AgentReports.tsx` 1126 LOC → decompose into feature folders
- Adopt 3-layer pattern mirroring `src/features/customer-form/`
- Shared components missing: `KpiCard`, `EmptyState`, `PieChartWithLegend`, `SortableTableHeader`, `ExportButtonRow`
- O(N×M) hotspot in AgentReports — pre-index by agent into Map
- Date-bucketing logic duplicated across `monthlyServiceData`, `monthlyVelocity`, etc.
- Push filtering to DB incrementally — replace fetch-all + `useMemo` filter with `.gte/.lte/.in` Supabase queries

## 3. Goals + non-goals

### Goals

- Eliminate all 15 P0 data-correctness bugs with verifiable evidence
- Align UI 1:1 with DESIGN-SYSTEM.md (gold standard: Customer module)
- Adopt the 3-layer pattern (`schema → context → content`) — match `src/features/customer-form/` structure
- Decompose oversized files: `useReportData.ts` per-domain, `InventoryReports.tsx` + `AgentReports.tsx` into feature folders
- Make filter behaviour **explicit per tab** via tab config (no more silent ignores)
- Per-slice DB-side filtering: remove `.limit(10000)` and push filters into Supabase queries
- Maintain visible parity for users — same 10 tabs, same KPIs, same routes (incl. `/rapoarte-vanzari` redirect)

### Non-goals (deliberately deferred)

- Route-based hub (`/rapoarte/{tab}` as separate routes). Bigger UX win, doubles router complexity. Future iteration.
- Promoting EntrepreneurDashboard to standalone `/dashboard` route. Needs usage data first.
- Full RPC consolidation for ALL reports (per-slice migration is sufficient; a future Track 3 if perf is still painful).
- Currency toggle UI in the filter bar. Existing global `useCurrency()` is single source of truth.
- Schema migrations beyond `tasks.completed_at` (verify before assuming missing).

## 4. Decisions on filter philosophy

User delegated all filter-philosophy questions to senior-dev judgment. Locked in:

| Hook / tab | Decision | Rationale |
|---|---|---|
| Dashboard Antreprenor | **Always-global**. Hide filter bar when tab active. `supportedFilters: []` | Executive overview product. Filters break the model. |
| Pipeline Forecast | **Selective**. Accepts `agent` + `brand`, ignores `date`. `supportedFilters: ['agent','brand']` | "What's in the funnel now" has no date range. Drill-downs make sense. |
| Inventory `available` | **Date filter scopes only sold/historical**. Add `text-xs text-muted-foreground` note: *"Stoc curent — independent de filtrul de dată"* | Available stock = today's snapshot by definition. No event sourcing. |
| LeadReport / LeadFunnel `brands` | **Hide brand filter on Lead tab** — `supportedFilters: ['date','agent']`. The schema column `customers.interested_in_make` does NOT exist (verified via grep on `src/integrations/supabase/types.ts`). A `contracts.car.make` join would only filter *converted* leads, not pure ones — semantically wrong for a lead funnel. | Honest UX: no silent ignoring, no schema migration needed. Future iteration: add `customers.interested_in_make` column, then re-enable. |
| AgentReports `brands` | **Apply via** `sales/pipeline/test_drives.car_id → cars.make`. `supportedFilters: ['date','agent','brand']` | "BMW agent leaderboard" is the obvious user expectation. Join is cheap. |

## 5. Architecture

3-layer pattern, faithfully mirroring `src/features/customer-form/` (which has `schema.ts` + `context/` + `hooks/` + `components/` + `mappers/`):

```
src/features/reports/
├── schema.ts                          # ReportFilters type, REPORT_TABS config (id, label, group, supportedFilters)
├── context/
│   ├── ReportsInstanceContext.tsx     # filters, resetFilters, exportSlotRef (stable)
│   └── ReportsUiContext.tsx           # activeTab, preset, popover open states (high-frequency)
├── hooks/
│   ├── useReportsContext.ts           # combined consumer
│   ├── useInventoryReportData.ts      # split from useReportData.ts
│   ├── useSalesReportData.ts
│   ├── useLeadReportData.ts
│   ├── useLeadFunnelData.ts
│   ├── useFinancialReportData.ts
│   ├── useServiceReportData.ts
│   ├── usePipelineForecastData.ts
│   ├── useEntrepreneurDashboardData.ts
│   └── shared/
│       ├── useReportBaseQueries.ts    # useAllCars, useSignedContracts, useAllCustomers, useProfiles, usePipelineDeals, useCustomerActivity, useServiceOrders, useStageTransitions
│       └── reportRpcs.ts              # useMonthlySalesRPC, useTopBrandsRPC
└── components/
    ├── ReportsHeader.tsx
    ├── ReportsFilterBar.tsx           # derives supported filters from active tab config
    ├── ReportsTabsList.tsx            # tabs with visual group dividers
    ├── _shared/                       # KpiCard, EmptyState, PieChartWithLegend, SortableTableHeader, ExportButtonRow, badgeStyles — usable across tabs
    └── tabs/
        ├── inventory/                 # InventoryTab.tsx + KPICards + AgeDistribution + CostBreakdown + RotationTables + AgingRiskTable
        ├── sales-agents/
        ├── sales-detail/              # was SalesReportsPage
        ├── financial/
        ├── service/
        ├── leads/                     # LeadsTab + LeadFunnelSection
        ├── pipeline/
        ├── agents/                    # TeamOverview + DetailView + KPIGrid + LeaderboardTable + CompareIndicator
        ├── intrastat/
        └── dashboard/                 # was EntrepreneurDashboard

src/lib/reportUtils.ts                  # daysBetween, daysAgo, inDateRange, fmt, generateMonthlyBuckets, weightedAverage — pure functions, framework-agnostic
src/hooks/useReportData.ts              # SHIM during transition: re-exports everything from new locations so 11 production importers don't break mid-track-2 (deleted in Slice 10)
```

**Decision: data hooks live INSIDE the feature** (mirroring customer-form which has `hooks/useCustomerFormState.ts` etc. inside the feature). Pure utilities go to `src/lib/`. Shared base queries go to `src/features/reports/hooks/shared/` because they are consumed only by report-domain hooks.

### `REPORT_TABS` schema

```ts
type FilterKind = 'date' | 'agent' | 'brand';

interface ReportTabConfig {
  id: string;
  label: string;
  group: 'Operațional' | 'Comercial' | 'Financiar & Strategic';
  supportedFilters: readonly FilterKind[];
  component: React.LazyExoticComponent<React.FC<{ filters: ReportFilters }>>;
}

// Each `component` lazy-loads a `<TabName>Tab.tsx` from the new
// `src/features/reports/components/tabs/<dir>/` folder created in Slice 0.
const REPORT_TABS: readonly ReportTabConfig[] = [
  { id: 'inventory',    label: 'Inventar',              group: 'Operațional',           supportedFilters: ['date','agent','brand'] },
  { id: 'service',      label: 'Service',               group: 'Operațional',           supportedFilters: ['date','agent']         },
  { id: 'leads',        label: 'Lead-uri',              group: 'Operațional',           supportedFilters: ['date','agent']         },
  { id: 'sales',        label: 'Vânzări & Agenți',      group: 'Comercial',             supportedFilters: ['date','agent','brand'] },
  { id: 'sales-detail', label: 'Rapoarte vânzări',      group: 'Comercial',             supportedFilters: ['date','agent','brand'] },
  { id: 'agents',       label: 'Agenți',                group: 'Comercial',             supportedFilters: ['date','agent','brand'] },
  { id: 'pipeline',     label: 'Pipeline',              group: 'Comercial',             supportedFilters: ['agent','brand']        },
  { id: 'financial',    label: 'Financiar',             group: 'Financiar & Strategic', supportedFilters: ['date','agent','brand'] },
  { id: 'intrastat',    label: 'Intrastat',             group: 'Financiar & Strategic', supportedFilters: ['date','brand']         },
  { id: 'dashboard',    label: 'Dashboard Antreprenor', group: 'Financiar & Strategic', supportedFilters: []                        },
];
```

The `ReportsFilterBar` reads `supportedFilters` for the active tab and **hides** unsupported controls (date preset row, agent multi-select, brand multi-select). This makes filter behaviour explicit in the UI — no more silent ignores.

## 6. Track 1 — P0 data-correctness fixes

Order = highest user-trust impact first. Each is its own PR with a tight scope and verification.

| # | Fix | Files | LOC | Verify |
|---|---|---|---|---|
| 1 | `useIntrastatReports` cross-tenant delete | useIntrastatReports.ts:75 | ~3 | Browser: cross-tenant delete attempt fails |
| 2 | `useEntrepreneurDashboard` filters → declare `[]` in tab config; UI hides filter bar | features/reports/schema.ts (new) + ReportsIndex shim | ~10 | Browser: filter bar hides on Dashboard tab |
| 3 | `usePipelineForecast` accept `filters: { agentIds, brands }` | useReportData.ts:1759 | ~30 | Browser: switching agent changes pipeline KPIs |
| 4 | `useInventoryReport` date asymmetry — add note on Available KPI | InventoryReports.tsx | ~5 | Visual confirmation |
| 5 | AgentReports `inRange` null-date inclusion → exclude | AgentReports.tsx:105 | ~1 | Counts drop slightly for messy-data agents |
| 6 | AgentReports tasks on-time → swap `t.created_at` for `t.completed_at` at line 275 (column verified to exist at types.ts:5711) | AgentReports.tsx:273-278 | ~3 | "On-time" rate drops from ~100% (meaningless) to a real percentage |
| 7 | AgentReports "Marjă medie" CompareIndicator → change `value={selectedAgent.totalMargin}` `avg={teamAvg.totalMargin}` to `avgMargin` on both | AgentReports.tsx:~634 | ~2 | Card displays correct avg vs avg comparison |
| 8 | `brands` filter for AgentReports only → join via `car_id → cars.make` on pipelineQ + testDrivesQ + sales contracts. **LeadReport/LeadFunnel: brand filter dropped**, supportedFilters becomes `['date','agent']` (no schema column for lead-brand attribution). | useReportData.ts (agent), schema.ts (leads) | ~30 | Switching brand changes agent KPIs; brand control hidden when on Lead tab |
| 9 | LeadReports + LeadFunnelSection currency hardcoding → useCurrencyFormat | LeadReports.tsx:83, LeadFunnelSection.tsx:267,270,273 | ~10 | Toggle currency, PDF + table reflect |
| 10 | `useSignedContracts` soft-delete filter (verify schema first) | useReportData.ts:~110 | ~1 | Soft-deleted contract no longer in reports |
| 11 | `avgDiscountPct` weighted average | useReportData.ts:~788 | ~10 | Manual cross-check vs SQL |
| 12 | Pipeline conversion-rate denominator — counts stage **exits** (`meta.old_stage`) not entries. `stageEntryCounts` declared at line 1798, set at line 1805. Open question: this may be intentional ("probability of moving to X given you left Y") or a bug ("classic funnel rate"). Defer fix until user confirms intent in the PR thread. | useReportData.ts:1798, 1805 | ~5 if change | User confirms intent |
| 13 | `marginRows` vs `agentSales` cohort unification | useReportData.ts:~742 | ~5 | Totals match between tables |
| 14 | `.limit(10000)` defensive guard (full removal in Track 2) | useReportData.ts × 7 | ~10 | Sentry message logs when limit hit |
| 15 | `useCustomerActivity` ordering bound by date window | useReportData.ts:~954 | ~5 | Recent activities reappear in funnel |

**Authorship**: every commit uses `-c user.email=stanoiloren20@gmail.com` per memory rule (NOT `st.loren13@gmail.com` — Vercel deploy blocks).

## 7. Track 2 — refactor slices (vertical, one tab at a time)

### Slice 0 — Foundation (no UI change visible)

- Create `src/features/reports/schema.ts` with `ReportFilters`, `REPORT_TABS`, `FilterKind`
- Create `src/features/reports/context/ReportsInstanceContext.tsx` + `ReportsUiContext.tsx`
- Create `src/features/reports/hooks/useReportsContext.ts`
- Create `src/lib/reportUtils.ts` (`daysBetween`, `daysAgo`, `inDateRange`, `fmt`, `generateMonthlyBuckets`, `weightedAverage`)
- Create `src/features/reports/components/_shared/{KpiCard,EmptyState,PieChartWithLegend,SortableTableHeader,ExportButtonRow,badgeStyles}.tsx`
- New `ReportsIndex.tsx` consumes context + renders tabs from `REPORT_TABS` + visual group dividers
- `ReportsFilterBar` hides unsupported controls per tab
- Switch `useState<HTMLDivElement>` to `useRef` for export slot
- All 10 existing tab components continue rendering as-is via shim — zero functional change visible to users

**Slice 0 smoke verification (mandatory before merge)**:
1. `npm run typecheck` → 0 errors
2. `npx vitest run` → all 1138 tests green
3. Browser walk: load `/rapoarte`, click each of 10 tabs, verify zero console errors, verify filter bar shows/hides per tab supportedFilters, verify visual group dividers render
4. Take a screenshot of each tab + paste into the PR description as baseline

**Output**: a new orchestrator + foundation, old tab components untouched, zero behavioural diff.

### Slices 1–10 — per-tab refactor

Order = simplest tab first (validate the pattern), heaviest decomposition last.

| # | Tab | Old LOC | Target | Key work |
|---|---|---|---|---|
| 1 | Inventory | 1020 | ~150 shell + 8 sub-files (avg 80) | Decompose; KPI div→Card; push date+brand to Supabase; drop `.limit(10000)` |
| 2 | Sales-detail (was SalesReportsPage) | 410 | ~120 + sub-files | Convert page→tab; remove duplicated header; `useSalesReportData(filters)` |
| 3 | Sales & Agents | 345 | ~150 + sub-files | Decompose; KPI div→Card |
| 4 | Financial | 306 | ~120 + sub-files | Same pattern |
| 5 | Service | 386 | ~150 + sub-files | Same pattern; verify `'scheduled'` vs `'programat'` status enum |
| 6 | Leads + Funnel | 319+284 | ~180 (LeadFunnelSection internalized) | EUR hardcoding fixed in Track 1; brands filter applied |
| 7 | Pipeline forecast | 350 | ~150 + sub-files | Filter consumption from Track 1 fix |
| 8 | Agents | 1126 | ~200 shell + 6 sub-files | Biggest decomposition; pre-index O(N×M); extract CompareIndicator to module scope |
| 9 | Intrastat | 490 | ~200 + sub-files | Move FUEL/TRANSPORT/NATURE to lib; mostly structure |
| 10 | Dashboard Antreprenor | 263 | ~150 + sub-files | KpiCard fix (rounded-md→rounded-lg, bg-muted/30→bg-card); supportedFilters=[] enforced |

Each slice: schema-context-content layering + UI fix + decomposition + DB-side filtering all in one PR.

## 8. Verification plan

For each PR (Track 1 + Track 2):

1. `npm run typecheck` → 0 errors (canonical command per memory rule, NOT `npx tsc --noEmit`)
2. `npx vitest run` → all green; quote summary line in PR description
3. Per-tab browser check (Brave DevTools MCP) → zero console errors, click through every interactive element including filter changes, exports
4. For data fixes: cross-check the corrected metric against Supabase with a manual SQL query — paste both numbers in the PR description as "Înainte / După" (template below)
5. Per memory rule INV-58 (form Enter auto-submit): verify no form changes accidentally enabled
6. Author email `stanoiloren20@gmail.com` on every commit (`-c user.email=...`)

### Branch + PR naming

- **Track 1**: `fix/rapoarte-p0-{N}-{short-description}` — e.g. `fix/rapoarte-p0-1-intrastat-delete-guard`
- **Track 2**: `refactor/rapoarte-slice-{N}-{tab}` — e.g. `refactor/rapoarte-slice-1-inventory`
- **PR title**: `fix(rapoarte): {description}` (Track 1) or `refactor(rapoarte): slice {N} — {tab}` (Track 2). Match recent project commit style.

### "Înainte / După" template (Track 1 metric fixes)

Paste in PR description for any fix that changes user-visible numbers:

```markdown
## Înainte (înainte de fix)
| Metric | Valoare | Sursa |
|---|---|---|
| <metric name> | <buggy value> | UI screenshot OR `useReport...` console.log |

## După (după fix)
| Metric | Valoare | Sursa |
|---|---|---|
| <metric name> | <correct value> | UI screenshot |

## Cross-check (Supabase SQL ground truth)
\`\`\`sql
-- Manual query proving the post-fix value matches DB reality
SELECT ...
\`\`\`
Result: <value>  ← matches "După" ✓
```

### Test coverage expectations

- **Track 1**: existing tests must stay green. New tests are encouraged for fixes that change calculation logic (e.g. `avgDiscountPct` weighted average). Required for fix #6 (tasks on-time) — write a test that distinguishes the bug from the fix, otherwise we can't prove regression-safety.
- **Track 2 slices**: existing tests for the tab must still pass after the file split. New unit tests for the per-domain hooks are optional but encouraged (target: ≥1 test per extracted hook covering filter application).

## 9. Risks + mitigations

| Risk | Mitigation |
|---|---|
| Visual drift at refactor (missed Tailwind classes) | Per-tab live browser check after every slice (mandatory per memory rule) |
| TypeScript breakage at context split | `npm run typecheck` blocking gate per PR |
| Test breakage when splitting useReportData.ts | Verified: 0 test files import `useReportData` directly. 11 production files import (10 report components + ReportsIndex). Strategy: Slice 0 leaves `src/hooks/useReportData.ts` as a re-export shim (re-exports from new `src/features/reports/hooks/*` paths) so production imports keep working through Track 2; final cleanup of the shim happens in Slice 10 once every tab has been migrated. `npx vitest run` blocking gate per PR. |
| User panic on metric changes after Track 1 | "Înainte / După" tables in PR descriptions; optional 7-day in-app banner "Calcul corectat pe DD-MM-YYYY" |
| Schema mismatch (`tasks.completed_at` may not exist) | Verify schema first; if missing, disable KPI + Linear ticket for migration, do NOT delete component |
| `.limit(10000)` removal exposes perf gaps | Track 2 slice for affected tab adds DB-side filtering BEFORE removing limit |
| Tests in `useReportData.ts` referenced via direct import | Slice 0 rewires imports via re-export shim; per-domain split happens incrementally per Track 2 slice |

## 10. Success criteria

- All 15 P0 bugs fixed with verifiable evidence (Supabase cross-check or browser test)
- Zero `bg-muted/30` on KPI cards (grep returns 0 in `src/components/reports/` and `src/features/reports/`)
- Zero `h-9` buttons in `src/features/reports/` (h-8 / h-10 only)
- `useReportData.ts` deleted; per-domain hooks under `src/hooks/reports/`
- `InventoryReports.tsx` < 200 LOC, `AgentReports.tsx` < 250 LOC
- `npm run typecheck` 0 errors throughout
- All 1138 existing tests still green; no `.skip` added
- Per-tab browser verification screenshots/notes attached to each Track 2 PR
- Filter bar visibly hides unsupported filters per tab
- Same 10 tabs, same routes (`/rapoarte` + `/rapoarte-vanzari` redirect preserved)

## 11. Out of scope

- New report types (no new tabs)
- Migration to a route-based hub (`/rapoarte/{tab}`)
- Schema changes beyond verifying `tasks.completed_at` and `customers.interested_in_make`
- Currency toggle UI changes (existing CurrencyContext is canonical)
- Sidebar/nav restructuring
- Real-time updates (live data refresh on filter change is fine via React Query — no SSE/websockets)

---

## Appendix A — Reviewer audit summary

13 independent passes:
- 6 Explore agents (parallel deep-dives per section)
- 1 Perplexity reasoner (architecture/severity reasoning)
- Gemini × 3 files (useReportData, ReportsIndex, AgentReports)
- DeepSeek × 3 files (same)
- Qwen × 3 files (same)
- Skipped: Codex + Gemma 4 (offline per user)

False positives caught during verification:
- Gemini's "`sumField('cost_other')` references non-existent field" — actually `cost_other` exists in `types.ts:1057`. Code is correct.
- DeepSeek's "export-slot portal conflict" — both slots use the same 7-tab list, mutually exclusive.

Strong consensus (3+ reviewers same finding):
- `.limit(10000)` everywhere
- 1925 LOC monolith → split per domain
- 3-layer pattern + tab config schema
- `SalesReportsPage` embedded as tab is broken
- Button heights drift
- `brands` filter dead in multiple hooks
- `inRange` null-date bug
- KPI cards as `<div>` not `<Card>`
