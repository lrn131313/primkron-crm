# Service Form RHF+Zod Rewrite — Spec (v2, post-review)

## Goal

Replace the 19-useState manual form management in `useServiceForm.ts` with react-hook-form + Zod, matching the pattern used by all other modules.

## What changes

**Only the hook internals.** Shell, Content, Dialog, and Page keep their structure.

## Scope

### In scope
- `useServiceForm.ts` — full rewrite: Zod schema, useForm, useFieldArray, isDirty, validation, error routing
- `ServiceGeneralTab.tsx` — switch to Controller/register + error display
- `ServiceFormShell.tsx` — real form submit via hook-level handler
- `ServiceFormPage.tsx` — move photo upload logic to `useServicePhotoUpload` hook
- `ServiceFormDialog.tsx` — pass form object instead of 19 individual values

### Out of scope
- UI redesign (no layout changes)
- Notes section rewrite (notes are mutations, not form fields)
- Items/Parts tab UI (array field management migrates to useFieldArray but UI stays)

## Architecture

### Zod Schema

```typescript
// Preprocess helper: empty string → null for nullable number fields
const nullableNumber = z.preprocess(
  (val) => (val === '' || val === null || val === undefined ? null : Number(val)),
  z.number().nullable().default(null)
);

const serviceItemSchema = z.object({
  id: z.string().optional(),           // present on edit, absent on create
  item_type: z.string().default('labor'),
  description: z.string().default(''),
  quantity: z.coerce.number().min(0).default(1),
  unit_price: z.coerce.number().min(0).default(0),
  sort_order: z.number().optional().nullable(),
  // total_price NOT in schema — derived from quantity × unit_price at submit and in UI
});

const servicePartSchema = z.object({
  id: z.string().optional(),           // present on edit, absent on create
  part_name: z.string().default(''),
  part_number: z.string().default(''),
  quantity: z.coerce.number().min(0).default(1),
  unit_price: z.coerce.number().min(0).default(0),
  supplier: z.string().nullable().default(null),
  sort_order: z.number().optional().nullable(),
  // total_price NOT in schema — derived at submit
});

export const serviceFormSchema = z.object({
  car_id: z.string().min(1, 'Mașina este obligatorie'),
  status: z.string().default('scheduled'),
  priority: z.string().default('normal'),
  reception_date: z.string().min(1, 'Data recepției este obligatorie'),
  estimated_completion: z.string().nullable().default(null),
  km_at_reception: nullableNumber.pipe(z.number().int().min(0).nullable()),
  mechanic_text: z.string().nullable().default(null),
  internal_notes: z.string().nullable().default(null),
  currency: z.string().default('RON'),
  exchange_rate: nullableNumber.pipe(z.number().min(0).nullable()),
  items: z.array(serviceItemSchema).default([]),
  parts: z.array(servicePartSchema).default([]),
});

export type ServiceFormValues = z.infer<typeof serviceFormSchema>;
```

**Key decisions:**
- `total_price` is NOT in schema — derived from `quantity × unit_price` in UI and recalculated at submit. Prevents stale values.
- `id` and `sort_order` in array items — needed for update operations on existing records.
- `item_type` in items — used by ServiceItemsTab Select component.
- `supplier` in parts — not editable in UI but passed through to avoid DB insert issues.
- `nullableNumber` preprocessor — empty string → null, not 0. Prevents overwriting with 0.
- DB fields NOT in form (`client_request`, `mechanic_id`, `branch_id`, `customer_id`, `warranty_until`, `completed_at`) — already ignored by current form, stays the same.

### useForm configuration

```typescript
const form = useForm<ServiceFormValues>({
  resolver: zodResolver(serviceFormSchema),
  defaultValues: EMPTY_VALUES,
  mode: 'onBlur',           // validate on blur, not on every keystroke
  reValidateMode: 'onChange', // re-validate on change after first error
});
```

### Hook changes (useServiceForm.ts)

**Remove:** 19 useState for form fields, manual isDirty, manual submit mapping, 50-line reset useEffect

**Add:**
- `useForm<ServiceFormValues>` with zodResolver
- `useFieldArray` for items and parts (with `keyName: '_rhf_id'` to avoid conflict with DB `id`)
- `getTabWithFirstError()` helper for error routing to correct tab
- `form.reset(mappedValues)` ONLY when `order?.id` changes (not on every refetch)
- beforeunload via useRef + `form.formState.isDirty` (existing pattern)
- Hook-level `handleSubmit` wrapper that validates, routes errors to tab, then calls `onSubmit`

