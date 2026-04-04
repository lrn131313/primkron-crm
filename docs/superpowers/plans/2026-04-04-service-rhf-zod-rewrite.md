# Service Form RHF+Zod Rewrite — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace 20 useState hooks in `useServiceForm.ts` with react-hook-form + Zod, matching the pattern used by Customers and other modules.

**Architecture:** Only hook internals change. Shell, Content, Dialog, and Page keep their structure. The Zod schema lives in the hook file. `useFieldArray` manages items/parts arrays. A new `useServicePhotoUpload` hook extracts photo upload logic from the page.

**Tech Stack:** React Hook Form, Zod, `@hookform/resolvers/zod`, `useFieldArray`

**Spec:** `docs/superpowers/specs/2026-04-04-service-rhf-zod-rewrite.md`

---

## File Map

| Action | File | Responsibility |
|--------|------|----------------|
| **Rewrite** | `src/hooks/useServiceForm.ts` | Zod schema, useForm, useFieldArray, validation, error routing, submit wrapper |
| **Create** | `src/hooks/useServicePhotoUpload.ts` | Extract `uploadPendingPhotos()` from ServiceFormPage |
| **Modify** | `src/components/service/ServiceGeneralTab.tsx` | Switch to Controller/register + error display |
| **Modify** | `src/components/service/ServiceItemsTab.tsx` | Switch from `form.updateItem/addItem/removeItem` to useFieldArray methods |
| **Modify** | `src/components/service/ServicePartsTab.tsx` | Switch from `form.updatePart/addPart/removePart` to useFieldArray methods |
| **Modify** | `src/components/service/ServiceFormShell.tsx` | Use `<form onSubmit>` instead of button onClick |
| **Modify** | `src/components/service/ServiceFormDialog.tsx` | Simplified prop passing |
| **Modify** | `src/components/service/ServiceFormContent.tsx` | Update type import |
| **Modify** | `src/pages/service/ServiceFormPage.tsx` | Use `useServicePhotoUpload`, thin orchestration |
| **No change** | `src/components/service/ServiceFormPhotosTab.tsx` | Photos are separate from form state |
| **No change** | `src/hooks/useServiceNotes.ts` | Notes are mutations, not form fields |

---

## Task 1: Rewrite `useServiceForm.ts` — Zod schema + useForm + useFieldArray

**Files:**
- Rewrite: `src/hooks/useServiceForm.ts`

This is the core task. The entire hook gets rewritten but the **public API shape stays compatible** — all consumers still receive the same `UseServiceFormResult` interface (with adjusted types for items/parts).

- [ ] **Step 1: Write the Zod schema and form types at the top of the file**

Replace all the `emptyItem`/`emptyPart` factories and 20 useState calls with this schema and types. Keep the existing constants (`SERVICE_FORM_TABS`, `SERVICE_FORM_STEPS`, `ServiceCarOption`) and the `toLocalDatetime` / `isValidTab` helpers — they don't change.

Add these imports at the top:

```typescript
import { zodResolver } from '@hookform/resolvers/zod';
import { useFieldArray, useForm, useWatch, type UseFormReturn } from 'react-hook-form';
import { z } from 'zod';
```

Remove these imports (no longer needed):
- `useState` from react (keep `useCallback, useEffect, useMemo, useRef`)

Add the Zod schema after the existing constants:

```typescript
// ============================================================================
// ZOD SCHEMA
// ============================================================================

const nullableNumber = z.preprocess(
  (val) => (val === '' || val === null || val === undefined ? null : Number(val)),
  z.number().nullable().default(null)
);

const serviceItemSchema = z.object({
  id: z.string().optional(),
  item_type: z.string().default('labor'),
  description: z.string().default(''),
  quantity: z.coerce.number().min(0).default(1),
  unit_price: z.coerce.number().min(0).default(0),
  sort_order: z.number().optional().nullable(),
});

const servicePartSchema = z.object({
  id: z.string().optional(),
  part_name: z.string().default(''),
  part_number: z.string().nullable().default(null),
  quantity: z.coerce.number().min(0).default(1),
  unit_price: z.coerce.number().min(0).default(0),
  supplier: z.string().nullable().default(null),
  sort_order: z.number().optional().nullable(),
});

export const serviceFormSchema = z.object({
  car_id: z.string().min(1, 'Mașina este obligatorie'),
  status: z.enum(['scheduled', 'in_service', 'completed', 'cancelled']).default('scheduled'),
  priority: z.enum(['low', 'normal', 'high']).default('normal'),
  reception_date: z.string().min(1, 'Data recepției este obligatorie'),
  estimated_completion: z.string().nullable().default(null),
  km_at_reception: nullableNumber.pipe(z.number().int().min(0).nullable()),
  mechanic_text: z.string().nullable().default(null),
  internal_notes: z.string().nullable().default(null),
  currency: z.enum(['RON', 'EUR']).default('RON'),
  exchange_rate: nullableNumber.pipe(z.number().min(0).nullable()),
  items: z.array(serviceItemSchema).default([]),
  parts: z.array(servicePartSchema).default([]),
});

export type ServiceFormValues = z.infer<typeof serviceFormSchema>;

const EMPTY_VALUES: ServiceFormValues = {
  car_id: '',
  status: 'scheduled',
  priority: 'normal',
  reception_date: '',
  estimated_completion: null,
  km_at_reception: null,
  mechanic_text: null,
  internal_notes: null,
  currency: 'RON',
  exchange_rate: null,
  items: [{ item_type: 'labor', description: '', quantity: 1, unit_price: 0 }],
  parts: [{ part_name: '', part_number: null, quantity: 1, unit_price: 0, supplier: null }],
};
```

