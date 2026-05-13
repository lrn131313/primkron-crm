# Rapoarte Module — Phase 2 UI Redesign + Agent Self-View

**Status:** Approved 2026-05-14
**Owner:** lrn131313
**Author:** Claude (research + design) + user (decisions)
**Type:** UI redesign + role-based scoping (no IA rebuild)
**Worktree:** `.worktrees/audit-rapoarte` branch `audit/rapoarte`
**Depends on:** Phase 1 audit shipped (commits `444a0c9..81b6dfe`), Phase 1 migration `20260514150000_rapoarte_rpc_hardening.sql` deployed.

---

## 1. Context

`/rapoarte` shipped Track 1 + Track 2 in April (data correctness fixes + per-tab decomposition under `src/features/reports/components/tabs/<id>/`). Phase 1 audit closed 17/18 findings on 2026-05-13. The remaining surface complaint from the user is **visual**: KPI cards look thin, filter bar feels ugly, charts use generic palettes. No data architecture issues remain — this is a UI redesign pass with one functional addition (agent self-view).

Current state:
- 10 tabs flat in a single tab strip with no grouping
- KPI "cards" rendered as `bg-card shadow-sm` divs without sparklines or compare deltas
- Filter bar uses inline date inputs (no preset popover)
- Chart palette is recharts default (clashing greens/reds, low contrast)
- All 10 tabs visible to every authenticated user including sales agents — no role-based scoping

## 2. Goals

1. **Visual polish** across all 10 existing tabs: KPI hybrid layout, sectioned tab strip with group labels, Dub-style date preset popover, Vercel-style chart palette.
2. **Agent self-view**: agents see only 5 tabs (Acasă / Vânzări / Pipeline / Performanța mea / Lead-uri), all auto-filtered to `agentId = profile.id`. Owner / saas_admin see everything as today.
3. **New "Acasă" tab for agents only**: action-items landing + personal pacing + test-drive engine + funnel. Default landing for agent role.
4. **No data model changes** beyond what's required for the role-filter injection. Same hooks, same RPCs, same Supabase queries — visual layer + a per-hook `filters.agentIds` override.
5. **No new routes**: keep `/rapoarte#<tab>` hash routing. Phase 3 will tackle `/rapoarte/{tab}` separation if requested.

### Non-goals (deferred)

- Customer Lifetime Value report (data layer change; separate spec)
- Speed-to-lead / first-response-time SLA tracking (no infrastructure today)
- Activity quality KPIs (call connect rate, email reply rate) — requires call/email tracking integration
- `useReportData.ts` 1938-LOC monolith decomposition (RAPO-A1) — can co-ship opportunistically but not blocking
- Mobile-first redesign — keep shadcn responsive defaults
- Route-per-tab refactor (`/rapoarte/inventar` vs `/rapoarte#inventar`)

## 3. Personas + permission rules

Role enum confirmed from `app_role` (Supabase types): `saas_admin | owner | agent`. `useAuth()` already exposes `role`.

| Role | Tabs visible | Default landing | Filters |
|------|--------------|-----------------|---------|
| `saas_admin` | All 10 + admin scope | Inventar (current default) | None forced |
| `owner` | All 10 | Inventar | None forced |
| `agent` | 5: Acasă / Vânzări / Pipeline / Performanța mea / Lead-uri | **Acasă** | `agentIds = [profile.id]` forced on every hook, surfaced as disabled chip "Doar datele tale" |

**Enforcement layer:** application-level (in `useXxxReportData` hooks), not RLS. Reasoning: RLS already prevents cross-dealership leaks, and report queries are read-only joins across many tables — adding role-scope at RLS would force per-table policies on every joined table. Application-layer enforcement is one place (hooks) and surfaces visibly in UI ("Doar datele tale" chip).