**Keep as-is:**
- Tab navigation (activeTab, goToNextTab, etc.)
- Notes management (mutations, not form state)
- `carSearchOpen`, `showCloseConfirm` (UI state)
- `pendingPhotos` (file state, separate from form)
- Cars query and `availableCars` computed

### form.reset strategy

```typescript
// Reset ONLY when entity identity changes, not on every refetch
const orderIdRef = useRef<string | undefined>();
useEffect(() => {
  if (order?.id === orderIdRef.current) return; // same entity, skip
  orderIdRef.current = order?.id;
  if (order) {
    form.reset(mapOrderToFormValues(order));
  } else {
    form.reset(EMPTY_VALUES);
  }
}, [order, form]);
```

This prevents wiping user edits when notes/photos trigger a refetch of the same order.

### handleSubmit wrapper (in hook, NOT in Shell)

```typescript
const onFormSubmit = form.handleSubmit(
  // Success: validation passed
  (data) => {
    const submitData = {
      ...data,
      items: data.items
        .filter(item => item.description.trim())
        .map((item, i) => ({
          ...item,
          total_price: item.quantity * item.unit_price,
          sort_order: i,
        })),
      parts: data.parts
        .filter(part => part.part_name.trim())
        .map((part, i) => ({
          ...part,
          total_price: part.quantity * part.unit_price,
          sort_order: i,
        })),
    };
    onSubmit(submitData);
  },
  // Error: validation failed — jump to tab with first error
  (errors) => {
    const tab = getTabWithFirstError(errors);
    if (tab) setActiveTab(tab);
  }
);
```

Shell receives `onFormSubmit` as `onSubmit` prop and uses `<form onSubmit={onFormSubmit}>`.

### getTabWithFirstError

```typescript
function getTabWithFirstError(errors: FieldErrors<ServiceFormValues>): ServiceFormTabValue | null {
  if (errors.car_id || errors.reception_date || errors.status || errors.priority ||
      errors.km_at_reception || errors.mechanic_text || errors.internal_notes ||
      errors.currency || errors.exchange_rate || errors.estimated_completion)
    return 'general';
  if (errors.items) return 'items';
  if (errors.parts) return 'parts';
  return null;
}
```

### ServiceGeneralTab changes

- Native inputs (km, mechanic_text, internal_notes): `{...form.register('field_name')}`
- Select components (status, priority, currency): `<Controller>` wrapper
- DatePicker components (reception_date, estimated_completion): `<Controller>` wrapper
- Car combobox: `<Controller>` with custom render
- Error display: `{form.formState.errors.field_name && <span className="text-destructive text-xs">...</span>}`

### ServiceFormShell changes

- `<form onSubmit={onSubmit}>` — receives the hook-level wrapper, NOT `form.handleSubmit` directly
- Shell does NOT know about RHF — it just calls `onSubmit` on form submit event

### ServiceFormPage changes

Extract photo upload (lines 13-71) into `useServicePhotoUpload` hook. Page becomes thin orchestrator.

### ServiceFormDialog changes

Receives `form` (UseFormReturn) + simplified props instead of 19 individual values/setters.

## Tab structure

Actual tabs: `general | items | parts | photos` (NOT notes — notes are inside GeneralTab)

## What stays identical

- All UI components and layout
- All CSS classes and spacing
- Notes section in GeneralTab (mutations, not form)
- Dual mode (dialog + page)
- Photo upload UX
- Car search combobox UX

## Validation rules

| Field | Rule | Error message |
|---|---|---|
| car_id | required, min(1) | "Mașina este obligatorie" |
| reception_date | required, min(1) | "Data recepției este obligatorie" |
| status | required, default 'scheduled' | — |
| priority | required, default 'normal' | — |
| km_at_reception | optional, nullable, int, min(0), empty→null | — |
| exchange_rate | optional, nullable, min(0), empty→null | — |
| items[].description | string, filtered at submit | — |
| parts[].part_name | string, filtered at submit | — |

## Success criteria

1. `npx tsc --noEmit` — zero errors
2. All existing Service form functionality works (create, edit, items, parts, notes, photos)
3. isDirty correctly tracks ALL form fields
4. Validation errors show inline on required fields (car_id, reception_date)
5. Error routing jumps to correct tab on submit validation failure
6. beforeunload works with RHF isDirty
7. Dual mode (dialog + page) still works
8. form.reset does NOT wipe edits on note/photo refetch
9. Empty numeric fields submit as null, not 0