- [ ] **Step 2: Write the `getTabWithFirstError` helper**

Add after EMPTY_VALUES:

```typescript
function getTabWithFirstError(
  errors: Record<string, unknown>
): ServiceFormTabValue | null {
  if (
    errors.car_id || errors.reception_date || errors.status || errors.priority ||
    errors.km_at_reception || errors.mechanic_text || errors.internal_notes ||
    errors.currency || errors.exchange_rate || errors.estimated_completion
  )
    return 'general';
  if (errors.items) return 'items';
  if (errors.parts) return 'parts';
  return null;
}
```

- [ ] **Step 3: Write the `mapOrderToFormValues` helper**

Add after `getTabWithFirstError`:

```typescript
function mapOrderToFormValues(order: ServiceOrderWithRelations): ServiceFormValues {
  return {
    car_id: order.car_id,
    status: order.status || 'scheduled',
    priority: order.priority,
    reception_date: toLocalDatetime(order.reception_date),
    estimated_completion: toLocalDatetime(order.estimated_completion) || null,
    km_at_reception: order.km_at_reception ?? null,
    mechanic_text: order.mechanic_text || null,
    internal_notes: order.internal_notes || null,
    currency: 'RON',
    exchange_rate: order.exchange_rate ?? null,
    items:
      order.service_items.length > 0
        ? order.service_items.map((item) => ({
            id: item.id,
            description: item.description,
            item_type: item.item_type,
            quantity: item.quantity,
            unit_price: item.unit_price,
            sort_order: item.sort_order,
          }))
        : EMPTY_VALUES.items,
    parts:
      order.service_parts.length > 0
        ? order.service_parts.map((part) => ({
            id: part.id,
            part_name: part.part_name,
            part_number: part.part_number,
            quantity: part.quantity,
            unit_price: part.unit_price,
            supplier: part.supplier,
            sort_order: part.sort_order,
          }))
        : EMPTY_VALUES.parts,
  };
}
```

- [ ] **Step 4: Update the `UseServiceFormResult` interface**

Replace the current interface. Key changes:
- Remove all individual field state + setters (`carId/setCarId`, `mechanicText/setMechanicText`, etc.)
- Add `form: UseFormReturn<ServiceFormValues>`
- Items/parts now accessed via `form.watch('items')` and field array methods
- Keep notes, photos, tab navigation, close confirm, cars query, and submit

```typescript
export interface UseServiceFormResult {
  // Form instance — consumers use form.watch(), form.setValue(), etc.
  form: UseFormReturn<ServiceFormValues>;
  
  // Field array controls
  itemFields: { fields: Array<ServiceFormValues['items'][number] & { _rhf_id: string }>; append: (value: ServiceFormValues['items'][number]) => void; remove: (index: number) => void; };
  partFields: { fields: Array<ServiceFormValues['parts'][number] & { _rhf_id: string }>; append: (value: ServiceFormValues['parts'][number]) => void; remove: (index: number) => void; };
  laborSubtotal: number;
  partsSubtotal: number;

  // Entity
  order: ServiceOrderWithRelations | null;
  currentUserId: string | null;
  isCarLocked: boolean;
  cars: ServiceCarOption[];

  // Tab navigation
  activeTab: ServiceFormTabValue;
  setActiveTab: (tab: ServiceFormTabValue) => void;
  handleTabChange: (tab: string) => void;
  handleContinue: () => void;
  handleBack: () => void;

  // Car search UI state
  carSearchOpen: boolean;
  setCarSearchOpen: (value: boolean) => void;

  // Photos (file state, separate from form)
  pendingPhotos: PendingPhoto[];
  setPendingPhotos: (value: PendingPhoto[]) => void;

  // Notes (mutations, not form state)
  serviceNotes: ServiceNote[];
  notesLoading: boolean;
  addNote: ReturnType<typeof useServiceNotes>['addNote'];
  updateNote: ReturnType<typeof useServiceNotes>['updateNote'];
  deleteNote: ReturnType<typeof useServiceNotes>['deleteNote'];
  newNote: string;
  setNewNote: (value: string) => void;
  editingNoteId: string | null;
  setEditingNoteId: (value: string | null) => void;
  editingNoteContent: string;
  setEditingNoteContent: (value: string) => void;

  // Submit
  onFormSubmit: (e?: React.BaseSyntheticEvent) => Promise<void>;
  canSubmit: boolean;

  // Close confirmation
  showCloseConfirm: boolean;
  setShowCloseConfirm: (value: boolean) => void;
  handleCloseAttempt: () => void;
  confirmClose: () => void;
}
```

