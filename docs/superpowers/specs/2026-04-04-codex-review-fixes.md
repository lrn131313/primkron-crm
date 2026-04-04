# Codex Review Fixes — Spec

Findings from 4 subagent comparisons + 4 hexa reviewers comparing Codex's work against Customers gold standard.

## CRITICAL (must fix)

### C1: Service — No react-hook-form / Zod
`useServiceForm.ts` uses 12 separate `useState` variables. No Zod schema, no declarative validation, no `formState.isDirty`.
**Fix:** Rewrite to use `useForm + zodResolver` like all other modules.

### C2: Service — ServiceFormDialog extra layer
`ServiceFormDialog.tsx` sits between page and shell, breaking 3-layer architecture.
**Fix:** Page → Shell + Content directly. Dialog mode via shell `mode` prop.

### C3: Service — isDirty incomplete
`useServiceForm.ts:293` — excludes `status`, `priority`, `carId`, `currency`, `exchangeRate`, `estimatedCompletion`.
**Fix:** Include all mutable fields (or use RHF `formState.isDirty` after C1 rewrite).

### C4: Pipeline — teamMembers in useEffect deps causes reset loop
`useDealForm.ts:185` — `teamMembers` array ref changes on every refetch, triggers `form.reset()`, overwrites user's in-progress edits.
**Fix:** Remove `teamMembers` from deps. Set `assigned_to` only once via a `useRef` flag.

## IMPORTANT (should fix)

### I1: Pipeline + Sales — No mid-tab Save for edit mode
Gold standard shows Save button on intermediate tabs when editing.
**Fix:** Add conditional Save button when entity exists and activeTab !== lastTab.
Files: `DealFormShell.tsx:105`, `SaleFormShell.tsx:99`

### I2: Pipeline + Sales — Stepper skip without validation
`goToNextTab` advances unconditionally. User can skip required fields.
**Fix:** Validate current tab fields before advancing (like `validateContactTab` in CustomerFormShell).

### I3: Service + Sales — Missing beforeunload protection
Browser refresh loses all form data without warning.
**Fix:** Add `useEffect` with `window.beforeunload` when form is dirty.
Files: `useServiceForm.ts`, `useSaleForm.ts`

### I4: Pipeline — rounded-xl on cards
`DealBasicTab.tsx:58`, `DealCommercialTab.tsx:24`, `DealNotesTab.tsx:19,64` — violates `rounded-md` design system rule.
**Fix:** Replace `rounded-xl` → `rounded-md` in all tab components.

### I5: Pipeline — FormLabel outside FormItem context
`DealNotesTab.tsx:71` — accessibility bug, label unlinked from textarea.
**Fix:** Wrap in `FormField`/`FormItem` or use plain `<label>`.

### I6: 3 list modules — batch guard missing `|| allPageSelected`
`ServiceList.tsx:419`, `TasksList.tsx:455`, `TestDriveHistoryTable.tsx:374`
**Fix:** Change `someSelected ?` → `(someSelected || allPageSelected) ?`

### I7: ServiceIndex — auto-load-more loop defeats pagination
`ServiceIndex.tsx:55-58` — `useEffect` fetches all pages, making pagination useless.
**Fix:** Remove auto-load-more. Use proper client-side pagination like CustomersList.

### I8: TasksIndex — missing diacritics
`TasksIndex.tsx:378-423` — "Esti sigur", "Anuleaza", "Sterge" instead of "Ești sigur", "Anulează", "Șterge".
**Fix:** Add proper Romanian diacritics.

## MINOR (nice to have)

- SalesList mobile card buttons h-8 w-8 → h-7 w-7
- ServiceList car name cell missing `text-muted-foreground`
- TestDriveHistoryTable SelectContent missing `[&_*]:!text-xs`
- PipelineList batch delete button missing Trash2 icon
- SalesIndex dead `contracts` prop on SalesList
- `stepIdx` redundant in DealFormContent + TaskFormContent
- Dual export aliases TABS/DEAL_FORM_TABS
- `availableCars` + `hasUnsavedChanges` fără useMemo
- Service submit logic in page instead of hook
- Tasks schema in component file instead of hook

## Order

1. C4 (Pipeline reset bug — data loss)
2. I4 + I5 (Pipeline design/a11y — quick fixes)
3. I6 + I8 (List views — batch guard + diacritics — quick)
4. I7 (ServiceIndex auto-load — quick)
5. I1 + I2 + I3 (Shell/hook patterns — medium)
6. C1 + C2 + C3 (Service rewrite — large, separate session)
7. Minor fixes (batch)
