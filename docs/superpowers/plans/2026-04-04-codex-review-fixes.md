# Codex Review Fixes — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix all remaining findings from the Codex review spec (excluding C1-C3 Service rewrite, which is a separate session).

**Architecture:** Small, targeted edits across pipeline, sales, service, tasks, and test-drive modules. Each task is a single-file or single-concern change. Vertical development — edit → tsc → verify → next.

**Tech Stack:** React 18, TypeScript, shadcn/ui, lucide-react, react-hook-form, TailwindCSS

---

### Task 1: ServiceList — add `text-muted-foreground` to car name cell

**Files:**
- Modify: `src/components/service/ServiceList.tsx:527`

- [ ] **Step 1: Edit the car name cell**

Change line 527 from:
```tsx
<TableCell className="text-xs truncate">{carName}</TableCell>
```
to:
```tsx
<TableCell className="text-xs truncate text-muted-foreground">{carName}</TableCell>
```

- [ ] **Step 2: Run tsc**

Run: `npx tsc --noEmit`
Expected: zero errors

---

### Task 2: TestDriveHistoryTable — add `[&_*]:!text-xs` to SelectContent

**Files:**
- Modify: `src/components/test-drives/TestDriveHistoryTable.tsx:326,524`

- [ ] **Step 1: Edit first SelectContent (mobile, ~line 326)**

Change:
```tsx
<SelectContent>
```
to:
```tsx
<SelectContent className="[&_*]:!text-xs">
```

- [ ] **Step 2: Edit second SelectContent (desktop table, ~line 524)**

Same change:
```tsx
<SelectContent>
```
to:
```tsx
<SelectContent className="[&_*]:!text-xs">
```

- [ ] **Step 3: Run tsc**

Run: `npx tsc --noEmit`
Expected: zero errors

---

### Task 3: PipelineList — add Trash2 icon to batch delete button

**Files:**
- Modify: `src/components/pipeline/PipelineList.tsx:1-10,309-317`

- [ ] **Step 1: Add Trash2 to imports**

Change:
```tsx
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  Plus,
  Target,
  X,
} from 'lucide-react';
```
to:
```tsx
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  Plus,
  Target,
  Trash2,
  X,
} from 'lucide-react';
```

- [ ] **Step 2: Add icon to batch delete button**

Change:
```tsx
                      >
                        Șterge
                      </Button>
```
to:
```tsx
                      >
                        <Trash2 className="h-3 w-3 mr-1" />
                        Șterge
                      </Button>
```

- [ ] **Step 3: Run tsc**

Run: `npx tsc --noEmit`
Expected: zero errors

---

### Task 4: useDealForm — remove dual TABS export

**Files:**
- Modify: `src/hooks/useDealForm.ts:28,37`

`TABS` is only used internally in this file. `DEAL_FORM_TABS` is the external export (used by DealFormShell). Remove the alias and rename `TABS` → `DEAL_FORM_TABS` inline.

- [ ] **Step 1: Remove the alias line**

Delete line 37:
```tsx
export const DEAL_FORM_TABS = TABS;
```

- [ ] **Step 2: Rename TABS to DEAL_FORM_TABS throughout the file**

Replace all occurrences of `TABS` with `DEAL_FORM_TABS` in `useDealForm.ts` (the const declaration at line 28, the TabValue type at line 29, and all usages in the hook body).

Line 28:
```tsx
export const DEAL_FORM_TABS = ['basic', 'commercial', 'notes'] as const;
```

Line 29:
```tsx
export type TabValue = (typeof DEAL_FORM_TABS)[number];
```

All other `TABS.indexOf(...)` and `TABS.length` references in the file → `DEAL_FORM_TABS.indexOf(...)` and `DEAL_FORM_TABS.length`.

- [ ] **Step 3: Run tsc**

Run: `npx tsc --noEmit`
Expected: zero errors (DealFormShell already imports `DEAL_FORM_TABS`)

---

### Task 5: DealFormContent + TaskFormContent — remove redundant stepIdx

**Files:**
- Modify: `src/components/pipeline/DealFormContent.tsx:61`
- Modify: `src/components/tasks/TaskFormContent.tsx:36`

Both files use `.map((step, idx) => { const stepIdx = findIndex(...) })` — `stepIdx` always equals `idx` since the array is iterated in order. Replace `stepIdx` with `idx`.

- [ ] **Step 1: Fix DealFormContent.tsx**

Change lines 60-63:
```tsx
        {DEAL_FORM_STEPS.map((step, idx) => {
          const stepIdx = DEAL_FORM_STEPS.findIndex((item) => item.value === step.value);
          const isCompleted = stepIdx < currentIdx;
          const isActive = stepIdx === currentIdx;
```
to:
```tsx
        {DEAL_FORM_STEPS.map((step, idx) => {
          const isCompleted = idx < currentIdx;
          const isActive = idx === currentIdx;
```

- [ ] **Step 2: Fix TaskFormContent.tsx**

