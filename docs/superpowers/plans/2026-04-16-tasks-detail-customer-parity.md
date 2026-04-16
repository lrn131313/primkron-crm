# Tasks Detail Page — Customer Parity Fix Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bring Tasks detail page to full Customer detail-page parity (spacing, icons, button styling, note input, entry cards, upload zone). Remove two dead-weight tabs (Istoric, Comentarii, Dependențe) and their backend.

**Architecture:** Surgical edits to `src/pages/tasks/TaskDetailPage.tsx`, `useTaskDetailPageHeader.tsx`, `TaskNotesTab.tsx`, `TaskAttachments.tsx`, `TaskInfoDetailTab.tsx`. Hard-delete `TaskComments.tsx`, `useTaskComments.ts`, `TaskDependencies.tsx`, `useTaskDependencies.ts` + their SQL migrations (reverted via `DROP TABLE` migrations). Zero public-API changes for surviving hooks.

**Tech Stack:** React 18 · Vite · TypeScript · TailwindCSS · shadcn/ui · TanStack Query v5 · Supabase · Vitest · Playwright

**Reference gold standard:** `src/pages/customers/CustomerDetailsPage.tsx` and its tab components.

**Gap source:** Explore agent report (2026-04-16) — 9 gaps + card-header compliance violations.

---

## Pre-Flight

- [ ] **Step 0.1: Refresh GitNexus index**

Run: `npx gitnexus analyze --skip-agents-md --embeddings`
Expected: clean reindex (current index is 5 commits stale)

- [ ] **Step 0.2: Baseline checks**

Run in parallel:
```bash
npx tsc --noEmit
npx vitest run
```
Expected: 0 tsc errors, 1090/1090 tests green (1 skipped). Quote both summary lines before proceeding.

- [ ] **Step 0.3: Impact analysis on removal targets**

Run:
```
gitnexus_impact({target: "TaskComments", direction: "upstream"})
gitnexus_impact({target: "TaskDependencies", direction: "upstream"})
gitnexus_impact({target: "useTaskComments", direction: "upstream"})
gitnexus_impact({target: "useTaskDependencies", direction: "upstream"})
```
Expected: callers limited to `TaskDetailPage.tsx` + `useTaskDetailPageHeader.tsx`. If anything else imports them, STOP and escalate.

---

## Task 1: Remove Istoric tab (duplicate of Activitate)

**Files:**
- Modify: `src/pages/tasks/useTaskDetailPageHeader.tsx`
- Modify: `src/pages/tasks/TaskDetailPage.tsx`

- [ ] **Step 1.1: Remove Istoric sidebar entry**

In `src/pages/tasks/useTaskDetailPageHeader.tsx`:
- Delete the sidebar item `{ id: 'istoric', label: 'Istoric', Icon: ClipboardList }` (≈ line 86)
- Remove `ClipboardList` from the `lucide-react` import if no longer used
- Remove any `istoric`-related count or memoization

- [ ] **Step 1.2: Remove Istoric from tab config**

In `src/pages/tasks/TaskDetailPage.tsx`:
- Remove `'istoric'` from the `VALID_TABS` array (≈ line 69)
- Remove the tab-content definition `{ id: 'istoric', content: <TaskHistory … /> }` (≈ line 409)
- Remove the `TaskHistory` import if no other tab uses it
- If `TaskHistory` component is now orphaned, delete `src/components/tasks/TaskHistory.tsx` and run `grep` to confirm no other consumer

- [ ] **Step 1.3: Verify**