- [ ] **Step 5: Rewrite the hook body**

Replace the entire `useServiceForm` function body. Keep the same params interface.

```typescript
export function useServiceForm({
  open,
  order,
  defaultTab,
  fixedCarId,
  onSubmit,
  onClose,
  onTabChangeExternal,
}: UseServiceFormParams): UseServiceFormResult {
  const { profile } = useAuth();

  // ── RHF form ───────────────────────────────────────────────────────
  const form = useForm<ServiceFormValues>({
    resolver: zodResolver(serviceFormSchema),
    defaultValues: EMPTY_VALUES,
    mode: 'onBlur',
    reValidateMode: 'onChange',
  });

  const itemFields = useFieldArray({ control: form.control, name: 'items', keyName: '_rhf_id' });
  const partFields = useFieldArray({ control: form.control, name: 'parts', keyName: '_rhf_id' });

  // ── UI state (NOT form data) ──────────────────────────────────────
  const [activeTab, setActiveTabState] = useState<ServiceFormTabValue>(
    isValidTab(defaultTab) ? defaultTab : 'general'
  );
  const [carSearchOpen, setCarSearchOpen] = useState(false);
  const [pendingPhotos, setPendingPhotos] = useState<PendingPhoto[]>([]);
  const [showCloseConfirm, setShowCloseConfirm] = useState(false);

  // Notes (mutations, not form state)
  const {
    notes: serviceNotes,
    isLoading: notesLoading,
    addNote,
    updateNote,
    deleteNote,
  } = useServiceNotes(order?.id || null);
  const [newNote, setNewNote] = useState('');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingNoteContent, setEditingNoteContent] = useState('');

  // ── Photo cleanup ref ──────────────────────────────────────────────
  const pendingPhotosRef = useRef<PendingPhoto[]>([]);
  useEffect(() => { pendingPhotosRef.current = pendingPhotos; }, [pendingPhotos]);
  useEffect(() => {
    return () => { pendingPhotosRef.current.forEach((p) => URL.revokeObjectURL(p.previewUrl)); };
  }, []);

  // ── Cars query ─────────────────────────────────────────────────────
  const { data: cars = [] } = useQuery({
    queryKey: ['cars_select', profile?.dealership_id],
    queryFn: async () => {
      const { data } = await supabase
        .from('cars')
        .select('id, make, model, year, registration_number')
        .eq('dealership_id', profile?.dealership_id!)
        .order('make');
      return (data || []) as ServiceCarOption[];
    },
    enabled: !!profile?.dealership_id && open,
  });

  // ── form.reset — ONLY when entity identity changes ────────────────
  const orderIdRef = useRef<string | undefined>();
  useEffect(() => {
    if (!open) return;

    // Reset UI state on every open
    setActiveTabState(isValidTab(defaultTab) ? defaultTab : 'general');
    setCarSearchOpen(false);
    setNewNote('');
    setEditingNoteId(null);
    setEditingNoteContent('');
    setShowCloseConfirm(false);
    pendingPhotosRef.current.forEach((p) => URL.revokeObjectURL(p.previewUrl));
    pendingPhotosRef.current = [];
    setPendingPhotos([]);

    // Reset form ONLY when entity identity changes
    const currentOrderId = order?.id;
    if (currentOrderId === orderIdRef.current && currentOrderId !== undefined) return;
    orderIdRef.current = currentOrderId;

    if (order) {
      form.reset(mapOrderToFormValues(order));
    } else {
      form.reset({
        ...EMPTY_VALUES,
        car_id: fixedCarId || '',
      });
    }
  }, [open, order, form, fixedCarId, defaultTab]);

  // Sync defaultTab → URL on first open
  useEffect(() => {
    if (!open) return;
    if (isValidTab(defaultTab)) return;
    onTabChangeExternal?.(activeTab);
  }, [open]);

  // ── Dirty tracking + beforeunload ──────────────────────────────────
  const isDirty = form.formState.isDirty || pendingPhotos.length > 0;

  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirty) { e.preventDefault(); e.returnValue = ''; }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  // ── Computed: subtotals (useWatch for isolated re-renders) ──────────
  const watchedItems = useWatch({ control: form.control, name: 'items' });
  const watchedParts = useWatch({ control: form.control, name: 'parts' });

  const laborSubtotal = useMemo(
    () => (watchedItems || []).reduce((sum, item) => sum + (item.quantity || 0) * (item.unit_price || 0), 0),
    [watchedItems]
  );
  const partsSubtotal = useMemo(
    () => (watchedParts || []).reduce((sum, part) => sum + (part.quantity || 0) * (part.unit_price || 0), 0),
    [watchedParts]
  );

  // ── Tab navigation ─────────────────────────────────────────────────
  const setActiveTab = useCallback((tab: ServiceFormTabValue) => {
    setActiveTabState(tab);
  }, []);

  const handleTabChange = useCallback(
    (tab: string) => {
      if (!isValidTab(tab)) return;
      setActiveTabState(tab);
      onTabChangeExternal?.(tab);
    },
    [onTabChangeExternal]
  );

  const handleContinue = useCallback(() => {
    const currentIndex = SERVICE_FORM_TABS.indexOf(activeTab);
    if (currentIndex < SERVICE_FORM_TABS.length - 1) {
      const next = SERVICE_FORM_TABS[currentIndex + 1];
      setActiveTabState(next);
      onTabChangeExternal?.(next);
    }
  }, [activeTab, onTabChangeExternal]);

  const handleBack = useCallback(() => {
    const currentIndex = SERVICE_FORM_TABS.indexOf(activeTab);
    if (currentIndex > 0) {
      const prev = SERVICE_FORM_TABS[currentIndex - 1];
      setActiveTabState(prev);
      onTabChangeExternal?.(prev);
    }
  }, [activeTab, onTabChangeExternal]);

  // ── Close handling ─────────────────────────────────────────────────
  const handleCloseAttempt = useCallback(() => {
    if (isDirty && !order) {
      setShowCloseConfirm(true);
      return;
    }
    onClose();
  }, [isDirty, onClose, order]);

  const confirmClose = useCallback(() => {
    setShowCloseConfirm(false);
    onClose();
  }, [onClose]);

  // ── Submit via RHF handleSubmit ────────────────────────────────────
  const onFormSubmit = form.handleSubmit(
    // Success: validation passed
    (data) => {
      const submitData = {
        car_id: data.car_id,
        mechanic_text: data.mechanic_text || null,
        status: data.status,
        priority: data.priority,
        reception_date: data.reception_date,
        estimated_completion: data.estimated_completion || null,
        km_at_reception: data.km_at_reception,
        internal_notes: data.internal_notes || null,
        currency: data.currency,
        exchange_rate: data.exchange_rate,
        items: data.items
          .filter((item) => item.description.trim())
          .map((item, i) => ({
            description: item.description,
            item_type: item.item_type,
            quantity: item.quantity,
            unit_price: item.unit_price,
            total_price: item.quantity * item.unit_price,
            sort_order: i,
          })),
        parts: data.parts
          .filter((part) => part.part_name.trim())
          .map((part, i) => ({
            part_name: part.part_name,
            part_number: part.part_number,
            quantity: part.quantity,
            unit_price: part.unit_price,
            total_price: part.quantity * part.unit_price,
            supplier: part.supplier,
            sort_order: i,
          })),
        pendingPhotos,
      };
      void onSubmit(submitData);
    },
    // Error: validation failed — jump to tab with first error
    (errors) => {
      const tab = getTabWithFirstError(errors);
      if (tab) {
        setActiveTabState(tab);
        onTabChangeExternal?.(tab);
      }
    }
  );

  // ── canSubmit ──────────────────────────────────────────────────────
  const watchedCarId = form.watch('car_id');
  const canSubmit = !!watchedCarId;

  // ── Return ─────────────────────────────────────────────────────────
  return {
    form,
    itemFields: { fields: itemFields.fields, append: itemFields.append, remove: itemFields.remove },
    partFields: { fields: partFields.fields, append: partFields.append, remove: partFields.remove },
    laborSubtotal,
    partsSubtotal,
    order,
    currentUserId: profile?.id || null,
    isCarLocked: !!fixedCarId,
    cars,
    activeTab,
    setActiveTab,
    handleTabChange,
    handleContinue,
    handleBack,
    carSearchOpen,
    setCarSearchOpen,
    pendingPhotos,
    setPendingPhotos,
    serviceNotes,
    notesLoading,
    addNote,
    updateNote,
    deleteNote,
    newNote,
    setNewNote,
    editingNoteId,
    setEditingNoteId,
    editingNoteContent,
    setEditingNoteContent,
    onFormSubmit,
    canSubmit,
    showCloseConfirm,
    setShowCloseConfirm,
    handleCloseAttempt,
    confirmClose,
  };
}
```

