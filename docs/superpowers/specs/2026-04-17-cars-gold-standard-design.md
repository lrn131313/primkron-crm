# Cars (Inventar) — Gold-Standard Alignment Design

**Date**: 2026-04-17
**Mode**: `align` (Cars exists, partial alignment — prior plan `.claude/plans/inventar-align-plan.md` from 2026-04-14 was partially executed; this spec supersedes it)
**Reference**: Customer module + Tasks module + Service module (gold-standard as of 2026-04-17)
**Supersedes**: `.claude/plans/cars-design-parity-plan.md` (2026-04-14), `.claude/plans/inventar-align-plan.md` (2026-04-14)

---

## 1. Goal

Align the Cars (Inventar) module to the Customer gold standard, fixing correctness bugs that affect UX and scalability first, then visual drift. Preserve all Cars-specific features that have legitimate domain reason to differ (grid view, reservations, shares, ITP/RCA alerts, image gallery).

## 2. Non-goals

- Rebuilding Cars from scratch. Cross-module consumers (Sales, Service, Tasks, TestDrive, Contracts, Pipeline) would cascade-break.
- Removing grid view. Inventory is visual-first data; grid is domain-appropriate. Customer not having it is a domain, not a convention.
- Adding a pre-step flow (INV-15). Cars has one shape.
- CUI lookup or duplicate detection. Cars has no equivalent business case.

## 3. Current state (from 2026-04-17 parallel 5-agent audit)

### 3.1 Already aligned (do NOT touch)
- Routes in `App.tsx` (`/masini`, `/masini/nou`, `/masini/:id`, `/masini/:id/editare`, share).
- `AppSidebar` entry (`Inventar`, `CarFront`, `/masini`).
- `queryKeys.ts` broad prefix (`queryKeys.cars` = `['cars']`) + derived sub-keys.
- `INV-2` Info tab outer grid `lg:grid-cols-[1fr_360px] gap-3 items-start` (CarInfoTab:137).
- `INV-21` broad invalidation on module prefix in `useCarMutations.invalidateRelated`.
- `INV-33` FieldGrid bare collapsible sections in CarInfoTab.
- Dual-cache optimistic update in `updateCar` (handles `Car[]` + `InfiniteData<PageShape>`).
- `logActivity` ordered BEFORE `invalidateQueries`.
- `INV-36` Form shell (outer `flex flex-col gap-5` + `pb-6` + `max-w-3xl mx-auto`).
- Input height uniformity (`h-8 text-sm`).
- Filter card pattern (Popover + Checkbox multi-select).
- Separate mobile cards + desktop table layout in `CarsList`.
- Activity entries currently use `bg-muted/30` (matches Customer baseline). **Decision: bump Cars to `bg-muted/50 hover:bg-muted/70`** per INV-32/35 — Tasks + Service were deliberately bumped for readability in light mode. Cars is a newer clone; align with the latest gold standard, not the oldest. Verify in browser on light theme that rows read as distinctly grey (not almost-white).

### 3.2 Broken — correctness (breaks UX or consistency)

**Hooks (foundation — feeds all surfaces)**
- **H1**: 9/9 query hooks missing `abortSignal` — `useCars` flat (useCars:130), `useCarById`, `useCarSearch`, `useCarActivityLog` (useCarActivityLog:52), `useCarDocuments`, `useCarImages`, `useCarAlerts`, `useCarReservationsByCar`, `useCarShare`. Causes zombie requests under rapid navigation.
- **H2**: `updateCar` mutation — no `onMutate` snapshot, no `onError` rollback. Concurrent edits + network errors corrupt caches.
- **H3**: `deleteCar` mutation — same, soft-deleted rows can reappear on error.
- **H4**: `useCarDocuments` + `useCarShare` use hardcoded query-key strings (`['car-documents', id]`) instead of `queryKeys.carDocuments(id)`. Inconsistent invalidation surface.

