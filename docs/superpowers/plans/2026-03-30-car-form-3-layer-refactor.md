# Car Form 3-Layer Refactor — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Decompose `CarFormDialog.tsx` (3,493 lines) into the same 3-layer architecture as Customer forms — identical structure, design, and code quality.

**Architecture:** Extract logic into `useCarForm.ts` hook, UI fields into `CarFormContent.tsx` (with 6 tab sections), and layout/navigation into `CarFormShell.tsx`. Both `/cars/new` (ADD) and `/cars/:id/edit` (EDIT) share Shell+Content — zero layout conditionals between modes.

**Tech Stack:** React 18, react-hook-form, Zod, shadcn/ui, TailwindCSS, Supabase

**Reference files (Customer pattern):**
- `src/hooks/useCustomerForm.ts` — hook pattern
- `src/components/customers/CustomerFormShell.tsx` — shell pattern
- `src/components/customers/CustomerFormContent.tsx` — content pattern
- `src/pages/customers/CustomerFormPage.tsx` — ADD page pattern
- `src/pages/customers/CustomerEditPage.tsx` — EDIT page pattern

---

## File Structure

### Create (new files):
- `src/hooks/useCarForm.ts` — Zod schema, form state, tab navigation, submit prep, price calculations, equipment merge
- `src/components/cars/CarFormContent.tsx` — 6 tab sections (stepper + tab content), all 190+ fields
- `src/components/cars/CarFormShell.tsx` — breadcrumb, layout wrapper (`max-w-3xl mx-auto pt-6 pb-6`), action buttons, close confirmation dialog

### Modify (existing files):
- `src/pages/cars/CarFormPage.tsx` — rewrite to use 3-layer pattern (ADD mode)
- Create `src/pages/cars/CarEditPage.tsx` — new EDIT page (mirrors `CustomerEditPage.tsx`)
- `src/App.tsx` (or router file) — add `/cars/:id/edit` route pointing to `CarEditPage`

### Delete (after migration):
- `src/components/cars/CarFormDialog.tsx` — fully replaced by the 3 layers

### Keep unchanged:
- `src/components/cars/CarEquipmentTab.tsx` — reused as-is inside CarFormContent
- `src/components/cars/ImageGalleryUploader.tsx` — reused as-is inside CarFormContent
- `src/hooks/useCarImages.ts` — used by CarFormContent for image tab
- `src/hooks/useCarNotes.ts` — used if notes section needed
- `src/hooks/useCars.ts` — CRUD operations (addCar, updateCar)

---

## Task 1: Create `useCarForm.ts` — Schema + Hook

**Files:**
- Create: `src/hooks/useCarForm.ts`

This is the largest task. It extracts from `CarFormDialog.tsx`:
- Zod schema (lines 43–215)
- Constants: TABS, TAB_FIELDS, CONDITIONS, STATUSES, BODY_TYPES, etc. (lines 219–365)
- Form initialization + reset logic (lines 431–669)
- Price/cost auto-calculation effects (lines 671–793)
- Submit data preparation (lines 795–877)
- Tab navigation helpers (lines 879–894)
- Equipment state (selectedEquipment, customFeaturesText)

- [ ] **Step 1: Create the hook file with schema and constants**

Copy the Zod schema (`carFormSchema`), type (`CarFormValues`), all select option constants (CONDITIONS, STATUSES, BODY_TYPES, TRANSMISSIONS, DRIVETRAINS, FUEL_TYPES, DOORS, COLOR_TYPES), TABS, TAB_FIELDS, and `getTabWithFirstError` directly from `CarFormDialog.tsx` lines 43–365.

Export them all as named exports.

- [ ] **Step 2: Add the `useCarForm` hook function**

Create the hook with this signature (mirrors `useCustomerForm`):

```ts
interface UseCarFormParams {
  car: Car | null;
  onSubmit: (data: CarFormValues) => Promise<string | null>;
  onClose: () => void;
  defaultTab?: string;
  isEditMode?: boolean;
  onTabChangeExternal?: (tab: string) => void;
}

export function useCarForm({ car, onSubmit, onClose, defaultTab, isEditMode, onTabChangeExternal }: UseCarFormParams) {
```