Change lines 35-39:
```tsx
        {TASK_FORM_STEPS.map((step, idx) => {
          const stepIdx = TASK_FORM_STEPS.findIndex((item) => item.value === step.value);
          const currentIdx = TASK_FORM_STEPS.findIndex((item) => item.value === activeTab);
          const isCompleted = stepIdx < currentIdx;
          const isActive = stepIdx === currentIdx;
```
to:
```tsx
        {TASK_FORM_STEPS.map((step, idx) => {
          const currentIdx = TASK_FORM_STEPS.findIndex((item) => item.value === activeTab);
          const isCompleted = idx < currentIdx;
          const isActive = idx === currentIdx;
```

Note: TaskFormContent also recalculates `currentIdx` inside the loop — this is inefficient but a separate concern. Only remove `stepIdx`.

- [ ] **Step 3: Run tsc**

Run: `npx tsc --noEmit`
Expected: zero errors

---

### Task 6: useDealForm — wrap availableCars in useMemo

**Files:**
- Modify: `src/hooks/useDealForm.ts:152-154`

- [ ] **Step 1: Ensure useMemo is imported**

Check the React import at the top of the file. If `useMemo` is not already imported, add it.

- [ ] **Step 2: Wrap availableCars in useMemo**

Change:
```tsx
  const availableCars = cars.filter(
    (car) => car.status === 'available' || car.id === deal?.car_id || car.id === defaultCarId
  );
```
to:
```tsx
  const availableCars = useMemo(
    () => cars.filter(
      (car) => car.status === 'available' || car.id === deal?.car_id || car.id === defaultCarId
    ),
    [cars, deal?.car_id, defaultCarId]
  );
```

- [ ] **Step 3: Run tsc**

Run: `npx tsc --noEmit`
Expected: zero errors

---

### Task 7: useSaleForm + useServiceForm — add beforeunload protection

**Files:**
- Modify: `src/hooks/useSaleForm.ts`
- Modify: `src/hooks/useServiceForm.ts`

Pattern from `useCustomerForm.ts:547-555`:
```tsx
useEffect(() => {
  const handleBeforeUnload = (e: BeforeUnloadEvent) => {
    if (form.formState.isDirty) {
      e.preventDefault();
    }
  };
  window.addEventListener('beforeunload', handleBeforeUnload);
  return () => window.removeEventListener('beforeunload', handleBeforeUnload);
}, [form.formState.isDirty]);
```

- [ ] **Step 1: Add beforeunload to useSaleForm.ts**

Add the useEffect after the existing form setup (near the other useEffects). `useSaleForm` uses react-hook-form, so `form.formState.isDirty` is available.

```tsx
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (form.formState.isDirty) {
        e.preventDefault();
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [form.formState.isDirty]);
```

- [ ] **Step 2: Run tsc**

Run: `npx tsc --noEmit`
Expected: zero errors

- [ ] **Step 3: Add beforeunload to useServiceForm.ts**

`useServiceForm` does NOT use react-hook-form (C1 unfixed). It has a manual `isDirty` at line 293. Use that instead:

```tsx
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirty) {
        e.preventDefault();
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);
```

Place it after the `isDirty` definition (after line 300).

- [ ] **Step 4: Run tsc**

Run: `npx tsc --noEmit`
Expected: zero errors

---

### Task 8: DealFormShell — mid-tab Save button on edit mode

**Files:**
- Modify: `src/components/pipeline/DealFormShell.tsx:105-118`

Pattern from CustomerFormShell (gold standard): when `deal` exists (edit mode) and we're NOT on the last tab, show a Save button alongside Continue.

- [ ] **Step 1: Add mid-tab Save button**

Change lines 105-118:
```tsx
                {isLastTab ? (
                  <Button type="submit" size="sm" disabled={isSubmitting}>
                    {isSubmitting ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="mr-2 h-4 w-4" />
                    )}
                    {isSubmitting ? 'Se salvează...' : deal ? 'Salvează' : 'Adaugă Lead'}
                  </Button>
                ) : (
                  <Button type="button" size="sm" onClick={onContinue}>
                    Continuă
                  </Button>
                )}
```
to:
```tsx
                {deal && !isLastTab && (
                  <Button type="submit" size="sm" disabled={isSubmitting}>
                    <Save className="h-4 w-4 mr-2" />
                    {isSubmitting ? 'Se salvează...' : 'Salvează'}
                  </Button>
                )}
                {isLastTab ? (
                  <Button type="submit" size="sm" disabled={isSubmitting}>
                    {isSubmitting ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="mr-2 h-4 w-4" />
                    )}
                    {isSubmitting ? 'Se salvează...' : deal ? 'Salvează' : 'Adaugă Lead'}
                  </Button>
                ) : (
                  <Button type="button" size="sm" onClick={onContinue}>
                    Continuă
                  </Button>
                )}
```

- [ ] **Step 2: Run tsc**