**Form architecture**
- **F1**: No context split. `src/features/car-form/context/` folder is missing. All state lives monolithic in `useCarForm.ts` → 19 props drilled to `CarFormShell` → 19 props drilled to `CarFormContent`. Customer pattern: `CarFormInstanceContext` (form + car + isSubmitting, changes rarely) + `CarFormUiContext` (tabs, dialogs, high-frequency). Without split, all consumers re-render on any state change.
- **F2** (INV-22): Re-verified 2026-04-17 in browser — VIN persists after tab switch. `useCarForm.ts:110-138` effect has deps `[car, form, isEditMode]` (NO `defaultTab`) with `isEditMode` as identity guard. **INV-22 is already correctly implemented**. No fix needed.
- **F3** (INV-38): `CarFormContent.tsx:141` stepper container has `overflow-x-auto scrollbar-primary` + connector at line 183 has `min-w-[24px]`. Both are drift from Customer's `flex items-start justify-between` + bare connector.
- **F4** (INV-37): `CarFormContent.tsx:172-177` renders `<br />` + `{step.sublabel}` below `{step.label}`. Customer renders only label.
- **F5** (INV-20): `emptyValues.ts:30-46` defaults all `cost_*` fields to `0`. Money inputs should start empty (`null`), letting user type without deleting a phantom `0`. `price_ron` already `null` — make cost_* consistent.

**List**
- **L1**: `CarsList.tsx` uses client-side pagination (`currentPage` state, lines 131-150). No `IntersectionObserver` sentinel. Caps at ~200 rows. Customer pattern: IntersectionObserver at CustomersList:77-92 with `hasMore / onLoadMore / isFetchingNextPage` wired through. At inventory scale (500+ cars), client pagination degrades.
- **L2**: Batch bar inlined in `CarsList.tsx:353-410` (~60 lines). Customer has `CustomersBatchBar.tsx`. Extract.

**Detail page**
- **D1** (INV-39): Status change activity copy. `useCarMutations.ts:296` writes `"Inventar status: ${CAR_STATUS_LABELS[status]}"`. Must become `"Mașină actualizată: ${label}"` (feminine — mașină is feminine). `CarDetailsPage.tsx:130-143` status-change handler does NOT call `logActivity` at all — only toasts. Mutations do log, but on page-level status change the path is inline update, not through `useCarMutations.updateCar`.
- **D2** (INV-1): `CarDetailsPage.tsx:148-195` sidebar General section is a flat 12-item array. Customer's `useCustomerDetailPageHeader` splits into labeled groups. Cars needs: `General` (info / note / activitate) + `Comercial` (vânzări, rezervări, test-drive) + `Istoric` (service, facturi, documente) + module-specific (echipament, financiar, sarcini).
- **D3** (INV-25): `CarInfoTab.tsx:437` uses `StickyNote` icon on the Note section inside Info card. Must be `MessageSquare`. **Already fixed 2026-04-17** (pre-slice-3 patch alongside Tasks/Deal/ActivityFeed/TestDrive StickyNote sweep).
- **D4** (INV-4): **11 card headers** across 10 detail-tab files miss `h-8` (grep-verified): `CarInfoTab.tsx:186`, `CarSalesTab.tsx:79`, `CarNotesTab.tsx:50`, `CarTestDrivesTab.tsx:406`, `CarDocumentsTab.tsx:539`+`:612`, `CarTasksTab.tsx:227`, `CarServiceTab.tsx:277`, `CarReservationsTab.tsx:336`, `CarEquipmentDetailTab.tsx:100`, `CarInvoicesTab.tsx:101`. Only `CarActivityTab.tsx:310` already has `h-8`. All 11 must become `flex items-center justify-between mb-4 h-8`. (Plus 2 more in CarInfoTab at :299 and :436 per prior audit — confirm via grep during slice.)
- **D5** (INV-26): `CarNotesTab.tsx:55` Add button uses `size="xs"`. Must be `size="sm"` + explicit `className="h-8 text-sm"` (matches INV-4 header height).
- **D6** (INV-42): Cars has NO `CAR_ACTION_CONFIG` currently. Must add one in `CarDetailsPage.tsx` mirroring `TASK_ACTION_CONFIG` at `src/pages/tasks/TaskDetailPage.tsx:70-79` with the FULL set:
  - `status_changed: { icon: Car, bg: 'bg-blue-500' }` (INV-42 entity icon)
  - `created: { icon: FileText, bg: 'bg-emerald-500' }`
  - `updated: { icon: Pencil, bg: 'bg-amber-500' }`
  - `note_created: { icon: MessageSquare, bg: 'bg-purple-500' }` (INV-25 updated 2026-04-17)
  - `note_updated: { icon: Pencil, bg: 'bg-purple-500' }`
  - `note_deleted: { icon: Trash2, bg: 'bg-red-500' }`
  - Cars-specific: `reserved: { icon: Calendar, bg: 'bg-orange-500' }`, `reservation_cancelled: { icon: CalendarX, bg: 'bg-slate-500' }`, `sold: { icon: CheckCircle2, bg: 'bg-green-500' }` (verify exact `action_type` literals against `useCarMutations.ts` logActivity calls).
  - Plus matching `CAR_ACTION_FILTER_OPTIONS` for the Activity tab filter popover (mirror `TASK_ACTION_FILTER_OPTIONS`).