Inside the hook, move:
- `useForm<CarFormValues>` setup with `zodResolver` and defaultValues (lines 431–535)
- `useEffect` for form reset when car changes (lines 538–669)
- `costCurrency` state + `visibleOtherCosts` state (lines 393–394)
- `selectedEquipment` + `customFeaturesText` state (lines 395–396)
- All price watchers and auto-calculation effects (lines 672–793)
- `handleSubmit` that prepares data and calls `onSubmit` (lines 795–877) — but WITHOUT image upload logic (that stays in the page)
- `goToNextTab`, `goToPrevTab` navigation (lines 879–891)
- Tab state with `activeTab`, `setActiveTab` (line 388)
- Close confirmation state: `showCloseConfirm`, `setShowCloseConfirm`, `confirmClose`
- `beforeunload` protection effect (same as Customer hook)

The hook returns all state and handlers needed by Shell and Content.

- [ ] **Step 3: Handle image upload in the hook's submit flow**

The submit handler needs to:
1. Prepare form data (currency conversion, date nullification, features merge)
2. Call `onSubmit(submitData)` to get carId
3. Return carId (let the page handle image upload + navigation)

This is different from Customer (which has no images). The page will handle `uploadImages(carId)` after the hook's submit resolves.

- [ ] **Step 4: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: Zero errors (hook is standalone, not yet used)

- [ ] **Step 5: Commit**

```
feat: create useCarForm hook — schema, form state, price calculations, tab navigation
```

---

## Task 2: Create `CarFormShell.tsx` — Layout Wrapper

**Files:**
- Create: `src/components/cars/CarFormShell.tsx`