**Implementation pattern** in each report hook:
```ts
const { profile, role } = useAuth();
const effectiveFilters = useMemo(() => {
  if (role === 'agent') return { ...filters, agentIds: [profile!.id] };
  return filters;
}, [filters, role, profile?.id]);
```
Apply `effectiveFilters` throughout the hook instead of raw `filters`. ReportsIndex header reads `role` and conditionally renders the disabled chip in place of the agent selector when `agent`.

## 4. Information architecture

### Tab structure (sectioned tab strip)

Groups are already declared in `src/features/reports/schema.ts:38` as `ReportTabGroup` (`Operațional | Comercial | Financiar & Strategic`). Surface them in the UI as visible section labels with vertical separators between groups. Single tab strip line, scrollable horizontally on viewports < 1280px.

**Owner / admin view (all 10 tabs):**
```
[ Operațional ]                    [ Comercial ]                                              [ Financiar ]
  Inventar  Service  Lead-uri    │ Vânzări  Detaliu vânzări  Agenți  Pipeline               │  Financiar  Intrastat  Dashboard
```

**Agent view (5 tabs):**
```
[ Acasă ]  [ Comercial ]
  Acasă  │ Vânzări  Pipeline  Performanța mea  Lead-uri
```
("Acasă" gets its own implied section. "Performanța mea" is `Agenți` tab renamed for agents only via i18n switch.)

Tab strip implementation: keep current `<Tabs>` + `<TabsList>` Radix primitive; add group labels as `<div>` with `text-[10px] uppercase tracking-wide text-muted-foreground` above each cluster, vertical separator `<Separator orientation="vertical" />` between clusters.

### Per-tab layout (uniform across all 10)

Three layers, top-to-bottom:

1. **Snapshot strip** (Customer-style — 4-5 compact cards): icon in colored rounded square + value (text-base bold tabular-nums) + label (text-xs muted). One row, grid `grid-cols-2 md:grid-cols-3 lg:grid-cols-5`. Reuses the same pattern as `CustomersKpiCards`. Above the strip a `text-[10px] uppercase` label "Sumar curent".
2. **Trend cards** (Shopify-style — 3 cards): larger card with title row (label + delta arrow), value text-[28px] bold, 40px sparkline below, axis labels at bottom. Grid `grid-cols-1 md:grid-cols-3 gap-4`. Above the row a `text-[10px] uppercase` label "Performanță vs perioada anterioară".
3. **Charts + tables** (existing per-tab content): retained as-is, restyled per chart palette below.

Section labels use `mb-2` spacing; row gaps are `gap-3` for strip, `gap-4` for trend cards, `gap-6` between layers.

### Filter bar

Single row beneath the tab strip, separated by `border-b border-border` only (no `bg-muted/30`).