- **D7** (INV-21 extended): `src/components/cars/ShareCarDialog.tsx:71` hardcodes `shareQueryKey = ['car-shares', car.id]`. Must switch to `queryKeys.carShares(car.id)` in same commit as the Slice 1 `useCarShare.ts` normalization — otherwise dialog invalidations miss.
- **D8 (KPI grid)**: `CarsKpiCards.tsx` has 6 KPI cards in `grid-cols-2 md:grid-cols-3 lg:grid-cols-6`. Customer uses 5 + `[&>*:last-child]:col-span-2 md:[&>*:last-child]:col-span-1`. **Decision**: keep 6 cards (inventory has more legitimate dimensions — status, total value, available, reserved, sold, alerts). Verify mobile wrap is clean; if awkward, bump `md:grid-cols-3` to `md:grid-cols-2` and let `lg:grid-cols-6` handle wide viewports.
- **D9** (INV-26 extended): `CarDocumentsTab.tsx:544` Add button uses `size="xs"` — same pattern as CarNotesTab:55. Both fix to `size="sm"` + `className="h-8 text-sm"` in Slice 3.
- **D10** (INV-27): `CarNotesTab.tsx:66` `<Textarea>` lacks `bg-muted/30` class. Customer NotesTab:84 has it explicit. Add it in Slice 3.
- **D11** (INV-18 minor): `CarsFilters.tsx:1130` mobile batch buttons use `h-8`; Customer batch buttons use `h-9`. Minor visual inconsistency. Align to Customer's `h-9` for mobile batch context (batch FAB is typically taller for finger targets). Slice 5.
- **D12** (INV-16): `CarFormContent.tsx` TabsContent uses `space-y-5 mt-4` at 6 locations (:194, :379, :770, :1536, :2121, :2131). Customer canonical is `mt-0 data-[state=active]:flex data-[state=active]:flex-col data-[state=active]:gap-5`. Cars mixes `space-y-5` (margin-based) + `mt-4` (extra top margin). Fix in Slice 4 — replace all 6 with the flex+gap pattern.

### 3.3 DB state
- Activity writes use `entity_type: 'cars'` (plural, correct per INV-6).
- `car_history` table **does NOT exist** — per §4.1, we write to existing `activity_log` instead (no new table).
- `car_notes` → activity currently via manual `logActivity` in `useCarNotes` (Pattern B). Slice 2 replaces this with a DB trigger writing to `activity_log` + removes the manual call in the same commit.
- Legacy status-change descriptions: `"Inventar status: <label>"`. ~44+ rows estimated. Need backfill migration rewriting to `"Mașină actualizată: <label>"`.

### 3.4 Invariants needing explicit per-tab verification during slices

Flagged by the plan review as silently trusted rather than verified. Each MUST be explicitly checked during the slice touching the relevant surface:

- **INV-10** uploaded-media row (thumbnail + file_name + file_size + calendar + date) — `CarDocumentsTab`. Slice 5.
- **INV-11** no "Nicio X" placeholder when upload CTA is visible — `CarDocumentsTab`. Slice 5.
- **INV-17** form section card pattern (`flex flex-col gap-4 … p-5` + bare `<h3>`, NOT detail-tab header pattern) — every section card inside Cars form tabs. Slice 4.
- **INV-18** input height uniformity (every `<Input>`, `<Select>`, `<CommandInput>`, `<DateTimePicker>` inside form files). Slice 4 grep guard: `rg "h-11" src/components/cars/ src/features/car-form/` → 0 (except Global Search palette).
- **INV-28** unified upload dropzone (one `<div>` with `cn()` for drag state, no separate overlay) — `CarDocumentsTab`. Slice 5.
- **INV-30** stacked DetailRow pattern in `CarFinancialsTab`, `CarEquipmentDetailTab`, any other info-style card. Slice 3.
- **INV-31** Info tab = ONE catchall card (no peer cards for related entities). Slice 3.
- **INV-33** internal sections use FieldGrid bare pattern (clickable header + ChevronDown rotation + grid transition). Slice 3.
- **INV-34** upload dropzone parent = block (NOT `flex flex-col gap-…`). Slice 5.

