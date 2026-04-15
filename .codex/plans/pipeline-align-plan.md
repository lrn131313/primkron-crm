# Pipeline Align Plan

Date: 2026-04-15
Mode: `align`
Target route/module: `/pipeline` / Lead-uri / pipeline opportunities
Entity/table: `Deal` / `sales_pipeline`

## Protocol Followed

- Read `.codex/AGENTS.md`.
- Read `.codex/skills/clone-crud-module.md` completely.
- Read `.codex/skills/design-parity-audit.md` completely because this is a Customer parity audit.
- Read shared project rules from `AGENTS.md`, `CLAUDE.md`, and `.claude/gitnexus-rules.md`.
- Read canonical docs:
  - `DESIGN-SYSTEM.md` sections `2.1`, `2.2`, `2.3`, `3-13`.
  - `CUSTOMER-ARCHITECTURE.md` completely, including section `9`.
- Read active Customer reference code for list, detail, form, hooks, mutations, schema/context.
- Read active Pipeline code, Supabase generated types for `sales_pipeline`, and route wiring.
- Used GitNexus for navigation/context and initial impact checks.
- Started devhost on `http://localhost:8080`.
- Browser sanity used Playwright because Brave DevTools MCP is not connected to the browser extension in this session. `/pipeline` loaded with zero console errors.

## Mode Detection

Pipeline is `align` mode, not greenfield.

Reason: target already has pages, components, hooks, routes, list UI, form UI, a current detail route, and a list-side detail sheet. The current detail route is not Customer-style L-frame, so from a Customer cloning perspective the detail surface is divergent, not absent.

## Existing Target Files

Pages:
- `src/pages/pipeline/PipelineIndex.tsx`
- `src/pages/pipeline/DealDetailPage.tsx`
- `src/pages/pipeline/DealDetailPageRoute.tsx`
- `src/pages/pipeline/DealFormPage.tsx`

Components:
- `src/components/pipeline/DealBasicTab.tsx`
- `src/components/pipeline/DealCommercialTab.tsx`
- `src/components/pipeline/DealDetailsSheet.tsx`
- `src/components/pipeline/DealFormContent.tsx`
- `src/components/pipeline/DealFormDialog.tsx`
- `src/components/pipeline/DealFormShell.tsx`
- `src/components/pipeline/DealNotesTab.tsx`
- `src/components/pipeline/DealStageTimeline.tsx`
- `src/components/pipeline/MobilePipelineView.tsx`
- `src/components/pipeline/PipelineActionsDropdown.tsx`
- `src/components/pipeline/PipelineColumn.tsx`
- `src/components/pipeline/PipelineDealCard.tsx`
- `src/components/pipeline/PipelineFilters.tsx`
- `src/components/pipeline/PipelineKanban.tsx`
- `src/components/pipeline/PipelineKpiCards.tsx`
- `src/components/pipeline/PipelineList.tsx`
- `src/components/pipeline/PipelineStageBadge.tsx`

Hooks:
- `src/hooks/usePipeline.ts`
- `src/hooks/useDealForm.ts`
- `src/hooks/useDealNotes.ts`
- `src/hooks/useDealActivityLog.ts`
- `src/hooks/useDealStageHistory.ts`

Routes already wired in `src/App.tsx`:
- `/pipeline`
- `/pipeline/oportunitati/nou`
- `/pipeline/oportunitati/:id/editare`
- `/pipeline/oportunitati/:id`

Missing feature folder:
- No `src/features/deal-form/` or `src/features/pipeline-form/` exists.

## Customer Gold Standard Read

Key Customer sources read for this audit:
- `src/pages/customers/CustomersIndex.tsx`
- `src/pages/customers/CustomerDetailsPage.tsx`
- `src/pages/customers/useCustomerDetailPageHeader.tsx`
- `src/pages/customers/CustomerFormPage.tsx`
- `src/pages/customers/CustomerEditPage.tsx`
- `src/components/customers/CustomerFormShell.tsx`
- `src/components/customers/CustomerFormContent.tsx`
- `src/hooks/useCustomers.ts`
- `src/hooks/useCustomerMutations.ts`
- `src/features/customer-form/schema.ts`
- `src/features/customer-form/context/CustomerFormContext.tsx`