Clone structure from `CustomerFormShell.tsx` but simplified (no pre-step, no CUI lookup, no type selection — cars don't have type variants).

- [ ] **Step 1: Create the shell component**

```tsx
interface CarFormShellProps {
  children: ReactNode;
  car: Car | null;
  activeTab: TabValue;
  isSubmitting: boolean;
  isUploading: boolean;
  onClose: () => void;
  onContinue: () => void;
  onBack: () => void;
  onSubmit: () => void;
  // Close confirmation
  showCloseConfirm: boolean;
  setShowCloseConfirm: (open: boolean) => void;
  onConfirmClose: () => void;
}
```

Layout structure (identical to Customer):
- Breadcrumb: `Mașini / [make model] / Editează` (edit) or `Mașini / Adaugă Mașină Nouă` (add)
- Form wrapper: `<div className="pt-6 pb-6"><div className="max-w-3xl mx-auto">`
- Action buttons: Înapoi / Anulează / Salvează|Continuă (same pattern as Customer)
- Close confirmation AlertDialog (same as Customer)

Key differences from Customer Shell:
- No pre-step (no type selection)
- No CUI lookup phase
- No type change confirmation
- No duplicate confirmation
- `isUploading` prop to show upload state in submit button

- [ ] **Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`

- [ ] **Step 3: Commit**

```
feat: create CarFormShell — breadcrumb, layout, action buttons, close confirmation
```

---

## Task 3: Create `CarFormContent.tsx` — Tab Content

**Files:**
- Create: `src/components/cars/CarFormContent.tsx`

This extracts all 6 tab contents from `CarFormDialog.tsx` (the bulk of 2000+ lines of JSX).

- [ ] **Step 1: Create the content component with stepper + tabs**

```tsx
interface CarFormContentProps {
  form: UseFormReturn<CarFormValues>;
  car: Car | null;
  activeTab: TabValue;
  onTabChange: (tab: string) => void;
  // Price state
  costCurrency: 'RON' | 'EUR';
  setCostCurrency: (c: 'RON' | 'EUR') => void;
  visibleOtherCosts: number;
  setVisibleOtherCosts: (n: number) => void;
  // Equipment state
  selectedEquipment: string[];
  setSelectedEquipment: (e: string[]) => void;
  customFeaturesText: string;
  setCustomFeaturesText: (t: string) => void;
  // Images (only for image tab)
  imageProps: { ... }; // passed through from useCarImages
  // Notes (edit mode only)
  noteProps?: { ... }; // passed through from useCarNotes
}
```

Stepper at the top — same visual pattern as Customer form (numbered circles with labels).

The 6 STEPS for the stepper:
```ts
const STEPS = [
  { value: 'basic', label: 'Bază', sublabel: '' },
  { value: 'technical', label: 'Tehnic', sublabel: '' },
  { value: 'details', label: 'Detalii', sublabel: '' },
  { value: 'pricing', label: 'Prețuri', sublabel: '& Costuri' },
  { value: 'equipment', label: 'Dotări', sublabel: '' },
  { value: 'images', label: 'Imagini', sublabel: '' },
];
```

- [ ] **Step 2: Move Tab 1 — Basic Info fields**

Move from `CarFormDialog.tsx` — the `<TabsContent value="basic">` JSX block.
Fields: VIN, stock_number, make (CarMakeCombobox), model, year, vehicle_condition, status, trim.

Wrap in card: `<div className="space-y-4 rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">`

- [ ] **Step 3: Move Tab 2 — Technical Specs fields**

Move `<TabsContent value="technical">` — body_type, engine, horsepower, transmission, drivetrain, fuel_type, fuel_economy, mileage, engine_serial, engine_capacity_cc, emission_standard, co2_emissions, doors, generation, first_registration_date, right_hand_drive, color_type.

- [ ] **Step 4: Move Tab 3 — Details fields**

Move `<TabsContent value="details">` — colors, origin, supplier, purchaser, invoice, location, registration, certificates, keys, seats, fabrication, condition booleans, inspection, warranty, ITP, RCA, Intrastat fields.

- [ ] **Step 5: Move Tab 4 — Pricing & Costs fields**

Move `<TabsContent value="pricing">` — price_eur, exchange_rate, price_ron, all cost_ fields, cost currency toggle, total_cost display, list_price, msrp, vat/leasing booleans, financing, market value, featured.

This is the most complex tab (~600 lines of JSX).

- [ ] **Step 6: Move Tab 5 — Equipment**

Render `<CarEquipmentTab>` component (already extracted). Pass through selectedEquipment, customFeaturesText and their setters.

- [ ] **Step 7: Move Tab 6 — Images**

Render `<ImageGalleryUploader>` component (already extracted). Pass through image props from useCarImages.

If edit mode, also render Notes section below images (car notes with add/edit/delete).

- [ ] **Step 8: Verify TypeScript compiles**

Run: `npx tsc --noEmit`

- [ ] **Step 9: Commit**

```
feat: create CarFormContent — 6 tabs with stepper, all 190+ fields
```

---

## Task 4: Rewrite `CarFormPage.tsx` (ADD) + Create `CarEditPage.tsx` (EDIT)

**Files:**
- Modify: `src/pages/cars/CarFormPage.tsx`
- Create: `src/pages/cars/CarEditPage.tsx`

- [ ] **Step 1: Rewrite CarFormPage.tsx for ADD mode**

Mirror `CustomerFormPage.tsx` pattern:

```tsx
const CarFormPage = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const defaultTab = searchParams.get('tab') || undefined;

  const { addCar, isAdding } = useCars({});
  const { profile, dealershipId } = useAuth();

  const handleSubmit = useCallback(async (data) => {
    // ... addCar, toast, logActivity, return carId
  }, [...]);

  const handleClose = useCallback(() => navigate('/cars'), [navigate]);
  const syncTabToUrl = useCallback((tab) => { ... }, [setSearchParams]);

  const hook = useCarForm({
    car: null,
    onSubmit: handleSubmit,
    onClose: handleClose,
    defaultTab,
    onTabChangeExternal: syncTabToUrl,
  });

  // Image handling — useCarImages with null carId (pending mode)
  const imageHook = useCarImages({ carId: null, dealershipId });

  // After form submit returns carId, upload images
  const handleFormSubmit = async () => {
    const carId = await hook.form.handleSubmit(hook.handleFormSubmit)();
    if (carId && imageHook.pendingImages.length > 0) {
      await imageHook.uploadImages(carId);
      // update primary_image_url...
    }
    navigate(carId ? `/cars/${carId}` : '/cars');
  };

  return (
    <CarFormShell car={null} activeTab={hook.activeTab} isSubmitting={isAdding} isUploading={imageHook.isUploading} onClose={...} onContinue={hook.goToNextTab} onBack={hook.goToPrevTab} onSubmit={handleFormSubmit} ...closeConfirmProps>
      <Form {...hook.form}>
        <CarFormContent form={hook.form} car={null} activeTab={hook.activeTab} onTabChange={hook.handleTabChange} ...allProps />
      </Form>
    </CarFormShell>
  );
};
```

- [ ] **Step 2: Create CarEditPage.tsx for EDIT mode**

Mirror `CustomerEditPage.tsx`:

```tsx
const CarEditPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  // ... useSearchParams for tab sync

  const { cars, updateCar, isUpdating, isLoading } = useCars({});
  const car = cars.find(c => c.id === id) || null;

  // useCarImages with real carId
  const imageHook = useCarImages({ carId: id || null, dealershipId });

  const hook = useCarForm({
    car,
    onSubmit: handleSubmit,
    onClose: () => navigate(`/cars/${id}`),
    defaultTab,
    isEditMode: true,
    onTabChangeExternal: syncTabToUrl,
  });

  // Loading / not found states (same as CustomerEditPage)

  return (
    <CarFormShell car={car} ...sameProps>
      <Form {...hook.form}>
        <CarFormContent form={hook.form} car={car} ...sameProps />
      </Form>
    </CarFormShell>
  );
};
```

- [ ] **Step 3: Add route for CarEditPage**

Find the router config and add:
```tsx
{ path: '/cars/:id/edit', element: <CarEditPage /> }
```

- [ ] **Step 4: Verify TypeScript compiles**

Run: `npx tsc --noEmit`

- [ ] **Step 5: Commit**

```
feat: rewrite CarFormPage (ADD) + create CarEditPage (EDIT) using 3-layer pattern
```

---

## Task 5: Delete `CarFormDialog.tsx` + Update All References

**Files:**
- Delete: `src/components/cars/CarFormDialog.tsx`
- Modify: any files that import `CarFormDialog`

- [ ] **Step 1: Find all references to CarFormDialog**

Run: `grep -rn "CarFormDialog" src/`

Expected imports:
- `CarFormPage.tsx` (already rewritten in Task 4)
- Possibly `CarsIndex.tsx` (if it opens the form as a dialog — check and replace with navigation to `/cars/new`)
- Possibly `CarDetailPage.tsx` (if edit button opens dialog — replace with navigation to `/cars/:id/edit`)

- [ ] **Step 2: Update CarsIndex.tsx**

If CarsIndex has an inline `<CarFormDialog>` for adding cars, replace with a button that navigates to `/cars/new`.

- [ ] **Step 3: Update CarDetailPage.tsx**

If the edit button opens CarFormDialog as a dialog, replace with `navigate(\`/cars/${id}/edit\`)`.

- [ ] **Step 4: Delete CarFormDialog.tsx**

Remove the file entirely.

- [ ] **Step 5: Verify TypeScript compiles + test in browser**

Run: `npx tsc --noEmit`
Test: Navigate to `/cars/new`, fill basic tab, continue through all tabs, submit. Navigate to `/cars/:id/edit`, verify data loads, modify, save.

- [ ] **Step 6: Commit**

```
refactor: remove CarFormDialog monolith, all forms use 3-layer architecture
```

---

## Task 6: Design Polish — Match Customer Form Exactly

**Files:**
- Modify: `src/components/cars/CarFormContent.tsx`
- Modify: `src/components/cars/CarFormShell.tsx`

- [ ] **Step 1: Verify card borders match**

All cards must use `border border-border` (100% opacity, not /40). Check against Customer form.

- [ ] **Step 2: Verify stepper design matches**

The numbered circles stepper must be identical to Customer form — same sizing, colors, transitions, sublabels.

- [ ] **Step 3: Verify responsive behavior**

Form fields should use `grid grid-cols-1 sm:grid-cols-2` same as Customer form. Check on mobile viewport.

- [ ] **Step 4: Verify action buttons match**

Bottom action bar: same spacing, same button variants, same responsive behavior as Customer Shell.

- [ ] **Step 5: Run Biome format**

Run: `npx @biomejs/biome format --write src/hooks/useCarForm.ts src/components/cars/CarFormShell.tsx src/components/cars/CarFormContent.tsx src/pages/cars/CarFormPage.tsx src/pages/cars/CarEditPage.tsx`

- [ ] **Step 6: Final TypeScript check**

Run: `npx tsc --noEmit`

- [ ] **Step 7: Commit**

```
fix: car form design polish — match Customer form pixel-perfect
```

---

## Summary

| Task | Description | Est. Lines |
|------|-------------|-----------|
| 1 | `useCarForm.ts` — hook with schema, state, calculations | ~500 |
| 2 | `CarFormShell.tsx` — layout, breadcrumb, actions | ~200 |
| 3 | `CarFormContent.tsx` — 6 tabs, stepper, all fields | ~2,200 |
| 4 | `CarFormPage.tsx` + `CarEditPage.tsx` — page wrappers | ~300 |
| 5 | Delete monolith, update references | -3,493 |
| 6 | Design polish pass | ~0 (edits) |

**Net result:** ~3,200 lines across 5 focused files replacing 3,493 lines in 1 monolith. Each file has a single responsibility. ADD and EDIT share identical Shell+Content.