Run:
```
npx tsc --noEmit
npx vitest run
```
Expected: 0 errors, all tests pass. No `istoric` string in src/pages/tasks/**.

- [ ] **Step 1.4: Commit**

```bash
git add src/pages/tasks/ src/components/tasks/
git commit -m "refactor(tasks): remove duplicate Istoric tab (Activitate covers it)"
```

---

## Task 2: Remove Comentarii feature (frontend + DB)

**Files:**
- Delete: `src/components/tasks/TaskComments.tsx`
- Delete: `src/hooks/useTaskComments.ts`
- Modify: `src/pages/tasks/TaskDetailPage.tsx`
- Modify: `src/pages/tasks/useTaskDetailPageHeader.tsx`
- Create: `supabase/migrations/<timestamp>_drop_task_comments.sql`

- [ ] **Step 2.1: Remove frontend usage**

In `src/pages/tasks/TaskDetailPage.tsx`:
- Remove `import { TaskComments } from '@/components/tasks/TaskComments'` (line 44)
- Remove `'comentarii'` from `VALID_TABS` (line 70)
- Remove `{ id: 'comentarii', content: <TaskComments taskId={task.id} /> }` (line 410)

In `src/pages/tasks/useTaskDetailPageHeader.tsx`:
- Remove the `comentarii` sidebar item (lines 94-98)
- Remove any unused icon import and `commentsCount` wiring

- [ ] **Step 2.2: Delete source files**

```bash
git rm src/components/tasks/TaskComments.tsx
git rm src/hooks/useTaskComments.ts
```

- [ ] **Step 2.3: Write drop migration**

Create `supabase/migrations/20260416120001_drop_task_comments.sql`:

```sql
-- Remove task_comments (feature superseded by task_notes)
drop table if exists public.task_comments cascade;
```

- [ ] **Step 2.4: Apply migration**

Run: `npx supabase db push` (or equivalent Supabase CLI command wired in this repo)
Expected: migration applied, table gone.

- [ ] **Step 2.5: Regenerate types**

Run the project's Supabase type-gen command (see MEMORY.md `reference_credentials.md`).
Expected: `src/integrations/supabase/types.ts` no longer contains `task_comments`.

- [ ] **Step 2.6: Verify**

```
npx tsc --noEmit
npx vitest run
grep -r "task_comments\|TaskComments\|useTaskComments\|comentarii" src/ supabase/migrations/ | grep -v drop_task_comments
```
Expected: 0 tsc errors, all tests pass, grep returns nothing.

- [ ] **Step 2.7: Commit**

```bash
git add -A
git commit -m "feat(tasks): remove Comentarii feature (superseded by Note)"
```

---

## Task 3: Remove Dependențe feature (frontend + DB)

**Files:**
- Delete: `src/components/tasks/TaskDependencies.tsx`
- Delete: `src/hooks/useTaskDependencies.ts`
- Modify: `src/pages/tasks/TaskDetailPage.tsx`
- Modify: `src/pages/tasks/useTaskDetailPageHeader.tsx`
- Create: `supabase/migrations/<timestamp>_drop_task_dependencies.sql`

- [ ] **Step 3.1: Remove frontend usage**

In `src/pages/tasks/TaskDetailPage.tsx`:
- Remove `TaskDependencies` import (line 29)
- Remove `'dependente'` from `VALID_TABS` (line 72)
- Remove the `{ id: 'dependente', … }` tab config (line 412)

In `src/pages/tasks/useTaskDetailPageHeader.tsx`:
- Remove the `dependente` sidebar item (line 105)
- Remove `GitBranch` icon import if orphaned

- [ ] **Step 3.2: Delete source files**

```bash
git rm src/components/tasks/TaskDependencies.tsx
git rm src/hooks/useTaskDependencies.ts
```

- [ ] **Step 3.3: Write drop migration**

Create `supabase/migrations/20260416120002_drop_task_dependencies.sql`:

```sql
-- Remove task_dependencies + circular-dep trigger
drop trigger if exists trigger_check_circular_dependency on public.task_dependencies;
drop function if exists public.check_circular_dependency() cascade;
drop table if exists public.task_dependencies cascade;
```

- [ ] **Step 3.4: Apply + regen types**

Same as 2.4 + 2.5.

- [ ] **Step 3.5: Verify**

```
npx tsc --noEmit
npx vitest run
grep -rE "task_dependencies|TaskDependencies|useTaskDependencies|dependente|GitBranch" src/ | grep -v drop_task_dependencies
```
Expected: 0 errors, all tests pass, grep returns nothing task-related (GitBranch may remain in unrelated modules — inspect).

- [ ] **Step 3.6: Commit**

```bash
git add -A
git commit -m "feat(tasks): remove Dependențe feature"
```

---

## Task 4: Fix sidebar Note icon (StickyNote → MessageSquare)

**Files:**
- Modify: `src/pages/tasks/useTaskDetailPageHeader.tsx`

- [ ] **Step 4.1: Swap icon import**

```ts
// Before
import { StickyNote, … } from 'lucide-react';
// After
import { MessageSquare, … } from 'lucide-react';
```

- [ ] **Step 4.2: Update sidebar item**

Change the `note` item's `Icon: StickyNote` → `Icon: MessageSquare` (≈ line 84).

- [ ] **Step 4.3: Verify + commit**

```
npx tsc --noEmit
```

```bash
git add src/pages/tasks/useTaskDetailPageHeader.tsx
git commit -m "fix(tasks): align Note sidebar icon to Customer parity (MessageSquare)"
```

---

## Task 5: Fix tab-header action buttons (variant + text + spacing)

Customer gold standard: default primary variant, short noun label, `h-8 text-sm`, header wrapper `flex items-center justify-between mb-4 h-8`.

**Files:**
- Modify: `src/components/tasks/TaskNotesTab.tsx`
- Modify: `src/components/tasks/TaskAttachments.tsx`

- [ ] **Step 5.1: TaskNotesTab — button variant + text**

At line ≈ 55-63, replace:

```tsx
<Button variant="outline" size="sm" className="h-8 text-sm" onClick={…}>
  <Plus className="h-3.5 w-3.5 mr-1" />Adaugă notă
</Button>
```

with:

```tsx
<Button size="sm" className="h-8 text-sm" onClick={…}>
  <Plus className="h-3.5 w-3.5 mr-1" />Notă
</Button>
```

- [ ] **Step 5.2: TaskNotesTab — header wrapper includes h-8**

At line ≈ 50, ensure the header `div` class is exactly:
`flex items-center justify-between mb-4 h-8`
(currently missing `h-8`).

- [ ] **Step 5.3: TaskAttachments — button variant + text**

At line ≈ 177-190, replace:

```tsx
<Button variant="outline" size="sm" className="h-8 text-sm gap-1.5 rounded-md" onClick={…}>
  {uploadAttachment.isPending ? <Loader2 … /> : <Upload … />}
  {uploadAttachment.isPending ? 'Se încarcă...' : 'Încarcă'}
</Button>
```

with:

```tsx
<Button size="sm" className="h-8 text-sm" onClick={…} disabled={uploadAttachment.isPending}>
  {uploadAttachment.isPending
    ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />
    : <Plus className="h-3.5 w-3.5 mr-1" />}
  {uploadAttachment.isPending ? 'Se încarcă...' : 'Atașament'}
</Button>
```

(Import `Plus` from `lucide-react` if not already.)

- [ ] **Step 5.4: TaskAttachments — header wrapper mb-4**

At line ≈ 167, change class from `flex items-center justify-between h-8` to `flex items-center justify-between mb-4 h-8`.

- [ ] **Step 5.5: Verify**

```
npx tsc --noEmit
npx vitest run
```

- [ ] **Step 5.6: Commit**

```bash
git commit -am "fix(tasks): align tab action buttons to Customer parity (variant, text, header h-8+mb-4)"
```

---

## Task 6: Fix Note input + note entry card background (`bg-muted/30`)

**Files:**
- Modify: `src/components/tasks/TaskNotesTab.tsx`

- [ ] **Step 6.1: Collapsed-input background**

At line ≈ 113-120, change:
- `bg-background` → `bg-muted/30`
- `hover:bg-muted/30` → `hover:bg-muted/50`

Final:
```tsx
className="w-full flex items-center gap-3 rounded-md border border-border/60 bg-muted/30 px-3 h-10 text-sm text-muted-foreground hover:border-border hover:bg-muted/50 transition-colors text-left"
```

- [ ] **Step 6.2: Expanded textarea background**

At line ≈ 71-88, add `className="bg-muted/30"` to the `<Textarea>`.

- [ ] **Step 6.3: Note entry card background**

At line ≈ 138-141, change the entry wrapper class:
- `bg-background` → `bg-muted/30`

- [ ] **Step 6.4: Verify + commit**

```
npx tsc --noEmit && npx vitest run
```

```bash
git commit -am "fix(tasks): align note input and entry card backgrounds to Customer (bg-muted/30)"
```

---

## Task 7: Fix first-tab spacing (Info)

Customer Info tab has ~0px overhead because it disables KPIs. Task carries 40px KPI padding + extra `space-y-5` + `gap-5` grid = ~60px too much.

**Files:**
- Modify: `src/pages/tasks/TaskDetailPage.tsx`
- Modify: `src/components/tasks/TaskInfoDetailTab.tsx`

Decision: keep Task KPIs (they're useful) but reduce their top padding, and align Info tab internal spacing to `gap-3`.

- [ ] **Step 7.1: Reduce KPI strip padding**

In `src/components/detail-pages/DetailPageKPIs.tsx` — DO NOT edit shared component. Instead in `TaskDetailPage.tsx`, if the component accepts a `className` override, pass `className="px-4 pt-2 mb-3"`. Otherwise:

Option A (preferred): add a `className` prop to `DetailPageKPIs` that overrides default padding; pass `pt-2 mb-3` from Task only. Customer passes nothing (KPIs already hidden) so no regression.

Option B: skip this change, and drop the `space-y-5` instead (Step 7.2) — may be sufficient on its own.

Pick Option A. Edit `DetailPageKPIs.tsx` signature to accept optional `className?: string` and merge via `cn(defaultClasses, className)`.

- [ ] **Step 7.2: Tighten Info-tab wrapper spacing**

In `src/components/tasks/TaskInfoDetailTab.tsx` line ≈ 146-147:
- Outer wrapper: remove `space-y-5` (or reduce to `space-y-3`)
- Grid: `gap-5` → `gap-3`

Match Customer's `grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-3 items-start` pattern where applicable.

- [ ] **Step 7.3: Browser verify**

Start dev server on port 8080, open `/sarcini/:id`. Compare visual top-gap to `/clienti/:id`. Use Brave DevTools MCP to capture both pages; confirm gap above first card matches within ~4px.

- [ ] **Step 7.4: Commit**

```bash
git commit -am "fix(tasks): reduce Info-tab top spacing to match Customer gold standard"
```

---

## Task 8: Align Attachments upload card to Customer Documents upload

Customer uses a single dropzone `div` with conditional drag state. Task has a separate overlay + different bg + different max size. Target: match Customer UX; keep Task's 10MB limit (backend constraint) but match the copy pattern.

**Files:**
- Modify: `src/components/tasks/TaskAttachments.tsx`

- [ ] **Step 8.1: Unify dropzone**

Replace the split "drag overlay" + "not dragging" blocks (lines ≈ 204-245) with a single dropzone that mirrors Customer's `DocumentsTab.tsx` uploader (lines 324-421):

```tsx
<div
  role="button"
  tabIndex={0}
  aria-label="Zona de upload fișiere"
  onClick={() => fileInputRef.current?.click()}
  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click(); }}
  onDragOver={…}
  onDragLeave={…}
  onDrop={…}
  className={cn(
    'relative border-2 border-dashed rounded-xl bg-muted/30 py-8 px-6 text-center transition-all duration-200 cursor-pointer',
    isDragging
      ? 'border-primary bg-primary/5 scale-[1.01]'
      : 'border-muted-foreground/20 hover:border-primary/40 hover:bg-muted/30',
    uploadAttachment.isPending && 'pointer-events-none opacity-60'
  )}
>
  <div className="flex flex-col items-center gap-3">
    <div className="h-10 w-10 rounded-full flex items-center justify-center transition-colors bg-muted">
      <Upload className={cn('h-5 w-5 transition-colors', isDragging ? 'text-primary' : 'text-muted-foreground')} />
    </div>
    <div>
      <p className="text-sm text-foreground">
        <span className="font-medium text-primary">Alege fișiere</span> sau trage aici
      </p>
      <p className="text-xs text-muted-foreground mt-1">
        PDF, DOCX, XLSX, JPG, PNG · max 10MB
      </p>
    </div>
  </div>
</div>
```

Keep Task's 10MB limit in the copy. Format order `PDF, DOCX, XLSX, JPG, PNG` matches Customer.

- [ ] **Step 8.2: Remove redundant drag overlay**

Delete the `{isDragging && <div … "Eliberează pentru a încărca" … />}` block — the unified dropzone handles drag state via className.

- [ ] **Step 8.3: Entry-card visual alignment (optional but listed)**

Customer document cards use `bg-muted/30 rounded-md border border-border/60 p-3` per row and hide actions until hover. Task attachments use a flat list inside a bordered container with always-visible actions. 

Decision: keep Task's flat-list layout (it scales better for many attachments) but make action buttons follow the same hover pattern:

At line ≈ 298 on the actions wrapper, add class `sm:opacity-0 sm:group-hover:opacity-100 transition-opacity`. Ensure parent row has `group` class.

- [ ] **Step 8.4: Browser verify**

Upload a file; drag a file over the zone; hover an attachment. Confirm visual parity w/ Customer Documents tab.

- [ ] **Step 8.5: Verify + commit**

```
npx tsc --noEmit && npx vitest run
```

```bash
git commit -am "fix(tasks): align Atașamente upload zone and row actions to Customer Documents parity"
```

---

## Task 9: Final verification

- [ ] **Step 9.1: Full check**

```bash
npx tsc --noEmit
npx vitest run
npx playwright test
```
Expected: zero errors, all tests green. Quote summary lines.

- [ ] **Step 9.2: Browser parity walkthrough**

On dev server (port 8080), open Customer detail + Task detail side-by-side. For each tab (Info, Note, Activitate, Atașamente):
- Top spacing matches (within ~4px)
- Sidebar icon matches (Note = MessageSquare on both)
- Action button is primary-filled, short noun label
- Note input and entry cards use `bg-muted/30`
- Upload zone matches Customer dropzone pattern

Capture Brave DevTools screenshots + console logs. Zero console errors required.

- [ ] **Step 9.3: GitNexus post-check**

```
gitnexus_detect_changes({scope: "all"})
```
Expected: scope matches the 8 tasks above; no surprise drift.

- [ ] **Step 9.4: Memory update**

Update `memory/project_next_session.md` with Tasks-parity completion notes. Add any new invariants to `feedback_clone_invariants.md` if this session revealed patterns (e.g. "sidebar Note icon is always MessageSquare").

- [ ] **Step 9.5: Push (only on user request)**

Do not push proactively. Await user's explicit `git push` request per CLAUDE.md.

---

## Rollback

All tasks are independent commits — revert a single commit if a task regresses. DB migrations are `drop if exists` + forward-only; to restore a dropped table, re-run the original `add_task_*` migration manually from git history.