### 3.5 Additional drift surfaced by review

- **INV-39 "Mașină actualizată" dual-use**: `useCarMutations.ts:310` already uses this prefix for non-status updates with payload `${car.make} ${car.model}`. After Slice 2, status changes also use it with payload `${statusLabel}`. Same prefix, different payload semantics — acceptable; document in commit message.
- **`handleStatusChange` must route through `useCarMutations.updateCar`**, not raw `supabase.from('cars').update(...)`. Raw call bypasses logActivity order (INV-9). Slice 3 grep guard: `rg "from\('cars'\).update" src/pages/cars/CarDetailsPage.tsx` → 0.
- **Sidebar order INV-1 strict**: new General section MUST have `info, note, activitate` as the FIRST THREE ids in that order (not just grouped), before any `Comercial`/`Istoric`/`Module` sections.

## 4. Architecture decisions

### 4.1 INV-41 wiring — DB trigger into existing `activity_log`

**Decision**: Add PL/pgSQL trigger on `car_notes` INSERT/UPDATE/DELETE that writes rows directly into the existing `activity_log` table (with `entity_type='cars'`, `action_type` ∈ `note_created|note_updated|note_deleted`). Remove the manual `logActivity` calls from `useCarNotes`. Do NOT create a `car_history` table.

**Rationale**:
- Cars activity feed already reads from `activity_log` (via `useCarActivityLog`). Keeping the same source = zero feed rewrite, zero UI changes.
- Trigger is atomic with the INSERT — cannot be bypassed by bulk imports, admin tools, or SQL-direct paths.
- Diverges from Tasks pattern (dedicated `task_history`) but matches Customer pattern (notes in `activity_log`). Cars has always been activity_log-based, so Customer parity is the right fit.
- Single migration: trigger function + 3 triggers + optional backfill for pre-existing notes that don't yet have activity rows.

**Cost**:
- One migration file with `log_car_note_event()` function + triggers.
- Backfill: `INSERT INTO activity_log SELECT ... FROM car_notes WHERE NOT EXISTS (SELECT 1 FROM activity_log WHERE entity_type='cars' AND entity_id=car_notes.car_id AND action_type='note_created' AND created_at = car_notes.created_at)`. Idempotent via NOT EXISTS.
- No CHECK constraint change — `activity_log.action_type` is free text (verify this; if constrained, add the values).

### 4.2 Grid view — keep

**Decision**: `CarsGridView` stays. Audit the CARD styling inside it vs DESIGN-SYSTEM §2.1 for consistency, but the feature itself is legitimate domain UX.

**Rationale**: Inventory is visual-first (photos, price, specs at a glance). Customer is text-only data — grid has no value there. Don't force uniformity where the domain diverges.

### 4.3 Batch bar — extract

**Decision**: Move `CarsList.tsx:353-410` into `src/components/cars/CarsBatchBar.tsx`, mirror `CustomersBatchBar` shape.

**Rationale**: File is already 500+ lines. Extraction → test boundary + readability. No separate slice — bundle with list slice.

### 4.4 Slice ordering — bottom-up (foundation first)

Default clone-crud-module skill order is detail → form → list → design. For Cars the biggest correctness bugs live in HOOKS, consumed by every surface. We invert:

1. **Hooks foundation** (abortSignal, symmetric snapshot/rollback, queryKey normalization)
2. **DB migrations** (INV-39 backfill + INV-41 trigger + expand action_check)
3. **Detail page** (INV-1/4/25/26/32/39/42)
4. **Form** (context split + INV-22/37/38/20)
5. **List** (IntersectionObserver + batch bar extract + KPI grid if needed)
6. **Final audit + cleanup** (grep guards, unused code, regression check)

After each slice: `tsc` + `vitest` + per-tab browser verify on :8080. Stop for user confirmation.

## 5. Acceptance criteria

- `npx tsc --noEmit` → 0 errors.
- `npx vitest run` → ≥ 1090 tests green (no regression from current).
- `npx playwright test` (for routes touched) → green.
- Browser verify on `http://localhost:8080/masini`:
  - List: infinite scroll loads more on scroll (no pagination buttons), no console errors.
  - Detail: each of 12 tabs loads without error; status change logs to Activity feed live (no manual refresh); notes created from NotesTab appear in Activity feed within one refetch.
  - Form (create + edit): tab switching preserves field values; stepper single-line labels; cost inputs start empty.