## Audit Summary

### A. List Surface

Status: `[DIVERGENT / PARTIAL OK]`

What is aligned:
- Page section order is close to Customer: header, KPI cards, filters, list/kanban, dialogs.
- Table rows use locked `h-[57px]`, zebra rows, `table-fixed`, sticky header, current-page select-all, and batch header pattern in `PipelineList.tsx`.
- Filters use Popover + Checkbox multi-select for stage/agent/priority/source.

Drift / deviations:
- `PipelineIndex.tsx` opens `DealDetailsSheet` for list row detail via `selectedDealId` + `isDetailsOpen` (`PipelineIndex.tsx:42-67`, `PipelineIndex.tsx:284-291`). Customer list navigates to detail route.
- `DealDetailsSheet.tsx` is the sidebar/drawer visible in the screenshot. This must be removed from list flow after route detail is made canonical.
- List view and Kanban view coexist. Kanban is a legitimate pipeline-specific feature; keep it unless user wants strict Customer-only list. In both modes, clicking a deal should end on `/pipeline/oportunitati/:id`.
- `PipelineDealCard.tsx` accepts `onClick` but ignores it and navigates internally (`PipelineDealCard.tsx:97`), while `PipelineColumn.tsx` passes `onClick`. This contract drift should be corrected.
- `PipelineFilters.tsx` uses native `<Input type="date">` for period filters (`PipelineFilters.tsx:342`, `PipelineFilters.tsx:603`, `PipelineFilters.tsx:614`). Customer form rules ban native date inputs in forms; list filter date fields are not explicitly covered, but final design audit should decide whether to move to the shared `DatePicker` or keep compact date filters as a deliberate list extra.
- `MultiSelectPopover` uses `w-[220px]`; Customer filter popovers use `w-[180px]` desktop.

### B. Detail Surface

Status: `[DIVERGENT]`

Current state:
- A detail route exists: `src/pages/pipeline/DealDetailPage.tsx`.
- The current page is a custom 1100-line layout with:
  - Manual hash tab parsing instead of `useDetailPageTabs`.
  - Custom `Card` header instead of `DetailPageHeader`.
  - Manual `TabsList` tabs instead of `DetailPageSidebar` / mobile nav.
  - Right activity/action sidebar (`hidden lg:flex w-96`) instead of Customer L-frame left nav.
  - `ActivityFeed` delegation instead of full per-module Activity tab clone.

Required Customer-style replacement:
- `DealDetailPage` becomes a thin orchestrator like `CustomerDetailsPage`.
- Use `DetailPageLayout`, `DetailPageHeader`, `useDetailPageTabs`, `DetailPageKPIs`.
- Create `useDealDetailPageHeader.tsx`.
- Create `useDealDetailsStats.ts`.
- Render dialogs as siblings of `DetailPageLayout`.
- Remove the right quick-actions/activity sidebar from the detail page.
- Sidebar sections should be config-driven. Proposed tabs:
  - General: `info`, `note`, `activitate`
  - Comercial: `parcurs`
  - Interacțiuni: `sarcini`, `comunicare`
- Proposed tab components:
  - `DealInfoTab`
  - `DealNotesTab` or rewritten detail-specific `NotesTab`
  - `DealTasksTab`
  - `DealCommunicationTab`
  - `DealStageHistoryTab`
  - `DealActivityTab`

Known detail drift examples:
- Header card uses `<Card>` and `CardContent` (`DealDetailPage.tsx:216-372`) instead of sticky `DetailPageHeader`.
- Local KPI row is inside the header card (`DealDetailPage.tsx:321-370`) instead of top KPI grid slot.
- Notes tab main card uses gradient background and outline add button (`DealDetailPage.tsx:702-714`), but Customer requires `rounded-xl border border-border bg-card p-5` and primary header add button.
- Tasks tab uses shadcn `<Card>` and `CardTitle text-base` (`DealDetailPage.tsx:893-905`), not the Customer tab card wrapper.
- Activity tab delegates to `ActivityFeed` (`DealDetailPage.tsx:1014`, `DealDetailPage.tsx:1056`), but the cloning skill requires full per-module tab clone for activity-like tabs.