- [ ] **Step 6: Run `npx tsc --noEmit`**

Expected: Type errors in consumer components (ServiceGeneralTab, ServiceItemsTab, ServicePartsTab, ServiceFormShell, ServiceFormDialog) because they reference old interface members like `form.carId`, `form.setCarId`, `form.updateItem`, etc. These are fixed in Tasks 2-6.

- [ ] **Step 7: Commit**

```bash
git add src/hooks/useServiceForm.ts
git commit -m "refactor(service): rewrite useServiceForm with RHF+Zod schema"
```

---

## Task 2: Update `ServiceGeneralTab.tsx` — register/Controller + error display

**Files:**
- Modify: `src/components/service/ServiceGeneralTab.tsx`

Switch from `form.carId`/`form.setCarId` to `form.form.watch('car_id')`/`form.form.setValue('car_id', ...)` and add validation error display.

- [ ] **Step 1: Update imports and prop type**

No import changes needed — the component already imports `UseServiceFormResult`. The prop type stays the same.

- [ ] **Step 2: Replace all field access patterns**

Apply these replacements throughout the file:

| Old pattern | New pattern |
|---|---|
| `form.carId` | `form.form.watch('car_id')` |
| `form.setCarId(car.id)` | `form.form.setValue('car_id', car.id, { shouldDirty: true })` |
| `form.status` | `form.form.watch('status')` |
| `form.setStatus` | `(v: string) => form.form.setValue('status', v, { shouldDirty: true })` |
| `form.priority` | `form.form.watch('priority')` |
| `form.setPriority` | `(v: string) => form.form.setValue('priority', v, { shouldDirty: true })` |
| `form.receptionDate` | `form.form.watch('reception_date')` |
| `form.setReceptionDate(date ? date.toISOString() : '')` | `form.form.setValue('reception_date', date ? date.toISOString() : '', { shouldDirty: true })` |
| `form.estimatedCompletion` | `form.form.watch('estimated_completion') ?? ''` |
| `form.setEstimatedCompletion(date ? date.toISOString() : '')` | `form.form.setValue('estimated_completion', date ? date.toISOString() : null, { shouldDirty: true })` |
| `form.kmAtReception` | `form.form.watch('km_at_reception')?.toString() ?? ''` |
| `form.setKmAtReception(e.target.value)` | `form.form.setValue('km_at_reception', e.target.value === '' ? null : Number(e.target.value), { shouldDirty: true })` |
| `form.mechanicText` | `form.form.watch('mechanic_text') ?? ''` |
| `form.setMechanicText(e.target.value)` | `form.form.setValue('mechanic_text', e.target.value || null, { shouldDirty: true })` |
| `form.internalNotes` | `form.form.watch('internal_notes') ?? ''` |
| `form.setInternalNotes(e.target.value)` | `form.form.setValue('internal_notes', e.target.value || null, { shouldDirty: true })` |