- Grep guards pass:
  - `rg "setTimeout.*refetchQueries" src/hooks/useCar*.ts` → zero.
  - `rg "StickyNote" src/pages/cars/ src/components/cars/` → zero.
  - `rg "overflow-x-auto scrollbar-primary" src/components/cars/CarFormContent.tsx` → zero.
  - `rg "min-w-\[24px\]" src/components/cars/CarFormContent.tsx` → zero.
  - `rg "queryFn: async \(\)" src/hooks/useCar*.ts` → zero (every queryFn takes `{ signal }`).
- DB state:
  - `supabase_migrations.schema_migrations` contains the new migration versions.
  - `SELECT COUNT(*) FROM activity_log WHERE description LIKE 'Inventar status:%'` → zero post-backfill.
  - Trigger `trigger_log_car_note_insert` (and `_update`, `_delete`) exist on `car_notes`.
  - `SELECT COUNT(*) FROM activity_log WHERE entity_type='cars' AND action_type='note_created'` ≥ `SELECT COUNT(*) FROM car_notes` (every note has a matching activity row via backfill + trigger).

## 6. Out-of-scope (explicit)

- Refactoring `ImageGalleryUploader`, `ItpRcaBadge`, `SoldCascadeDialog`, `IncidentServiceOrderDialog`, `ShareCarDialog`, `CarReserveDialog`, `CarDetailsSheet` — these are legitimate Cars-domain features with no Customer equivalent.
- Changing `CarStatusBadge` or `ItpRcaBadge` styling beyond what DESIGN-SYSTEM §2.1 requires.
- Adding `CarsDesktopTable` / `CarsMobileCards` as separate components (current monolith `CarsList` already handles the split via `lg:hidden` / `hidden lg:block` — extract only if readability blocks plan 5).
- Rewriting the Zod schema (it uses `superRefine` correctly per INV-2).
- Migrating Sales/Pipeline/Contracts/TestDrive copy — separate initiatives, tracked in `project_next_session.md`.

## 7. Risks

- **Backfill counts**: The `"Inventar status:"` backfill may touch >44 rows (DB audit sampled, not exhaustive). Use `RETURNING id` to verify count matches expectation.
- **Double-logging window**: Between the trigger migration landing and the `logActivity` removal from `useCarNotes`, every note creates TWO activity rows. Ship both in the same migration+code commit (Slice 2) — never across two commits. **Also**: do NOT touch `useCarNotes` in Slice 1 with a "TODO: remove in Slice 2" marker — that ships a zero-logging window if Slice 2 is delayed. Keep `useCarNotes` unchanged until Slice 2's atomic commit.
- **Supabase types regen diff**: `npx supabase gen types` in Slice 2 picks up ALL remote schema drift since last regen, not just Cars. Review the diff; if changes touch tables outside `car_notes`/`activity_log`/`cars`, escalate — may be unrelated remote drift.
- **Search-strategy transition UX** (Slice 5): option (c) "flat hook when search active, paginated otherwise" causes IntersectionObserver to mount/unmount on search toggle. Scroll position resets on clearing search. Acceptable UX but must be explicitly verified in browser — if user dislikes, fall back to option (b) with `CREATE EXTENSION unaccent` + server-side ILIKE.
- **Cross-module cache invalidation**: Sales + Pipeline + TestDrive invalidate `queryKeys.cars`. Changes to `useCarMutations.invalidateRelated` must stay broad-prefix (INV-21), else those consumers see stale data.
- **IntersectionObserver + search filter interaction**: Cars search uses client-side diacritic-insensitive matching on already-loaded rows (`useCars:191-222`). Moving to keyset/server pagination requires moving search server-side too, or restricting search to the currently-loaded window. TBD in plan's list slice.

## 8. Estimated effort

- Slice 1 (Hooks): 3-4h
- Slice 2 (DB): 1-2h
- Slice 3 (Detail page): 3-4h
- Slice 4 (Form): 3-4h
- Slice 5 (List): 4-6h (infinite-scroll migration has the search-filter interaction to resolve)
- Slice 6 (Audit + cleanup): 1-2h

Total: ~15-22h of engineering + review time. Realistic: 2-3 sessions.