### C. Form Surface

Status: `[DIVERGENT]`

Current state:
- `DealFormPage.tsx` uses `useDealForm`.
- `useDealForm.ts` contains schema, empty values, tab logic, form state, submit mapping, notes state, and side effects in one hook.
- `DealFormShell.tsx` and `DealFormContent.tsx` exist but are not 3-layer Customer pattern.
- No `src/features/deal-form/` folder.
- No split `DealFormInstance` / `DealFormUi` context.
- No pure mappers folder or mapper tests.
- No form-specific error boundary.

Required Customer-style replacement:
- Create `src/features/deal-form/` with:
  - `schema.ts`
  - `context/DealFormContext.tsx`
  - `hooks/useDealFormState.ts`
  - `hooks/useDealFormTabs.ts`
  - `hooks/useDealFormSubmit.ts`
  - `mappers/dealToFormValues.ts`
  - `mappers/formValuesToInsert.ts`
  - `mappers/emptyValues.ts`
  - mapper tests
  - form section components
- Keep page entries: `DealFormPage` for add/edit route unless we decide to split into `DealEditPage`.
- Keep query-string tab sync with `{ replace: true }`.
- Preserve `Continuă` as advance-only, not submit.

Known form drift examples:
- Form shell wrapper uses `space-y-3` and inner form `space-y-6`; Customer uses `flex flex-col gap-5`.
- Footer uses `border-t pt-4` (`DealFormShell.tsx:86`); Customer explicitly forbids divider on form footer.
- Form cards use `rounded-md border-border/40 bg-gradient-to-b from-muted/30 to-transparent` (`DealBasicTab.tsx:36`, `DealCommercialTab.tsx:24`); Customer requires `flex flex-col gap-4 rounded-xl border border-border bg-card p-5`.
- Inputs/selects use `h-9 text-sm` (`DealBasicTab.tsx:80`, `DealBasicTab.tsx:107`, `DealCommercialTab.tsx:42`, `DealCommercialTab.tsx:68`, `DealCommercialTab.tsx:98`); Customer form fields require `h-8 text-sm`.
- `DatePicker` in `DealCommercialTab.tsx:136` misses `className="h-8"` and the `FormItem` lacks `min-w-0 overflow-hidden`.

### D. Hooks / Mutations / Cache

Status: `[DIVERGENT]`

Current state:
- `usePipeline.ts` is monolithic: types, constants, query, add/update/stage/delete mutations.
- Query key is literal `['pipeline', dealershipId, filters]` instead of `queryKeys.pipeline` in the main query.
- No `usePipelinePaginated`.
- No dedicated `usePipelineMutations`.
- No dual flat/infinite cache handling.
- `deleteDeal` hard-deletes from `sales_pipeline` (`usePipeline.ts:465`).

Supabase schema note:
- Generated types for `sales_pipeline` currently do not show a `deleted_at` column.
- Strict Customer clone says soft-delete only. To fully align, this likely needs a Supabase migration adding `deleted_at` and then changing all queries/mutations to filter it.
- Because this is schema-changing, it should be approved explicitly before implementation. Project rule also says SQL migrations are written and run directly by Claude, so Codex should not run a migration unless you explicitly want Codex to handle it.

### E. Query / Cross-file Contracts

Status: `[DIVERGENT / NEEDS HARDENING]`

- `usePipeline` returns `PipelineDeal[]` and mutations directly. Consumers include index, detail, form, cards, actions.
- `DealDetailsSheet` impact via GitNexus reported low/0, but text search confirms `PipelineIndex.tsx` imports and renders it. Treat GitNexus impact as incomplete for JSX import edges here and verify by `rg` before deleting.
- `PipelineDealCard` prop contract is misleading: it declares `onClick?: () => void` but does not use it.
- `DealFormContent` receives `notesState` but currently renders only `DealBasicTab` and `DealCommercialTab`; `DealNotesTab.tsx` exists but is not wired in current content.

## Slice Plan

