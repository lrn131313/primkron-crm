# Customer Form — PF/PJ Type Pre-step Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the inline PF/PJ segmented toggle (which scrolls away on laptops) with a type-selection pre-step screen shown before the form, plus a read-only badge in the header with a "Schimbă tipul" escape hatch.

**Architecture:** Add `typeStep: 'select' | 'form'` state inside `CustomerFormDialog`. In `mode='page'` for new customers, render a type-selection card screen first; after selection, transition to the existing 3-step form. Hide the inline toggle in page mode (keep it in dialog/edit mode unchanged). The escape hatch ("Schimbă tipul") in the sticky header triggers a dirty-check confirmation before going back.

**Tech Stack:** React 18, TypeScript, react-hook-form, TailwindCSS, shadcn/ui (AlertDialog, Button), Lucide icons, localStorage for last-used type memory.

---

## Files to modify

| File | What changes |
|------|-------------|
| `src/components/customers/CustomerFormDialog.tsx` | All logic: `typeStep` state, type-selection screen JSX, sticky header badge, confirmation dialog, hide toggle in page mode, localStorage |
| `src/test/customer-form.test.tsx` | Add unit tests for type-step logic (schema not changing, so existing tests still pass) |

No new files needed — everything is self-contained in the existing component.

---

## Task 1: Add missing import + `typeStep` state and localStorage helper

**Files:**
- Modify: `src/components/customers/CustomerFormDialog.tsx` — imports section + around line 370 (state declarations)

### Step 0: Add AlertDialog import (MANDATORY — build will fail without it)

Check the imports at the top of the file. `AlertDialog` is NOT currently imported. Add:

```typescript
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
```

### What to add

Add these two things near the other `useState` declarations (around line 370):

```typescript
// ─── Type pre-step state ───────────────────────────────────────────────────
// 'select' = show type-selection cards; 'form' = show the actual form
// Only used in page mode for new customers. Edit mode always starts at 'form'.
const [typeStep, setTypeStep] = useState<'select' | 'form'>(
  mode === 'page' && !customer ? 'select' : 'form'
);

// localStorage key for remembering last-used customer type
const LAST_TYPE_KEY = 'crm:last_customer_type';
```

Also add a helper to read the saved type (used when the pre-step screen mounts):

```typescript
function getSavedCustomerType(): 'individual' | 'business' {
  try {
    const saved = localStorage.getItem('crm:last_customer_type');
    return saved === 'business' ? 'business' : 'individual';
  } catch {
    return 'individual';
  }
}
```

Place `getSavedCustomerType` outside the component (module level, near the schema).

- [ ] Add AlertDialog import to the imports section
- [ ] Add `typeStep` state and `getSavedCustomerType` helper to the file

---

## Task 2: Reset `typeStep` on open/close

**Files:**
- Modify: `src/components/customers/CustomerFormDialog.tsx` — the `useEffect` at line ~386

The existing `useEffect` on `[open, customer, form, defaultTab]` resets state when the dialog opens/closes. Add `typeStep` reset here:

```typescript
useEffect(() => {
  if (open) {
    // ... existing code (setActiveTab, setCuiCheckStatus, etc.) ...

    // Type pre-step: new customers in page mode start at 'select'
    if (mode === 'page' && !customer) {
      setTypeStep('select');
      // Pre-select the last-used type in the form (visual hint on the cards)
      // IMPORTANT: { shouldDirty: false } prevents isDirty from being true on a blank form
      form.setValue('customer_type', getSavedCustomerType(), { shouldDirty: false });
    } else {
      setTypeStep('form');
    }
  } else {
    form.reset();
  }
}, [open, customer, form, defaultTab, mode]);
```

Also, the existing `cuiPhase` initialization block inside the same `useEffect` (lines ~398–402 in the current file):
```typescript
if (!customer && form.getValues('customer_type') === 'business') {
  setCuiPhase('cui');
} else {
  setCuiPhase('form');
}
```
Must be guarded so it only runs in dialog/edit mode. In page mode for new customers, `handleTypeSelect` (Task 3) is responsible for setting `cuiPhase` — the `useEffect` must NOT pre-set it, otherwise there will be a transient conflict:
```typescript
// Only auto-initialize cuiPhase for dialog/edit mode.
// In page mode for new customers, handleTypeSelect sets cuiPhase instead.
if (mode !== 'page' || !!customer) {
  if (!customer && form.getValues('customer_type') === 'business') {
    setCuiPhase('cui');
  } else {
    setCuiPhase('form');
  }
}
```