- [ ] **Step 3: Add error display after the car combobox Popover**

After the closing `</Popover>` tag for the car field, add:

```tsx
{form.form.formState.errors.car_id && (
  <p className="text-destructive text-xs">{form.form.formState.errors.car_id.message}</p>
)}
```

- [ ] **Step 4: Add error display after the DateTimePicker for reception_date**

After the `Data Programare` DateTimePicker, add:

```tsx
{form.form.formState.errors.reception_date && (
  <p className="text-destructive text-xs">{form.form.formState.errors.reception_date.message}</p>
)}
```

- [ ] **Step 5: Run `npx tsc --noEmit`**

Expected: This file should now compile. Remaining errors will be in other files.

- [ ] **Step 6: Commit**

```bash
git add src/components/service/ServiceGeneralTab.tsx
git commit -m "refactor(service): ServiceGeneralTab uses RHF form.watch/setValue"
```

---

## Task 3: Update `ServiceItemsTab.tsx` — useFieldArray

**Files:**
- Modify: `src/components/service/ServiceItemsTab.tsx`

Switch from `form.items`/`form.updateItem`/`form.addItem`/`form.removeItem` to field array methods.

- [ ] **Step 1: Replace the items rendering and update logic**

Replace the entire component body with:

```tsx
export function ServiceItemsTab({ form }: ServiceItemsTabProps) {
  const items = form.form.watch('items');

  const handleRemove = (index: number) => {
    if (form.itemFields.fields.length <= 1) {
      // Reset to empty instead of removing last row
      form.form.setValue(`items.${0}`, { item_type: 'labor', description: '', quantity: 1, unit_price: 0 }, { shouldDirty: true });
      return;
    }
    form.itemFields.remove(index);
  };

  return (
    <div className="space-y-4 rounded-xl border border-border/40 bg-gradient-to-b from-muted/30 to-transparent p-5">
      <p className="text-sm font-semibold text-foreground flex items-center gap-2">
        <Wrench className="h-4 w-4 text-primary" />
        Lucrări
      </p>

      <div className="space-y-3">
        {form.itemFields.fields.map((field, index) => (
          <div key={field._rhf_id} className="space-y-2 rounded-md border border-border/60 p-3">
            <div className="flex items-center gap-2">
              <Input
                className="flex-1 h-9 text-sm"
                placeholder="Descriere lucrare"
                {...form.form.register(`items.${index}.description`)}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8 shrink-0"
                onClick={() => handleRemove(index)}
              >
                <Trash2 className="h-3.5 w-3.5 text-destructive" />
              </Button>
            </div>
            <div className="flex items-center gap-2">
              <Select
                value={items[index]?.item_type || 'labor'}
                onValueChange={(value) => form.form.setValue(`items.${index}.item_type`, value, { shouldDirty: true })}
              >
                <SelectTrigger className="w-[120px] h-9 text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SERVICE_ITEM_TYPES.map((type) => (
                    <SelectItem key={type.value} value={type.value}>
                      {type.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                type="number"
                className="w-16 h-9 text-sm text-center"
                placeholder="Cant."
                value={items[index]?.quantity ?? ''}
                onChange={(e) => form.form.setValue(`items.${index}.quantity`, Number(e.target.value) || 0, { shouldDirty: true })}
              />
              <Input
                type="number"
                className="w-28 h-9 text-sm"
                placeholder="Preț unit."
                value={items[index]?.unit_price ?? ''}
                onChange={(e) => form.form.setValue(`items.${index}.unit_price`, Number(e.target.value) || 0, { shouldDirty: true })}
              />
              <span className="ml-auto text-sm font-medium shrink-0">
                {formatCurrency((items[index]?.quantity || 0) * (items[index]?.unit_price || 0))} RON
              </span>
            </div>
          </div>
        ))}
      </div>

      <Button
        type="button"
        variant="outline"
        size="sm"
        className="h-9 text-sm"
        onClick={() => form.itemFields.append({ item_type: 'labor', description: '', quantity: 1, unit_price: 0 })}
      >
        <Plus className="h-3.5 w-3.5 mr-1" />
        Adaugă Lucrare
      </Button>

      <div className="text-right text-sm font-semibold pt-2 border-t">
        Subtotal Manoperă: {formatCurrency(form.laborSubtotal)} RON
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Run `npx tsc --noEmit`**

Expected: This file compiles. Remaining errors in other consumer files.

- [ ] **Step 3: Commit**

```bash
git add src/components/service/ServiceItemsTab.tsx
git commit -m "refactor(service): ServiceItemsTab uses useFieldArray"
```

---

## Task 4: Update `ServicePartsTab.tsx` — useFieldArray

**Files:**
- Modify: `src/components/service/ServicePartsTab.tsx`

Same pattern as ServiceItemsTab but for parts.

- [ ] **Step 1: Replace the parts rendering and update logic**

Replace the entire component body with:

```tsx
export function ServicePartsTab({ form }: ServicePartsTabProps) {
  const parts = form.form.watch('parts');

  const handleRemove = (index: number) => {
    if (form.partFields.fields.length <= 1) {
      form.form.setValue(`parts.${0}`, { part_name: '', part_number: null, quantity: 1, unit_price: 0, supplier: null }, { shouldDirty: true });
      return;
    }
    form.partFields.remove(index);
  };

  return (
    <div className="space-y-4 rounded-xl border border-border/40 bg-gradient-to-b from-muted/30 to-transparent p-5">
      <p className="text-sm font-semibold text-foreground flex items-center gap-2">
        <Cog className="h-4 w-4 text-primary" />
        Piese
      </p>

      <div className="space-y-3">
        {form.partFields.fields.map((field, index) => (
          <div key={field._rhf_id} className="space-y-2 rounded-md border border-border/60 p-3">
            <div className="flex items-center gap-2">
              <Input
                className="flex-1 h-9 text-sm"
                placeholder="Denumire piesă"
                {...form.form.register(`parts.${index}.part_name`)}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8 shrink-0"
                onClick={() => handleRemove(index)}
              >
                <Trash2 className="h-3.5 w-3.5 text-destructive" />
              </Button>
            </div>
            <div className="flex items-center gap-2">
              <Input
                type="number"
                className="w-16 h-9 text-sm text-center"
                placeholder="Cant."
                value={parts[index]?.quantity ?? ''}
                onChange={(e) => form.form.setValue(`parts.${index}.quantity`, Number(e.target.value) || 0, { shouldDirty: true })}
              />
              <Input
                type="number"
                className="w-28 h-9 text-sm"
                placeholder="Preț unit."
                value={parts[index]?.unit_price ?? ''}
                onChange={(e) => form.form.setValue(`parts.${index}.unit_price`, Number(e.target.value) || 0, { shouldDirty: true })}
              />
              <span className="ml-auto text-sm font-medium shrink-0">
                {formatCurrency((parts[index]?.quantity || 0) * (parts[index]?.unit_price || 0))} RON
              </span>
            </div>
          </div>
        ))}
      </div>

      <Button
        type="button"
        variant="outline"
        size="sm"
        className="h-9 text-sm"
        onClick={() => form.partFields.append({ part_name: '', part_number: null, quantity: 1, unit_price: 0, supplier: null })}
      >
        <Plus className="h-3.5 w-3.5 mr-1" />
        Adaugă Piesă
      </Button>

      <div className="text-right text-sm font-semibold pt-2 border-t">
        Subtotal Piese: {formatCurrency(form.partsSubtotal)} RON
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Run `npx tsc --noEmit`**

- [ ] **Step 3: Commit**

```bash
git add src/components/service/ServicePartsTab.tsx
git commit -m "refactor(service): ServicePartsTab uses useFieldArray"
```

---

## Task 5: Update `ServiceFormShell.tsx` — form submit via onSubmit

**Files:**
- Modify: `src/components/service/ServiceFormShell.tsx`

Shell's `onSubmit` prop changes from `() => void` to `(e?: React.BaseSyntheticEvent) => Promise<void>` — the hook-level `form.handleSubmit` wrapper.

- [ ] **Step 1: Update the props interface**

Change in `ServiceFormShellProps`:

```typescript
// Old:
onSubmit: () => void;

// New:
onSubmit: (e?: React.BaseSyntheticEvent) => Promise<void>;
```

- [ ] **Step 2: Change `<form onSubmit>` from preventDefault to real submit**

Replace:
```tsx
<form onSubmit={(e) => e.preventDefault()} className="space-y-6">
```

With:
```tsx
<form onSubmit={onSubmit} className="space-y-6">
```

- [ ] **Step 3: Change submit buttons from `onClick={onSubmit}` to `type="submit"`**

The two submit buttons (lines 87-94 for photos tab submit and lines 98-108 for edit-mode Actualizează) currently use `onClick={onSubmit}`. Change them to `type="submit"` and remove the `onClick`:

For the photos tab submit button:
```tsx
<Button
  type="submit"
  size="sm"
  disabled={isSubmitting || !canSubmit}
>
  {isSubmitting ? 'Se salvează...' : isEditMode ? 'Salvează' : 'Adaugă Comandă'}
</Button>
```

For the edit-mode Actualizează button:
```tsx
<Button
  type="submit"
  variant="default"
  size="sm"
  disabled={isSubmitting || !canSubmit}
>
  <Save className="h-4 w-4 mr-2" />
  {isSubmitting ? 'Se salvează...' : 'Actualizează'}
</Button>
```

- [ ] **Step 4: Run `npx tsc --noEmit`**

- [ ] **Step 5: Commit**

```bash
git add src/components/service/ServiceFormShell.tsx
git commit -m "refactor(service): ServiceFormShell uses native form submit"
```

---

## Task 6: Update `ServiceFormDialog.tsx` — pass simplified props

**Files:**
- Modify: `src/components/service/ServiceFormDialog.tsx`

The dialog now passes `form.onFormSubmit` instead of `form.handleSubmit`, and the type of `onSubmit` on Shell changed.

- [ ] **Step 1: Update the Shell prop wiring**

Replace `onSubmit={form.handleSubmit}` with `onSubmit={form.onFormSubmit}`:

```tsx
export function ServiceFormDialog({
  open,
  onOpenChange,
  order,
  onSubmit,
  isSubmitting,
  mode = 'dialog',
  fixedCarId,
  defaultTab,
  onTabChangeExternal,
}: ServiceFormDialogProps) {
  const form = useServiceForm({
    open,
    order,
    defaultTab,
    fixedCarId,
    onSubmit,
    onClose: () => onOpenChange(false),
    onTabChangeExternal,
  });

  return (
    <ServiceFormShell
      order={order}
      activeTab={form.activeTab}
      isSubmitting={isSubmitting}
      canSubmit={form.canSubmit}
      mode={mode}
      open={open}
      onOpenChange={onOpenChange}
      onClose={form.handleCloseAttempt}
      onContinue={form.handleContinue}
      onBack={form.handleBack}
      onSubmit={form.onFormSubmit}
      showCloseConfirm={form.showCloseConfirm}
      setShowCloseConfirm={form.setShowCloseConfirm}
      onConfirmClose={form.confirmClose}
    >
      <ServiceFormContent form={form} />
    </ServiceFormShell>
  );
}
```

- [ ] **Step 2: Run `npx tsc --noEmit`**

Expected: All type errors resolved across the Service module. Zero errors.

- [ ] **Step 3: Commit**

```bash
git add src/components/service/ServiceFormDialog.tsx
git commit -m "refactor(service): ServiceFormDialog passes RHF onFormSubmit"
```

---

## Task 7: Extract `useServicePhotoUpload` hook

**Files:**
- Create: `src/hooks/useServicePhotoUpload.ts`
- Modify: `src/pages/service/ServiceFormPage.tsx`

Extract the `uploadPendingPhotos` function from ServiceFormPage into a reusable hook.

- [ ] **Step 1: Create `src/hooks/useServicePhotoUpload.ts`**

```typescript
import { supabase } from '@/integrations/supabase/client';
import { validateFileMagicBytes } from '@/lib/fileValidation';
import type { PendingPhoto } from '@/components/service/ServicePhotoUpload';

const ALLOWED_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp']);

export async function uploadPendingPhotos(
  orderId: string,
  dealershipId: string,
  userId: string,
  pendingPhotos: PendingPhoto[]
): Promise<{ uploaded: number; failed: number }> {
  let uploaded = 0;
  let failed = 0;

  try {
    for (const photo of pendingPhotos) {
      try {
        const ext = (photo.file.name.split('.').pop() || 'jpg').toLowerCase();
        if (!ALLOWED_EXTENSIONS.has(ext)) {
          failed++;
          continue;
        }

        const isValidFile = await validateFileMagicBytes(photo.file);
        if (!isValidFile) {
          failed++;
          continue;
        }

        const storagePath = `${dealershipId}/${orderId}/${crypto.randomUUID()}.${ext}`;

        const { error: uploadError } = await supabase.storage
          .from('service-photos')
          .upload(storagePath, photo.file);
        if (uploadError) throw uploadError;

        const { error: dbError } = await supabase.from('service_photos').insert({
          service_order_id: orderId,
          dealership_id: dealershipId,
          uploaded_by: userId,
          photo_type: photo.photoType,
          storage_path: storagePath,
          description: photo.description.trim() || null,
          sort_order: uploaded,
        });
        if (dbError) {
          await supabase.storage.from('service-photos').remove([storagePath]);
          throw dbError;
        }
        uploaded++;
      } catch (err) {
        console.error('Failed to upload photo:', err);
        failed++;
      }
    }
  } finally {
    pendingPhotos.forEach((p) => URL.revokeObjectURL(p.previewUrl));
  }

  return { uploaded, failed };
}
```

- [ ] **Step 2: Update `ServiceFormPage.tsx` to import from new hook**

Replace the inline `uploadPendingPhotos` function and `ALLOWED_EXTENSIONS` constant with an import:

```typescript
import { uploadPendingPhotos } from '@/hooks/useServicePhotoUpload';
```

Remove lines 11-71 from ServiceFormPage (the `ALLOWED_EXTENSIONS` constant and `uploadPendingPhotos` function). Also remove the now-unused imports:
- `validateFileMagicBytes` from `@/lib/fileValidation`
- `supabase` from `@/integrations/supabase/client`

Keep: `PendingPhoto` import (still used by `handleFormSubmit`), `useAuth`, `useServiceOrders`, `useServiceOrderById`, `toast`, `Loader2`, router hooks.

- [ ] **Step 3: Run `npx tsc --noEmit`**

Expected: Zero errors.

- [ ] **Step 4: Commit**

```bash
git add src/hooks/useServicePhotoUpload.ts src/pages/service/ServiceFormPage.tsx
git commit -m "refactor(service): extract uploadPendingPhotos to useServicePhotoUpload"
```

---

## Task 8: Final verification — `tsc` + existing tests

**Files:** None modified — verification only.

- [ ] **Step 1: Run TypeScript check**

```bash
npx tsc --noEmit
```

Expected: Zero errors.

- [ ] **Step 2: Run existing tests**

```bash
npx vitest run src/test/service-integration.test.tsx
```

Expected: All tests pass. If any fail, investigate — the test may reference the old interface.

- [ ] **Step 3: Run full test suite**

```bash
npx vitest run
```

Expected: 951+ tests pass, zero failures.

- [ ] **Step 4: Commit (if any test fixes were needed)**

```bash
git commit -m "fix(service): update tests for RHF form interface"
```

---

## Spec Coverage Checklist

| Spec requirement | Task |
|---|---|
| `useServiceForm.ts` full rewrite: Zod schema, useForm, useFieldArray | Task 1 |
| `ServiceGeneralTab.tsx` — Controller/register + error display | Task 2 |
| `ServiceFormShell.tsx` — real form submit | Task 5 |
| `ServiceFormPage.tsx` — move photo upload to hook | Task 7 |
| `ServiceFormDialog.tsx` — pass form object | Task 6 |
| isDirty via `form.formState.isDirty` | Task 1 (Step 5) |
| form.reset only on order.id change | Task 1 (Step 5) |
| getTabWithFirstError error routing | Task 1 (Steps 2, 5) |
| Validation errors inline (car_id, reception_date) | Task 2 (Steps 3-4) |
| beforeunload with RHF isDirty | Task 1 (Step 5) |
| useFieldArray with `keyName: '_rhf_id'` | Task 1 (Step 5) |
| nullableNumber preprocessor (empty → null) | Task 1 (Step 1) |
| total_price NOT in schema — derived | Task 1 (Steps 1, 5) |
| Dual mode (dialog + page) works | Task 5 + 6 |
| Notes section unchanged (mutations) | Task 1 (kept as-is) |
| Photos unchanged (file state) | Task 1 (kept as-is) |