No code edits before approval.

### Slice 1 — Detail L-frame

Goal: make `/pipeline/oportunitati/:id` Customer-style detail page.

Files expected:
- Rewrite `src/pages/pipeline/DealDetailPage.tsx`
- Keep or simplify `src/pages/pipeline/DealDetailPageRoute.tsx`
- Add `src/pages/pipeline/useDealDetailPageHeader.tsx`
- Add `src/hooks/useDealDetailsStats.ts`
- Add/rewrite detail tab components under `src/components/pipeline/detail/` or `src/components/pipeline/`:
  - `DealInfoTab.tsx`
  - `DealNotesTab.tsx`
  - `DealTasksTab.tsx`
  - `DealCommunicationTab.tsx`
  - `DealStageHistoryTab.tsx`
  - `DealActivityTab.tsx`
  - `DealDetailKPIs.tsx` only if config-driven `DetailPageKPIs` is insufficient

Checklist:
- Use `DetailPageLayout`, `DetailPageHeader`, `useDetailPageTabs`.
- Use `DetailPageKPIs` config-driven unless a bespoke KPI component is justified.
- Render delete/task dialogs as siblings of the layout.
- Full per-tab Customer comparison before implementation, especially notes/tasks/activity.
- No `ActivityFeed` shortcut for the Activity tab if it causes Customer drift.
- Browser verify `/pipeline/oportunitati/:id`.

Verification:
- `npx tsc --noEmit`
- `npx vitest run`
- Browser verify route and console.

Stop after this slice for user review.

### Slice 2 — Replace List Detail Sheet With Route Navigation

Goal: remove the screenshot drawer/sidebar flow from `/pipeline`.

Files expected:
- `src/pages/pipeline/PipelineIndex.tsx`
- `src/components/pipeline/PipelineList.tsx`
- `src/components/pipeline/PipelineKanban.tsx`
- `src/components/pipeline/PipelineColumn.tsx`
- `src/components/pipeline/PipelineDealCard.tsx`
- Possibly remove or deprecate `src/components/pipeline/DealDetailsSheet.tsx` after confirming no refs.

Checklist:
- `handleDealClick` navigates to `/pipeline/oportunitati/${deal.id}`.
- Remove `selectedDealId` / `isDetailsOpen` / `DealDetailsSheet` from index.
- Fix `PipelineDealCard` to honor its `onClick` prop or remove the prop and consistently navigate at parent level.
- Keep Kanban as legitimate pipeline-specific extra unless user explicitly requests strict Customer table-only page.
- Keep list table Customer-style.

Verification:
- `rg "DealDetailsSheet|isDetailsOpen|selectedDealId"` should show no active route/list refs if component is removed.
- `npx tsc --noEmit`
- `npx vitest run`
- Browser verify `/pipeline` list and kanban click behavior.

Stop after this slice for user review.

### Slice 3 — Deal Form 3-layer Clone

Goal: refactor Deal add/edit form to Customer architecture.

Files expected:
- Add `src/features/deal-form/schema.ts`
- Add `src/features/deal-form/context/DealFormContext.tsx`
- Add `src/features/deal-form/hooks/useDealFormState.ts`
- Add `src/features/deal-form/hooks/useDealFormTabs.ts`
- Add `src/features/deal-form/hooks/useDealFormSubmit.ts`
- Add `src/features/deal-form/mappers/dealToFormValues.ts`
- Add `src/features/deal-form/mappers/formValuesToInsert.ts`
- Add `src/features/deal-form/mappers/emptyValues.ts`
- Add mapper tests
- Rewrite `src/hooks/useDealForm.ts` as a thin orchestrator or move orchestration into feature hooks
- Rewrite `src/components/pipeline/DealFormShell.tsx`
- Rewrite `src/components/pipeline/DealFormContent.tsx`
- Rewrite `DealBasicTab.tsx` / `DealCommercialTab.tsx` into feature section components
- Update `src/pages/pipeline/DealFormPage.tsx`