- [ ] Update the open/close `useEffect` to reset `typeStep`
- [ ] Guard existing `cuiPhase` initialization inside the `useEffect`

---

## Task 3: Add type-selection handler

**Files:**
- Modify: `src/components/customers/CustomerFormDialog.tsx` — after the `handleTabChange` function (~line 375)

Add a handler that runs when the user clicks a type card:

```typescript
// Called when user picks a type on the pre-step screen (page mode only)
const handleTypeSelect = (type: 'individual' | 'business') => {
  form.setValue('customer_type', type);
  try {
    localStorage.setItem('crm:last_customer_type', type);
  } catch { /* ignore storage errors */ }
  if (type === 'business') {
    setCuiPhase('cui'); // existing CUI lookup flow for new business customers
  } else {
    setCuiPhase('form');
  }
  setTypeStep('form');
};
```

- [ ] Add `handleTypeSelect` function

---

## Task 4: Add "Schimbă tipul" state and confirmation dialog

**Files:**
- Modify: `src/components/customers/CustomerFormDialog.tsx`

We need:
1. A boolean state for the confirmation AlertDialog
2. A function to trigger it (checks if form is dirty first)
3. The AlertDialog JSX (placed near the end of the page-mode render return)

```typescript
// State for the "change type" confirmation dialog
const [showTypeChangeConfirm, setShowTypeChangeConfirm] = useState(false);

// Called from the "Schimbă tipul" link in the sticky header
const handleRequestTypeChange = () => {
  const dirty = form.formState.isDirty;
  if (dirty) {
    setShowTypeChangeConfirm(true);
  } else {
    // Form is empty — go back without prompt
    handleConfirmTypeChange();
  }
};

const handleConfirmTypeChange = () => {
  form.reset(); // clear all entered data
  // Also clear the saved-value refs used by the inline toggle,
  // otherwise old CNP/CUI values would be restored on the next type selection
  savedCnpRef.current = '';
  savedCuiRef.current = '';
  setShowTypeChangeConfirm(false);
  setTypeStep('select');
  setCuiPhase('form');
  setCuiInput('');
  setCuiCheckStatus('idle');
};
```

AlertDialog JSX to add at the bottom of the page-mode render (before the closing `</div>`):

```tsx
{/* ── TYPE CHANGE CONFIRMATION ── */}
<AlertDialog open={showTypeChangeConfirm} onOpenChange={setShowTypeChangeConfirm}>
  <AlertDialogContent>
    <AlertDialogHeader>
      <AlertDialogTitle>Schimbă tipul clientului?</AlertDialogTitle>
      <AlertDialogDescription>
        Datele introduse vor fi șterse. Această acțiune nu poate fi anulată.
      </AlertDialogDescription>
    </AlertDialogHeader>
    <AlertDialogFooter>
      <AlertDialogCancel>Anulează</AlertDialogCancel>
      <AlertDialogAction
        onClick={handleConfirmTypeChange}
        className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
      >
        Schimbă tipul
      </AlertDialogAction>
    </AlertDialogFooter>
  </AlertDialogContent>
</AlertDialog>
```

Make sure `AlertDialog`, `AlertDialogAction`, etc. are imported — check if they're already imported from `@/components/ui/alert-dialog` (they likely are given the delete confirmations in CustomersIndex).

- [ ] Add `showTypeChangeConfirm` state, `handleRequestTypeChange`, `handleConfirmTypeChange`
- [ ] Add AlertDialog JSX inside the page-mode render

---

## Task 5: Build the type-selection screen JSX

**Files:**
- Modify: `src/components/customers/CustomerFormDialog.tsx` — inside the `mode === 'page'` return block

Replace the current page-mode return with logic that shows either the pre-step or the form:

```tsx
if (mode === 'page') {
  if (!open) return null;

  // Reuse the existing `customerType` variable (already set via form.watch at line ~381).
  // Do NOT call form.watch again here — it would create a duplicate subscription.
  // The variable `customerType` is already in scope from the component body.

  return (
    <div>
      {/* ── STICKY PAGE HEADER ── */}
      <div className="sticky top-0 z-10 bg-red-500 text-white px-3 md:px-6 py-2.5 border-b border-red-600 flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm min-w-0">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="flex items-center gap-1.5 text-white/80 hover:text-white transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Clienți
          </button>
          <span className="text-white/50">/</span>
          <span className="font-medium text-white truncate">
            {customer ? 'Editează Client' : 'Adaugă Client Nou'}
          </span>
        </div>

        {/* Type badge — shown only when in form step for new customers */}
        {typeStep === 'form' && !customer && (
          <button
            type="button"
            onClick={handleRequestTypeChange}
            className="flex items-center gap-1.5 text-xs text-white/70 hover:text-white transition-colors border border-white/30 rounded-md px-2 py-1"
          >
            {customerType === 'individual' ? (
              <User2 className="h-3 w-3" />
            ) : (
              <Building2 className="h-3 w-3" />
            )}
            {customerType === 'individual' ? 'PF' : 'PJ'}
            <span className="text-white/50">· Schimbă</span>
          </button>
        )}
      </div>

      {/* ── TYPE SELECTION PRE-STEP ── */}
      {typeStep === 'select' && (
        <div className="px-3 md:px-6 pt-12 pb-6">
          <div className="max-w-xl mx-auto space-y-6">
            <div className="text-center space-y-1">
              <h2 className="text-xl font-semibold text-foreground">Ce tip de client adaugi?</h2>
              <p className="text-sm text-muted-foreground">
                Tipul determină câmpurile și documentele necesare.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Individual card */}
              <button
                type="button"
                onClick={() => handleTypeSelect('individual')}
                className={cn(
                  'flex flex-col items-center gap-3 rounded-xl border-2 p-6 text-left transition-all hover:border-primary hover:bg-primary/5',
                  customerType === 'individual'
                    ? 'border-primary bg-primary/5'
                    : 'border-border bg-card'
                )}
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10">
                  <User2 className="h-6 w-6 text-primary" />
                </div>
                <div className="text-center space-y-1">
                  <p className="font-semibold text-foreground">Persoană Fizică</p>
                  <p className="text-xs text-muted-foreground">CNP, CI, date personale</p>
                </div>
              </button>

              {/* Business card */}
              <button
                type="button"
                onClick={() => handleTypeSelect('business')}
                className={cn(
                  'flex flex-col items-center gap-3 rounded-xl border-2 p-6 text-left transition-all hover:border-primary hover:bg-primary/5',
                  customerType === 'business'
                    ? 'border-primary bg-primary/5'
                    : 'border-border bg-card'
                )}
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10">
                  <Building2 className="h-6 w-6 text-primary" />
                </div>
                <div className="text-center space-y-1">
                  <p className="font-semibold text-foreground">Persoană Juridică</p>
                  <p className="text-xs text-muted-foreground">CUI, J, reprezentant legal</p>
                </div>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── FORM STEP ── */}
      {typeStep === 'form' && (
        <div className="px-3 md:px-6 pt-6 pb-6">
          <div className="max-w-3xl mx-auto">{formContent}</div>
        </div>
      )}

      {/* ── TYPE CHANGE CONFIRMATION ── */}
      {/* ... AlertDialog from Task 4 ... */}
    </div>
  );
}
```

- [ ] Replace the page-mode return block with the new JSX

---

## Task 6: Hide toggle in `formContent` for page mode

**Files:**
- Modify: `src/components/customers/CustomerFormDialog.tsx` — the toggle `FormField` at line ~700

The inline toggle should be hidden ONLY in page mode for **new** customers (type is chosen at pre-step).
It must remain visible in:
- dialog mode (modal add/edit)
- page mode for **edit** (existing customer — no pre-step, user may need to correct type)

The correct condition:

```tsx
{/* Customer Type Toggle — hidden only for new customers in page mode */}
{(mode !== 'page' || !!customer) && (
  <FormField
    control={form.control}
    name="customer_type"
    render={({ field }) => { /* ... existing code unchanged ... */ }}
  />
)}
```

- [ ] Wrap the toggle FormField with `{(mode !== 'page' || !!customer) && (...)}`

---

## Task 7: Add unit tests for `getSavedCustomerType` and dirty-check logic

**Files:**
- Modify: `src/test/customer-form.test.tsx`

The schema tests remain unchanged (they all pass). Add a new describe block for the localStorage helper:

```typescript
// ==========================================================================
// getSavedCustomerType — localStorage helper
// ==========================================================================
describe('getSavedCustomerType', () => {
  beforeEach(() => localStorage.clear());

  it('returns "individual" when nothing is saved', () => {
    expect(getSavedCustomerType()).toBe('individual');
  });

  it('returns "business" when "business" is saved', () => {
    localStorage.setItem('crm:last_customer_type', 'business');
    expect(getSavedCustomerType()).toBe('business');
  });

  it('returns "individual" when "individual" is saved', () => {
    localStorage.setItem('crm:last_customer_type', 'individual');
    expect(getSavedCustomerType()).toBe('individual');
  });

  it('returns "individual" for unknown values', () => {
    localStorage.setItem('crm:last_customer_type', 'company');
    expect(getSavedCustomerType()).toBe('individual');
  });
});
```

**Note:** `getSavedCustomerType` must be **exported** from `CustomerFormDialog.tsx` for this test to import it. Add `export` to the function declaration:
```typescript
export function getSavedCustomerType(): 'individual' | 'business' { ... }
```
Then import it in the test file:
```typescript
import { getSavedCustomerType } from '@/components/customers/CustomerFormDialog';
```

- [ ] Export `getSavedCustomerType` from `CustomerFormDialog.tsx`
- [ ] Add `getSavedCustomerType` tests to `customer-form.test.tsx`

---

## Task 8: Verify TypeScript compiles and run tests

- [ ] Run `npx tsc --noEmit` — must pass with zero errors
- [ ] Run `npx vitest run src/test/customer-form.test.tsx` — all existing + new tests must pass
- [ ] Run `npx vitest run` — full suite, no regressions

---

## Task 9: Browser verification

- [ ] Navigate to `http://localhost:8080/customers/new`
- [ ] Verify pre-step screen renders with two cards
- [ ] Click "Persoană Fizică" → transitions to form, badge "PF · Schimbă" in header
- [ ] Scroll down → badge stays visible in sticky header, toggle is NOT in the scrollable content
- [ ] Click "Schimbă" badge → on clean form: goes directly to pre-step; on dirty form: confirmation dialog appears
- [ ] Confirm "Schimbă tipul" in dialog → form resets, returns to pre-step
- [ ] Click "Persoană Juridică" → CUI lookup phase appears as expected
- [ ] Navigate to edit an existing customer → no pre-step, form loads directly (edit mode unchanged)
- [ ] Check browser console → zero errors
- [ ] Take screenshot to confirm layout

---

## Task 10: Commit

- [ ] `git add src/components/customers/CustomerFormDialog.tsx src/test/customer-form.test.tsx`
- [ ] Commit:
```bash
git commit -m "feat: customer form PF/PJ type pre-step + sticky badge + escape hatch

- New customers in page mode see type-selection cards before the form
- Type badge (PF/PJ + Schimbă) in sticky header after selection
- Dirty-check confirmation before allowing type change mid-form
- localStorage remembers last-used type across sessions
- Inline segmented toggle hidden in page mode (unchanged in dialog/edit)
- All 40+ customer-form tests pass, schema unchanged

Co-Authored-By: Claude Sonnet 4.6 <noreply@anthropic.com>"
```

---

## Behaviour summary

| Scenario | Flow |
|----------|------|
| New customer, page mode | Pre-step → click card → form (badge in header) |
| New customer, form is clean, click Schimbă | Immediately returns to pre-step |
| New customer, form has data, click Schimbă | Confirmation dialog → confirm → reset → pre-step |
| Edit existing customer, page mode | Skip pre-step, form loads directly |
| Add customer via dialog (modal) | No pre-step, inline toggle visible as before |

## Notes for implementer

- `form.formState.isDirty` checks if ANY field was touched since last `form.reset()`. This is what we use for the dirty check. It works correctly because `form.reset()` is called in the `useEffect` on close and in `handleConfirmTypeChange`.
- The `cuiPhase` flow for PJ is unchanged — `handleTypeSelect('business')` sets `cuiPhase='cui'` which triggers the existing CUI lookup screen. This remains inside the `formContent` variable.
- Do NOT change the `formContent` variable structure — it's shared between page mode and dialog mode. Only conditionally hide the toggle `FormField` via `mode !== 'page'`.
- Import `AlertDialog*` components — check if already imported at the top of the file (likely not, since alerts in CustomersIndex are separate). If missing, add: `import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';`