Components:
- **Date preset button** (Dub-style): label `Calendar icon · "Ultimele 30 zile" · chevron`. Click opens `<Popover>` with a list (`Astăzi`, `7 zile`, `30 zile`, `90 zile`, `Luna asta`, `Trimestru curent`, `An curent`, `Personalizat`). Keyboard shortcuts shown right-aligned in the popover (`T` / `7` / `3` / `9` / `M` / `Q` / `Y`). Custom opens dual `<Calendar>` side-by-side. Default preset stored in state (no persistence in Phase 2; defer to Phase 3).
- **Agent multiselect** (Command + Popover): "Toți agenții" → list of profiles with checkboxes + search. Selection chips display count "2 agenți selectați". Hidden when `tabSupports(activeTab, 'agent') === false`. **Replaced by disabled chip "Doar datele tale" for `agent` role.**
- **Brand multiselect**: same shape as agent. Hidden when `tabSupports(activeTab, 'brand') === false`.
- **Export button** right-aligned: existing slot, no functional change (`exportSlotContainer` callback ref pattern preserved — RAPO-FP6 confirms it's idiomatic).
- **Dashboard Antreprenor tab hides the filter bar entirely** (`supportedFilters: []`).

### New "Acasă" tab (agent only)

Not in `REPORT_TABS` for `owner`/`admin`. Added to a parallel `AGENT_REPORT_TABS` array OR conditionally inserted at index 0 when `role === 'agent'`.

Four sections, top to bottom (most urgent first):

| # | Section | Heuristic | Data source |
|---|---------|-----------|-------------|
| 1 | **De făcut ACUM** | Action items count + list | • Overdue tasks (`tasks` where `due_date < today` AND `status != 'completed'` AND `assigned_to = me`)<br>• Stale pipeline deals (`sales_pipeline` where `stage_changed_at < now - 14d` AND active stage AND `assigned_to = me`)<br>• Cold leads (`customers` where `last_contact_date < now - 7d` AND `lead_status = 'de_recontactat'` AND `added_by = me`)<br>• Today's test drives (`test_drives` where `test_drive_date::date = today` AND `assigned_agent_id = me` AND `status != 'cancelled'`) |
| 2 | **Test Drive Engine** | Funnel cu 4 etape (mini bar/funnel chart) | `test_drives` for this month grouped by status — booked → confirmed → shown → interested. Bottom row shows conversion rate per step. |
| 3 | **Pacing-ul meu (MTD)** | Strip Customer-style cu 4 KPI | • Vânzări MTD (count contracts.status=signed AND created_by=me AND signed_date ≥ MTD)<br>• Venit MTD (sum sale_price)<br>• Win rate MTD (closed-won / closed-total pe pipeline)<br>• Rank leaderboard cu arrow vs luna trecută |
| 4 | **Funnel-ul meu** | 3 mini-stats cu compare vs team | • Lead → TD rate (TDs derived from `useTestDriveCustomerIds` filtered to mine)<br>• TD → Sale rate (use the Q7-fixed unique-cars formula)<br>• Deal cycle mediu (days from created_at to closed_date on won deals) |

Each section title uses `text-sm font-semibold mb-3`. Section gap `gap-6`. Each "list" inside section 1 uses a max of 5 items + "Vezi toate →" link to the corresponding deep tab (Vânzări / Pipeline / Lead-uri / Test Drives module).

### Chart palette

Define a single export `REPORT_CHART_PALETTE` array in a new file `src/features/reports/chartPalette.ts`:

```ts
export const REPORT_CHART_PALETTE = [
  '#3b82f6', // blue-500 — primary
  '#8b5cf6', // violet-500
  '#06b6d4', // cyan-500
  '#10b981', // emerald-500
  '#f59e0b', // amber-500
  '#ec4899', // pink-500 — extension
  '#6366f1', // indigo-500 — extension
];

// Semantic overrides for pipeline / win-loss surfaces only:
export const REPORT_SEMANTIC = {
  won: '#16a34a',      // green-600
  lost: '#dc2626',     // red-600
  stalled: '#f59e0b',  // amber-500
  active: '#3b82f6',   // blue-500 (in-progress)
};
```

All recharts components consume from these constants. Donut/pie charts use `REPORT_CHART_PALETTE` cyclically. Pipeline funnel charts (`PipelineForecastTab` + agent funnel in Performanța mea) use `REPORT_SEMANTIC`.

Tooltip restyle: solid white card with `border` + `shadow-sm`, value tabular-nums, label muted-foreground. No transparency.

## 5. Components introduced / changed

### New shared components (`src/features/reports/components/_shared/`)

- `<KpiSnapshotCard>` — Customer-style card: `{ icon: LucideIcon, iconColor, iconBg, value, label }`. Single source of truth so we don't drift from `CustomersKpiCards`.
- `<KpiTrendCard>` — Shopify-style card: `{ label, value, deltaPct, sparkline: number[], sparkColor? }`. Sparkline via inline SVG (no recharts overhead for a 40px chart).
- `<KpiStrip>` — wrapper that takes `KpiSnapshotCard[]` + section title; handles grid layout.
- `<KpiTrendRow>` — wrapper for `KpiTrendCard[]` + section title.
- `<DatePresetButton>` — replaces inline date inputs; encapsulates popover with presets + custom range.
- `<AgentMultiSelect>` / `<BrandMultiSelect>` — extracted from current inline implementation in `ReportsIndex` to dedicated components; same Command/Popover/Checkbox pattern.
- `<RoleScopeChip>` — disabled badge "Doar datele tale" rendered in place of `<AgentMultiSelect>` when `role === 'agent'`.
- `<SectionedTabStrip>` — wraps Radix `<TabsList>` and inserts group labels + separators between clusters.
- `<EmptyState>` — consistent empty-state component for "no data" cells in reports (icon + sentence + optional action).

### Changed

- `ReportsIndex.tsx` — replace tab strip with `<SectionedTabStrip>`, filter bar with new components, gate agent's tab list, default-tab logic to `Acasă` for `agent`.
- Every `tabs/<id>/<Id>Tab.tsx` — refactor each KPI section to use `<KpiStrip>` + `<KpiTrendRow>` instead of inline divs. Chart imports updated to use palette constants.
- Every `useXxxReportData` hook — accept role-scoped filters; apply the role-derived `agentIds` injection.
- `src/features/reports/schema.ts` — add `homeTabSupports?: boolean` or split into `OWNER_TABS` + `AGENT_TABS` exports. Surface group-label metadata so `<SectionedTabStrip>` can render them.

### Acasă tab implementation

New folder: `src/features/reports/components/tabs/home/`
- `HomeTab.tsx` — shell + 4 sections
- `ActionItemsSection.tsx`
- `TestDriveEngineSection.tsx`
- `PacingSection.tsx`
- `PersonalFunnelSection.tsx`
- `useHomeData.ts` — wraps existing hooks (`useTestDriveCustomerIds`, `useSalesReport`, `useLeadFunnel`, plus a new `useAgentActionItems`) and aggregates to the 4 sections.

## 6. Data layer changes

Minimal. Two additions:

1. **`useAgentActionItems` hook** in `src/features/reports/hooks/useAgentActionItems.ts`. Reads from `tasks`, `sales_pipeline`, `customers`, `test_drives` filtered by `assigned_to = me` / `assigned_agent_id = me` / `added_by = me`. Returns `{ overdueTasks, staleDeals, coldLeads, todaysTestDrives }` arrays + counts. Single Supabase round-trip per table (4 queries in parallel), `staleTime: 5 * 60_000` like every other report hook.
2. **`role`-aware filter injection** in every existing `useXxxReportData`. Pattern is the same hooks-side override described in §3. No RPC changes.

No new RPCs. No new migrations.

## 7. Routing + URL state

- Keep `/rapoarte#<tab>` hash routing. Agent's default `#acasa`, others' default `#inventar`.
- Date preset state stays in `ReportsIndex` local state (no URL persistence yet — Phase 3 if asked).
- Visiting `#inventar` as agent → redirect to `#acasa` (since `inventar` not in their tab list).

## 8. Testing

- **Unit**: snapshot tests for `<KpiSnapshotCard>`, `<KpiTrendCard>`, `<RoleScopeChip>`, `<DatePresetButton>` presets generator.
- **Hook tests**: `useAgentActionItems` returns expected shape; role-injection in each report hook respected when `role='agent'` (mock useAuth).
- **Integration / Playwright**: log in as agent (need a seeded agent in `.env.local` — may need to add `TEST_AGENT_EMAIL`), confirm only 5 tabs visible + chip "Doar datele tale" present + Acasă is default landing.
- **Browser sweep** at end (Brave DevTools MCP): owner view 10/10 tabs render clean, agent view 5/5 tabs render clean, no console errors.

## 9. Slice plan (target ~5-6 slices, 1 PR per slice on `audit/rapoarte`)

| # | Slice | Files | Est. |
|---|-------|-------|------|
| 1 | Shared KPI components + chart palette constants + sectioned tab strip primitive | `_shared/Kpi*.tsx`, `_shared/SectionedTabStrip.tsx`, `chartPalette.ts` | 1.5h |
| 2 | Filter bar refactor — `DatePresetButton`, multiselects extracted, role-aware chip | `_shared/DatePresetButton.tsx`, `_shared/AgentMultiSelect.tsx`, `_shared/BrandMultiSelect.tsx`, `_shared/RoleScopeChip.tsx`, `ReportsIndex.tsx` | 2h |
| 3 | Role-injection in every report hook + ReportsIndex tab gating | `useReportData.ts` (every domain hook), `schema.ts` (group metadata) | 1.5h |
| 4 | New "Acasă" tab — full implementation | `tabs/home/*`, `useAgentActionItems.ts` | 3h |
| 5 | Restyle 10 existing tabs to use new KPI components + new chart palette | every `tabs/<id>/*Tab.tsx` | 3-4h (largest slice — could split into 5a/5b/5c) |
| 6 | Browser sweep + polish + Phase 2 closure | A6 + spec close in memory | 1h |

Optional **Slice 7** if user authorizes: useReportData.ts decomposition (`useInventoryReportData`, `useSalesReportData`, etc.) to close RAPO-A1. Mechanical, ~3h.

Commit convention: `feat(rapoarte): <slice title>` (not `audit(rapoarte):` — Phase 2 isn't an audit fix). Same `-c user.email=stanoiloren20@gmail.com` rule.

## 10. Risks + mitigations

- **Risk:** `useAgentActionItems` adds 4 new query keys on agent's homepage — may strain initial load. **Mitigation:** all 4 queries `staleTime: 5min` + run in parallel. Acceptable per existing pattern.
- **Risk:** Agent role gating done in app, not RLS — a malicious agent could open devtools, edit `filters.agentIds` in memory, fetch other agents' data. **Mitigation:** existing dealership-RLS already prevents cross-tenant leaks; within own dealership, agent CAN see other agent's data if they bypass UI. If hard-isolation needed, add agent-scoped RLS in Phase 3 (separate spec — requires per-table policy work).
- **Risk:** `<SectionedTabStrip>` complicates Radix `<Tabs>` accessibility. **Mitigation:** keep `<TabsList>` as the single accessible container; group labels are decorative `<div>` with `aria-hidden`.
- **Risk:** Renaming "Agenți" → "Performanța mea" for agent role only could confuse if an agent has manager-like multi-agent visibility later. **Mitigation:** simple i18n switch keyed by role; revertible.
- **Risk:** Charts re-render flicker if `REPORT_CHART_PALETTE` is recomputed. **Mitigation:** export as `const` array, import at module scope.

## 11. Open questions

None — all decisions locked during brainstorming. User retains right to adjust any of these during slice review.

## 12. Decisions log

| Decision | Choice | Date |
|----------|--------|------|
| Primary persona | Owner / Director | 2026-05-14 |
| Scope | UI redesign + agent self-view (NOT IA rebuild) | 2026-05-14 |
| Tab grouping | Sectioned tab strip with visible group labels | 2026-05-14 |
| KPI layout | Hybrid — Customer-style strip + Shopify-style trend cards | 2026-05-14 |
| Header structure | A — sectioned tab strip + filter bar separated below | 2026-05-14 |
| Chart palette | Vercel-style A + semantic C for pipeline funnels | 2026-05-14 |
| Agent tabs | 5: Acasă / Vânzări / Pipeline / Performanța mea / Lead-uri | 2026-05-14 |
| Agent filter UX | Disabled chip "Doar datele tale" visible | 2026-05-14 |
| Acasă tab sections | 4 — De făcut ACUM / TD Engine / Pacing MTD / Funnel-ul meu | 2026-05-14 |
| Role enforcement layer | Application-level in hooks (not RLS) | 2026-05-14 |
| Research sources | Codex (gpt-5.5 xhigh), Perplexity research (Pipedrive/Salesforce/HubSpot/Lotlinx/DealSpeak), parent reasoning | 2026-05-14 |
