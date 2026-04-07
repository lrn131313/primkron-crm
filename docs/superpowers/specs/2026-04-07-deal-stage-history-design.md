# Deal Stage History — Design Spec

**Date:** 2026-04-07
**Status:** Approved

## Problem

Sales agents and managers have no visibility into how deals move through the pipeline. A deal sitting in "Negociere" for 3 weeks dies silently — no one notices until it's too late. Managers can't audit deal journeys, and agents taking over deals from colleagues have no context on what happened.

## Solution

Two features built on the existing `deal_stage_history` DB table (already populated by trigger):

1. **Tab "Parcurs" on DealDetailPage** — vertical timeline showing the full journey of a deal through pipeline stages
2. **Stagnation indicator on PipelineIndex** — badge on kanban cards/table rows for deals exceeding configurable thresholds
3. **Threshold settings in Setări → Pipeline** — manager-configurable days-per-stage thresholds

## Decisions

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Timeline placement | Tab "Parcurs" (not header) | Header already dense with KPIs; adding stepper increases sticky height |
| Timeline layout | Vertical chronological (newest first) | Mobile-friendly, handles regressions/jumps naturally, scales to many transitions |
| Regression marking | Explicit "↩ Revenire" indicator | Regressions are almost always a problem signal — make them visible instantly |
| Stagnation indicator | Badge with clock icon + days (⏱ 12 zile) | Communicates both presence AND severity; border-only lacks context |
| Alert levels | Single threshold (attention/orange) | No critical level — one threshold is enough for V1 |
| Threshold config | Setări → Pipeline, simple table | Defaults prestabilite, manager/admin editable |
| Analytics/aggregate | Deferred to V2 | Not enough data volume yet |

## Feature 1: Tab "Parcurs" on DealDetailPage

### Data Source

Table `deal_stage_history` (exists, trigger `trg_deal_stage_transition` auto-populates):
- `id`, `deal_id`, `stage`, `entered_at`, `exited_at`, `changed_by`, `note`, `dealership_id`

### UI

New tab "Parcurs" with TrendingUp icon, positioned after "Comunicare" and before "Activitate" in tab list.

**Timeline component** — vertical, newest entry at top:
- Each node shows:
  - **Stage badge** — colored dot matching PIPELINE_STAGES color
  - **Stage label** — "Negociere", "Ofertă trimisă", etc.
  - **Duration** — calculated from `entered_at` to `exited_at` (or now if `exited_at` is null). Format: "X zile" or "X ore" if < 1 day
  - **Who moved it** — `changed_by` resolved to profile name. "—" if null (system/migration)
  - **Date** — `entered_at` formatted as "dd MMM yyyy, HH:mm"
  - **Note** — if present, shown below in muted text
  - **Regression indicator** — if the stage appears earlier in the pipeline order than the previous entry, show "↩ Revenire" badge in orange

- Connecting vertical line between nodes (standard timeline pattern)
- Current stage (top entry, `exited_at` is null) gets a subtle pulse/glow on its dot
- Empty state: "Niciun istoric de etape înregistrat." with TrendingUp icon

### Regression Detection Logic

Compare each entry's stage index in PIPELINE_STAGES with the previous entry's stage index. If current index < previous index, it's a regression. Special cases:
- `pierdut` → any stage = regression (reopened deal)
- `castigat` → any stage = regression (reopened deal)

## Feature 2: Stagnation Indicator on PipelineIndex

### Data Source

`sales_pipeline.stage_changed_at` (already exists on deals) compared against threshold for current stage.

### Default Thresholds (days)

| Stage | Default |
|-------|---------|
| Nou | 3 |
| Contactat | 5 |
| Interesat | 7 |
| Ofertă trimisă | 7 |
| Negociere | 10 |
| Câștigat | — (no threshold) |
| Pierdut | — (no threshold) |

### UI — Kanban Card

When `days_in_stage > threshold`:
- Badge bottom-right of card: `⏱ {days} zile` in orange (bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300)
- When not stagnant: show days in muted gray text without icon (for context, non-alarming)

### UI — List/Table View

Same badge in a "Zile în etapă" column or inline with stage badge.

## Feature 3: Threshold Settings (Setări → Pipeline)

### Location

New section in Settings page: "Pipeline" tab or section. Only visible to manager/admin roles.

### UI

Card titled "Praguri stagnare" with description: "Setați numărul de zile după care un deal este marcat ca stagnant în fiecare etapă."

Simple table/grid:
| Etapă | Prag (zile) |
|-------|-------------|
| Nou | [input: 3] |
| Contactat | [input: 5] |
| ... | ... |

- Number inputs, min 1
- "Câștigat" and "Pierdut" excluded (closed stages)
- Save button → upserts to `dealership_settings` JSONB or dedicated column
- "Resetează la valorile implicite" link

### Storage

In `dealerships` table — new JSONB column `pipeline_stagnation_thresholds` with structure:
```json
{
  "nou": 3,
  "contactat": 5,
  "interesat": 7,
  "oferta_trimisa": 7,
  "negociere": 10
}
```

NULL = use defaults. Partial override supported (merge with defaults).

## Technical Notes

### New Hook: `useDealStageHistory`

```ts
useDealStageHistory(dealId: string | null)
// Returns: { data: StageHistoryEntry[], isLoading }
// Query: select * from deal_stage_history where deal_id = ? order by entered_at desc
// Join: profiles(id, full_name) on changed_by
```

### New Hook: `useStagnationThresholds`

```ts
useStagnationThresholds()
// Returns: { thresholds: Record<string, number>, isLoading, updateThresholds }
// Reads from dealership settings, merges with DEFAULT_THRESHOLDS
```

### Stagnation Calculation

Client-side, in `usePipeline` or a utility:
```ts
function getDaysInStage(deal: PipelineDeal): number {
  const changedAt = deal.stage_changed_at || deal.created_at;
  return differenceInDays(new Date(), new Date(changedAt));
}

function isStagnant(deal: PipelineDeal, thresholds: Record<string, number>): boolean {
  if (deal.stage === 'castigat' || deal.stage === 'pierdut') return false;
  const threshold = thresholds[deal.stage];
  if (!threshold) return false;
  return getDaysInStage(deal) > threshold;
}
```

### Migration

One migration:
- Add `pipeline_stagnation_thresholds JSONB` column to `dealerships` table
- Default NULL (uses app-level defaults)

### Files to Create/Modify

**New files:**
- `src/components/pipeline/DealStageTimeline.tsx` — timeline component
- `src/hooks/useDealStageHistory.ts` — data hook
- `src/hooks/useStagnationThresholds.ts` — threshold settings hook
- `src/components/settings/PipelineSettingsSection.tsx` — threshold config UI
- `supabase/migrations/XXXXXXXX_add_pipeline_stagnation_thresholds.sql`

**Modified files:**
- `src/pages/pipeline/DealDetailPage.tsx` — add "Parcurs" tab
- `src/components/pipeline/PipelineKanban.tsx` — add stagnation badge to cards
- `src/components/pipeline/PipelineList.tsx` — add stagnation indicator to rows
- `src/pages/settings/SettingsPage.tsx` — add Pipeline section
- `src/hooks/usePipeline.ts` — expose stagnation utility

## Out of Scope

- Aggregate analytics (average days per stage across all deals) — V2
- Critical threshold level (red) — not needed for V1
- Notifications/alerts for stagnant deals — future
- Stepper orizontal in header — rejected (header height concern)