Run: `npx tsc --noEmit`
Expected: zero errors

---

### Task 9: SaleFormShell — mid-tab Save button on edit mode

**Files:**
- Modify: `src/components/sales/SaleFormShell.tsx:99-108`

Same pattern as Task 8. `sale` prop indicates edit mode. Last tab is `'notes'`.

- [ ] **Step 1: Add mid-tab Save button**

Change lines 99-108:
```tsx
                {activeTab === 'notes' ? (
                  <Button type="button" size="sm" onClick={onSubmit} disabled={isSubmitting}>
                    <Save className="h-4 w-4 mr-2" />
                    {isSubmitting ? 'Se salvează...' : sale ? 'Actualizează' : 'Creează vânzarea'}
                  </Button>
                ) : (
                  <Button type="button" size="sm" onClick={onContinue}>
                    Continuă
                  </Button>
                )}
```
to:
```tsx
                {sale && activeTab !== 'notes' && (
                  <Button type="button" size="sm" onClick={onSubmit} disabled={isSubmitting}>
                    <Save className="h-4 w-4 mr-2" />
                    {isSubmitting ? 'Se salvează...' : 'Actualizează'}
                  </Button>
                )}
                {activeTab === 'notes' ? (
                  <Button type="button" size="sm" onClick={onSubmit} disabled={isSubmitting}>
                    <Save className="h-4 w-4 mr-2" />
                    {isSubmitting ? 'Se salvează...' : sale ? 'Actualizează' : 'Creează vânzarea'}
                  </Button>
                ) : (
                  <Button type="button" size="sm" onClick={onContinue}>
                    Continuă
                  </Button>
                )}
```

- [ ] **Step 2: Run tsc**

Run: `npx tsc --noEmit`
Expected: zero errors

---

### Task 10: useDealForm + useSaleForm — validate current tab before advancing

**Files:**
- Modify: `src/hooks/useDealForm.ts:239-246`
- Modify: `src/hooks/useSaleForm.ts:174-179`

Pattern from `useCustomerForm.ts:524-534`: validate current tab fields with `form.trigger(fields)` before advancing. Only block on the first tab (basic info), let subsequent tabs pass freely (they'll be validated on submit).

- [ ] **Step 1: Add validation to useDealForm goToNextTab**

Change lines 239-246:
```tsx
  const goToNextTab = useCallback(() => {
    const currentIndex = TABS.indexOf(activeTab);
    if (currentIndex < TABS.length - 1) {
      const next = TABS[currentIndex + 1];
      setActiveTab(next);
      onTabChangeExternal?.(next);
    }
  }, [activeTab, onTabChangeExternal]);
```
to (after Task 4, `TABS` will be `DEAL_FORM_TABS`):
```tsx
  const goToNextTab = useCallback(async () => {
    const currentIndex = DEAL_FORM_TABS.indexOf(activeTab);
    if (currentIndex < DEAL_FORM_TABS.length - 1) {
      if (activeTab === 'basic') {
        const valid = await form.trigger(['title', 'stage']);
        if (!valid) return;
      }
      const next = DEAL_FORM_TABS[currentIndex + 1];
      setActiveTab(next);
      onTabChangeExternal?.(next);
    }
  }, [activeTab, onTabChangeExternal, form]);
```

Note: Check the Zod schema to confirm `title` and `stage` are the required fields on the basic tab. Adjust field names if needed.

- [ ] **Step 2: Run tsc**

Run: `npx tsc --noEmit`
Expected: zero errors

- [ ] **Step 3: Add validation to useSaleForm goToNextTab**

Change lines 174-179:
```tsx
  const goToNextTab = () => {
    const currentIndex = SALE_FORM_TABS.indexOf(activeTab);
    if (currentIndex < SALE_FORM_TABS.length - 1) {
      setActiveTab(SALE_FORM_TABS[currentIndex + 1]);
    }
  };
```
to:
```tsx
  const goToNextTab = async () => {
    const currentIndex = SALE_FORM_TABS.indexOf(activeTab);
    if (currentIndex < SALE_FORM_TABS.length - 1) {
      if (activeTab === 'basic') {
        const valid = await form.trigger(['customer_id', 'car_id', 'sale_type']);
        if (!valid) return;
      }
      setActiveTab(SALE_FORM_TABS[currentIndex + 1]);
    }
  };
```

Note: Check the Zod schema to confirm the required fields on the basics tab. Adjust if needed.

- [ ] **Step 4: Run tsc**

Run: `npx tsc --noEmit`
Expected: zero errors

---

## Excluded (separate session)

- **C1-C3**: Service module full RHF+Zod rewrite
- **M9**: Service submit logic in page (fixed by C1-C3 rewrite)
- **M10**: Tasks schema in component (fix when tasks gets RHF rewrite)

## Execution Order

Tasks 1-6 are independent quick fixes. Tasks 7-10 are behavioral changes.
Execute strictly one at a time: edit → tsc → browser verify → next.