Checklist:
- Schema separated from hook.
- Context split into Instance + UI.
- Form shell uses Customer breadcrumbs/stepper/footer spacing.
- No footer divider.
- All form inputs/selects `h-8 text-sm`.
- DatePicker `className="h-8"` plus `FormItem className="min-w-0 overflow-hidden"`.
- Pure mappers with tests.
- Submit hook pure; toast/navigate remain in page.

Verification:
- Mapper tests added.
- `npx tsc --noEmit`
- `npx vitest run`
- Browser verify `/pipeline/oportunitati/nou` and `/pipeline/oportunitati/:id/editare`.

Stop after this slice for user review.

### Slice 4 — Pipeline Data Hooks and Mutations

Goal: align hooks/mutations with Customer contracts without breaking consumers.

Files expected:
- `src/hooks/usePipeline.ts`
- Add `src/hooks/usePipelineMutations.ts`
- Optionally add `src/hooks/usePipelineBatchOps.ts`
- `src/lib/queryKeys.ts`
- Potential Supabase migration if soft-delete is approved.

Checklist:
- Export `PipelineDeal`, `PipelineDealInsert`, `PipelineDealUpdate`, `PipelineFilters`.
- Use `queryKeys.pipeline` consistently.
- Add `usePipelinePaginated` if list volume needs keyset pagination.
- Mutation cache handling should be centralized and consumer-free.
- If `deleted_at` is approved, add migration and filter soft-deleted deals everywhere.
- If `deleted_at` is not approved yet, keep hard-delete noted as known deviation and do not fake soft-delete with client state.

Verification:
- GitNexus impact before semantic signature changes.
- `npx tsc --noEmit`
- `npx vitest run`
- Browser verify list/detail/form.

Stop after this slice for user review.

### Slice 5 — List Visual Parity and Filters

Goal: final Customer parity pass for `/pipeline` index.

Files expected:
- `src/components/pipeline/PipelineFilters.tsx`
- `src/components/pipeline/PipelineList.tsx`
- `src/components/pipeline/PipelineKpiCards.tsx`
- `src/components/pipeline/PipelineActionsDropdown.tsx`
- `src/components/pipeline/PipelineStageBadge.tsx`
- `src/components/pipeline/MobilePipelineView.tsx`
- `src/components/pipeline/PipelineDealCard.tsx`

Checklist:
- Header title/subtitle/button stays Customer-style.
- KPI cards match `DESIGN-SYSTEM.md §9`.
- Filters match `§8` unless period filter is explicitly preserved as a domain extra.
- Action dropdown closing block order: Detalii -> Editează -> Schimbă status -> Șterge.
- Table remains `h-[57px]`, sticky header, current-page select-all, batch header.
- Mobile cards match Customer mobile card pattern.
- Kanban cards should not break Customer standards for card radius, typography, and click behavior.

Verification:
- Grep drift hotspots from `design-parity-audit`.
- `npx tsc --noEmit`
- `npx vitest run`
- Browser verify `/pipeline`.

Stop after this slice for user review.

### Slice 6 — Final Integration and Regression Check

Goal: full done criteria after all approved slices.

Commands:
- `npx tsc --noEmit`
- `npx vitest run`
- `npx playwright test` for touched routes/flows
- Browser verify:
  - `/pipeline`
  - `/pipeline/oportunitati/:id`
  - `/pipeline/oportunitati/nou`
  - `/pipeline/oportunitati/:id/editare`
- Brave DevTools MCP final verification when extension is connected; otherwise Playwright fallback must be stated.
- `gitnexus_detect_changes({ scope: "all" })` before any commit, if user later asks for commit.

## Decisions Needed Before Code Edits

1. Keep Kanban as a pipeline-specific extra while aligning list/detail/form to Customer, or remove Kanban for strict Customer list parity?
2. Add `deleted_at` to `sales_pipeline` for strict soft-delete parity, or leave hard-delete as a known schema deviation for this phase?
3. Detail tabs initial scope: approve proposed tabs `Info`, `Parcurs`, `Note`, `Sarcini`, `Comunicare`, `Activitate`, or add domain tabs like `Documente` / `Facturi` now?

## Current Gate

Stop here. No code edits have been made beyond this plan file. Implementation starts only after explicit approval.
