# Inventory Page — Clone Customers Design

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make `/inventory` structurally identical to `/customers` — same spacing, sizes, colors, layout, pagination, batch actions, table design — so navigating between pages only changes the title and domain content.

**Architecture:** Pure UI refactor across 4 files. No logic, schema, or hook changes. Gold standard = `CustomersIndex.tsx` + `CustomersList.tsx` + `CustomersFilters.tsx` + `CustomersKpiCards.tsx`. Every className, prop, and layout decision must match exactly.

**Tech Stack:** React 18, TailwindCSS, shadcn/ui, Biome

---

## File Map

| File | Action | Responsibility |
|------|--------|----------------|
| `src/pages/cars/CarsIndex.tsx` | Modify | Root spacing, button style |
| `src/components/cars/CarsKpiCards.tsx` | Modify | Text sizes, colors, grid |
| `src/components/cars/CarsFilters.tsx` | Modify | Mobile + desktop layout, text sizes, remove desktop batch actions |
| `src/components/cars/CarsList.tsx` | Modify | Table rows, headers, actions, batch actions in header, pagination, in-stock column |

---

## Spec: Exact Differences to Fix

### A. Root Page (CarsIndex.tsx)

| Property | Customers (Gold) | Cars (Current) | Fix |
|----------|-------------------|-----------------|-----|
| Root spacing | `space-y-5` | `space-y-4 md:space-y-6` | `space-y-5` |
| Add button | `size="sm"` | no size, `w-full sm:w-auto` | `size="sm"` + keep `w-full sm:w-auto` for responsive |

### B. KPI Cards (CarsKpiCards.tsx)

| Property | Customers (Gold) | Cars (Current) | Fix |
|----------|-------------------|-----------------|-----|
| Value text | `text-base font-bold leading-tight` | `text-lg font-bold` | Match customers |
| Label text | `text-xs text-muted-foreground leading-tight` | `text-xs text-muted-foreground` | Add `leading-tight` |
| Grid | `grid-cols-2 md:grid-cols-3 lg:grid-cols-5` + last-child span | `grid-cols-2 lg:grid-cols-3 xl:grid-cols-6` | `grid-cols-2 md:grid-cols-3 lg:grid-cols-6` (6 cards, same breakpoint rhythm) |
| Colors | `text-X-700 dark:text-X-300` + `bg-X-100 dark:bg-X-950` | `text-X-600 dark:text-X-400` + `bg-X-100 dark:bg-X-900/30` | Match customers pattern |
| Total card | Specific color (slate-700/slate-100) | `text-primary bg-primary/10` | Use `text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-950` |

### C. Filters (CarsFilters.tsx)

| Property | Customers (Gold) | Cars (Current) | Fix |
|----------|-------------------|-----------------|-----|
| Mobile search | `pl-9 h-8` | `pl-9` (no h-8) | Add `h-8` |
| Mobile filter row | `<div className="flex gap-2">` | `<div className="space-y-2">` | `flex gap-2` |
| Mobile filter btn | `flex-1 h-8` | `w-full` | `flex-1 h-8` |
| Mobile export btn | `size="icon" className="h-8 w-8"` (icon-only) | `className="w-full" size="sm"` (full-width text) | Icon-only `h-8 w-8` |
| Sheet content | `p-0 [&>button:last-child]:hidden` + custom header with close btn | Default | Match customers |
| Sheet inner | `px-4 py-4 space-y-4` | `mt-6 space-y-4` | `px-4 py-4 space-y-4` |
| Mobile filter labels | `text-sm font-medium` | `text-xs font-medium` | Fix to `text-sm` |
| Mobile reset btn | `className="w-full h-8"` | No `h-8` | Add `h-8` |
| Mobile filter badge | `text-sm` in badge count | `text-xs` | Fix to `text-sm` |
| Mobile batch FAB | `createPortal` + bottom `Sheet` with drag handle | Floating `div` popup | Clone customers pattern |
| Desktop search | `min-w-[160px] max-w-[250px]`, `text-sm` | `min-w-[200px] max-w-sm`, `text-xs` | Match customers |
| Desktop filter text | `text-sm` | `text-xs` | `text-sm` everywhere |
| Desktop popover options | `text-sm` | `text-xs` | `text-sm` |
| Desktop reset btn | `className="text-sm h-8"`, icon `h-3 w-3 mr-1` | no className, icon `h-4 w-4 mr-1` | Match customers |
| Desktop batch actions | Not present (in table header) | Present in filters | **Remove** from filters |
| Desktop export | `className="ml-auto h-8 text-sm"`, icon `h-3.5 w-3.5 mr-1` | Conditional with batch | Always show, match style |

### D. Table (CarsList.tsx)

| Property | Customers (Gold) | Cars (Current) | Fix |
|----------|-------------------|-----------------|-----|
| Table row | `[&>td]:py-2 even:bg-muted/30` | neither | Add both |
| Header columns | `text-xs uppercase tracking-wider` | plain text | Add `uppercase tracking-wider` |
| Batch actions | In `<TableHead colSpan={8}>` when selected | Not in table | Add (clone from customers) |
| Eye button | `h-7 w-7`, icon `h-3.5 w-3.5` | `h-8 w-8`, icon `h-4 w-4`, + `hidden xl:inline-flex` | `h-7 w-7`, always visible |
| Pencil button | Not present | `h-8 w-8 hidden xl:inline-flex` | **Remove** |
| Trash button | Not present | `h-8 w-8 hidden xl:inline-flex` | **Remove** |
| In-stock column | N/A | Dot `h-2 w-2` + colored text | **Remove dot**, keep colored text only |
| Pagination layout | `flex items-center justify-between` | `flex flex-col items-center` | Match customers |
| Pagination buttons | `size="icon" className="h-8 w-8"` with ChevronLeft/Right | `size="sm"` text "Anterior/Următor" | Icon buttons with arrows |
| Pagination ellipsis | Smart ellipsis with `...` spans | Simple 5-page window | Clone customers logic |

### E. New Props for CarsList

CarsList needs these new props to support batch actions in table header:
- `onBatchStatusChange?: (status: string) => void`
- `onBatchDelete?: () => void`
- `onBatchExport?: () => void`

These are currently passed to CarsFilters — they'll be passed to BOTH (CarsFilters keeps them for mobile FAB, CarsList uses them for desktop header).

---

## Tasks

### Task 1: CarsIndex.tsx — Root Spacing + Button

**Files:**
- Modify: `src/pages/cars/CarsIndex.tsx:541` (root div), `:572` (button)

- [ ] **Step 1: Fix root spacing**

Change line 541:
```tsx
// FROM:
<div className="space-y-4 md:space-y-6">
// TO:
<div className="space-y-5">
```

- [ ] **Step 2: Fix Add button**

Change line 572:
```tsx
// FROM:
<Button className="w-full sm:w-auto" onClick={handleAddCar}>
// TO:
<Button size="sm" className="w-full sm:w-auto" onClick={handleAddCar}>
```

- [ ] **Step 3: Verify — run `npx tsc --noEmit`**

Expected: PASS (only className and prop changes, no new props yet)

**Note:** Passing batch action props to CarsList is deferred to Task 4 (after the interface is updated) to avoid interim tsc failures.

---

### Task 2: CarsKpiCards.tsx — Text, Colors, Grid

**Files:**
- Modify: `src/components/cars/CarsKpiCards.tsx`

- [ ] **Step 1: Fix grid classes**

Change line 102:
```tsx
// FROM:
<div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
// TO:
<div className="grid gap-3 grid-cols-2 md:grid-cols-3 lg:grid-cols-6">
```

- [ ] **Step 2: Fix value text size**

Change line 111:
```tsx
// FROM:
<p className="text-lg font-bold">{card.value}</p>
// TO:
<p className="text-base font-bold leading-tight">{card.value}</p>
```

- [ ] **Step 3: Fix label text**

Change line 112:
```tsx
// FROM:
<p className="text-xs text-muted-foreground">{card.label}</p>
// TO:
<p className="text-xs text-muted-foreground leading-tight">{card.label}</p>
```

- [ ] **Step 4: Fix card colors to match customers pattern**

Replace the entire `cards` array (lines 62-98) with:
```tsx
const cards = [
  {
    label: 'Total Mașini',
    value: total,
    icon: Car,
    color: 'text-slate-700 dark:text-slate-300',
    bg: 'bg-slate-100 dark:bg-slate-950',
  },
  {
    label: 'Disponibile',
    value: available,
    icon: CircleCheck,
    color: 'text-green-700 dark:text-green-300',
    bg: 'bg-green-100 dark:bg-green-950',
  },
  {
    label: 'Rezervate',
    value: reserved,
    icon: Clock,
    color: 'text-amber-700 dark:text-amber-300',
    bg: 'bg-amber-100 dark:bg-amber-950',
  },
  {
    label: 'Vândute',
    value: sold,
    icon: BadgeCheck,
    color: 'text-blue-700 dark:text-blue-300',
    bg: 'bg-blue-100 dark:bg-blue-950',
  },
  {
    label: 'Pe Drum',
    value: inTransit,
    icon: Truck,
    color: 'text-purple-700 dark:text-purple-300',
    bg: 'bg-purple-100 dark:bg-purple-950',
  },
  {
    label: 'În Conformizare',
    value: inCompliance,
    icon: Wrench,
    color: 'text-orange-700 dark:text-orange-300',
    bg: 'bg-orange-100 dark:bg-orange-950',
  },
];
```

- [ ] **Step 5: Verify — run `npx tsc --noEmit`**

Expected: PASS (no type changes)

---

### Task 3: CarsFilters.tsx — Mobile + Desktop Layout

**Files:**
- Modify: `src/components/cars/CarsFilters.tsx`

This is the largest task. Work section by section.

- [ ] **Step 1: Fix mobile search input height**

Find the mobile search input (~line 913):
```tsx
// FROM:
className="pl-9"
// TO:
className="pl-9 h-8"
```

- [ ] **Step 2: Fix mobile filter row layout**

Change the container around the Sheet + Export button. Replace `<div className="space-y-2">` with `<div className="flex gap-2">` (~line 916).

- [ ] **Step 3: Fix mobile filter button**

Change the SheetTrigger button (~line 919):
```tsx
// FROM:
<Button variant="outline" className="w-full">
// TO:
<Button variant="outline" className="flex-1 h-8">
```

- [ ] **Step 4: Fix mobile export button to icon-only**

Change the export button when selectedCount === 0 (~line 948):
```tsx
// FROM:
<Button variant="outline" className="w-full" size="sm" onClick={onExport}>
  <Download className="h-4 w-4 mr-1.5" />
  Export CSV
</Button>
// TO:
<Button variant="outline" size="icon" className="h-8 w-8" onClick={onExport}>
  <Download className="h-4 w-4" />
</Button>
```

- [ ] **Step 5: Fix Sheet content to match customers**

Replace SheetContent (~line 932):
```tsx
// FROM:
<SheetContent side="right" className="w-[320px] sm:w-[380px]">
  <SheetHeader>
    <SheetTitle>Filtre</SheetTitle>
  </SheetHeader>
  <div className="mt-6 space-y-4">
// TO:
<SheetContent side="right" className="w-[320px] sm:w-[380px] p-0 [&>button:last-child]:hidden">
  <SheetHeader className="flex flex-row items-center justify-between px-4 pt-4 pb-2 border-b space-y-0">
    <SheetTitle className="text-sm font-semibold">Filtre</SheetTitle>
    <SheetClose asChild>
      <Button variant="ghost" size="icon" className="h-7 w-7 rounded-full">
        <X className="h-4 w-4" />
        <span className="sr-only">Închide</span>
      </Button>
    </SheetClose>
  </SheetHeader>
  <div className="px-4 py-4 space-y-4">
```

Add `SheetClose` to the imports from `@/components/ui/sheet`.
Add `createPortal` to the imports: `import { createPortal } from 'react-dom';`

- [ ] **Step 5b: Fix mobile filter labels text size**

In `mobileFilterControls()`, change ALL `<label>` elements from `text-xs` to `text-sm`:
- Status label (~line 611): `text-xs font-medium` → `text-sm font-medium`
- Make label (~line 664): `text-xs font-medium` → `text-sm font-medium`
- Condition label (~line 729): `text-xs font-medium` → `text-sm font-medium`
- Year label (~line 747): `text-xs font-medium` → `text-sm font-medium`
- Price label (~line 772): `text-xs font-medium` → `text-sm font-medium`
- Age label (~line 795): `text-xs font-medium` → `text-sm font-medium`
- Alert label (~line 849): `text-xs font-medium` → `text-sm font-medium`

- [ ] **Step 5c: Fix mobile filter badge text size**

In the mobile Filtre button badge (~line 925):
```tsx
// FROM:
className="ml-1.5 h-5 w-5 p-0 flex items-center justify-center text-xs rounded-full"
// TO:
className="ml-1.5 h-5 w-5 p-0 flex items-center justify-center text-sm rounded-full"
```

- [ ] **Step 5d: Fix mobile reset button height**

In the Sheet content reset button (~line 939):
```tsx
// FROM:
<Button variant="secondary" size="sm" onClick={resetFilters} className="w-full">
// TO:
<Button variant="secondary" size="sm" onClick={resetFilters} className="w-full h-8">
```

- [ ] **Step 5e: Rewrite mobile batch actions to match customers pattern**

Replace the entire mobile batch actions section (~lines 956-1032) with the customers pattern using `createPortal` + bottom `Sheet`:

```tsx
{selectedCount > 0 && (
  <>
    {!mobileBatchOpen &&
      createPortal(
        <div
          className="fixed right-4 z-50 md:hidden"
          style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 1.5rem)' }}
        >
          <button
            type="button"
            className="h-14 w-14 rounded-full bg-primary text-primary-foreground shadow-lg flex items-center justify-center text-lg font-bold hover:bg-primary/90 transition-colors"
            aria-label={`Acțiuni pentru ${selectedCount} mașini selectate`}
            onClick={() => setMobileBatchOpen(true)}
          >
            {selectedCount}
          </button>
        </div>,
        document.body
      )}
    <Sheet open={mobileBatchOpen} onOpenChange={setMobileBatchOpen}>
      <SheetContent
        side="bottom"
        className="rounded-t-xl px-0 pb-[env(safe-area-inset-bottom,0px)]"
        aria-describedby={undefined}
      >
        {/* Drag handle */}
        <div className="mx-auto mt-2 mb-1 h-1.5 w-12 rounded-full bg-muted" />
        {/* Header */}
        <SheetHeader className="px-4 py-3 border-b space-y-0">
          <SheetTitle className="text-sm font-semibold text-left">
            {selectedCount} {selectedCount === 1 ? 'mașină selectată' : 'mașini selectate'}
          </SheetTitle>
        </SheetHeader>
        {/* Status options */}
        {onBatchStatusChange && (
          <div className="px-2 pt-2 pb-1">
            <p className="px-2 py-1 text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
              Schimbă status
            </p>
            {statusOptions.map((s) => (
              <button
                key={s.value}
                type="button"
                aria-label={`Schimbă status în ${s.label}`}
                className="flex items-center gap-3 w-full px-3 py-2.5 text-sm rounded-md hover:bg-muted transition-colors text-left"
                onClick={() => {
                  onBatchStatusChange(s.value);
                  setMobileBatchOpen(false);
                }}
              >
                {s.label}
              </button>
            ))}
          </div>
        )}
        {/* Export + Delete */}
        <div className="border-t mx-4" />
        <div className="p-2 grid grid-cols-2 gap-2">
          {onBatchExport && (
            <Button
              variant="outline"
              size="sm"
              className="h-9 text-sm"
              onClick={() => {
                onBatchExport();
                setMobileBatchOpen(false);
              }}
            >
              <Download className="h-3.5 w-3.5 mr-1.5" />
              Export CSV
            </Button>
          )}
          {onBatchDelete && (
            <Button
              variant="outline"
              size="sm"
              className="h-9 text-sm text-destructive hover:text-destructive"
              onClick={() => {
                onBatchDelete();
                setMobileBatchOpen(false);
              }}
            >
              <Trash2 className="h-3.5 w-3.5 mr-1.5" />
              Șterge
            </Button>
          )}
        </div>
        {/* Deselect */}
        {onClearSelection && (
          <div className="px-2 pb-4">
            <Button
              variant="ghost"
              size="sm"
              className="w-full h-9 text-sm text-muted-foreground"
              onClick={() => {
                onClearSelection();
                setMobileBatchOpen(false);
              }}
            >
              <X className="h-3.5 w-3.5 mr-1.5" />
              Deselectează tot
            </Button>
          </div>
        )}
      </SheetContent>
    </Sheet>
  </>
)}
```

- [ ] **Step 6: Fix desktop search dimensions**

Change desktop search container (~line 1037):
```tsx
// FROM:
<div className="relative flex-1 min-w-[200px] max-w-sm">
// TO:
<div className="relative flex-1 min-w-[160px] max-w-[250px]">
```

Change desktop search input (~line 1043):
```tsx
// FROM:
className="pl-8 h-8 text-xs"
// TO:
className="pl-8 h-8 text-sm"
```

- [ ] **Step 7: Fix desktop filter button text sizes**

For ALL desktop filter buttons, change `text-xs` to `text-sm` in the className. This affects:

1. Status button (~line 257): `text-xs h-8` → `text-sm h-8`
2. Make button (~line 315): `text-xs h-8` → `text-sm h-8`
3. Condition SelectTrigger (~line 366): `text-xs md:text-xs h-8` → `text-sm h-8`
4. Year button (~line 387): `text-xs h-8` → `text-sm h-8`
5. Price button (~line 441): `text-xs h-8` → `text-sm h-8`
6. Age Range button (~line 497): `text-xs h-8` → `text-sm h-8`
7. Alert button (~line 549): `text-xs h-8` → `text-sm h-8`

Also fix popover option text sizes from `text-xs` to `text-sm`:
- Status options (~line 272): `text-xs` → `text-sm`
- Status reset (~line 287): `text-xs` → `text-sm`
- Condition select items (~line 370, 374): `text-xs` → `text-sm`
- Age options (~line 511): `text-xs` → `text-sm`
- Age reset (~line 526): `text-xs` → `text-sm`
- Alert options (~line 563): `text-xs` → `text-sm`
- Alert reset (~line 578): `text-xs` → `text-sm`

**Note:** Keep Make popover using Command component — its internal text sizing is handled by the component.

- [ ] **Step 8: Fix desktop reset button**

Change the reset button (~line 1050):
```tsx
// FROM:
<Button variant="ghost" size="sm" onClick={resetFilters}>
  <X className="h-4 w-4 mr-1" />
  Resetează
</Button>
// TO:
<Button variant="ghost" size="sm" className="text-sm h-8" onClick={resetFilters}>
  <X className="h-3 w-3 mr-1" />
  Resetează
</Button>
```

- [ ] **Step 9: Remove desktop batch actions, simplify export**

Replace the entire desktop batch/export section (~lines 1057-1101):
```tsx
// FROM:
{selectedCount > 0 ? (
  <div className="ml-auto flex items-center gap-2 shrink-0">
    ...batch actions...
  </div>
) : (
  onExport && (
    <Button variant="outline" size="sm" onClick={onExport} className="ml-auto shrink-0">
      <Download className="h-4 w-4 mr-1.5" />
      Export CSV
    </Button>
  )
)}
// TO:
{onExport && (
  <Button variant="outline" size="sm" onClick={onExport} className="ml-auto h-8 text-sm">
    <Download className="h-3.5 w-3.5 mr-1" />
    Export CSV
  </Button>
)}
```

- [ ] **Step 10: Verify — run `npx tsc --noEmit`**

Expected: PASS (or minor import issue for SheetClose — fix if needed)

---

### Task 4: CarsList.tsx — Table, Actions, Batch Header, Pagination, In-Stock

**Files:**
- Modify: `src/components/cars/CarsList.tsx`
- Modify: `src/pages/cars/CarsIndex.tsx` (pass new props)

This is the most complex task. Work section by section.

- [ ] **Step 1: Add batch action props to interface**

Update `CarsListProps` interface (~line 62):
```tsx
interface CarsListProps {
  cars: Car[];
  isLoading: boolean;
  onViewDetails: (car: Car) => void;
  onEdit: (car: Car) => void;
  onDelete: (car: Car) => void;
  onReserve?: (car: Car) => void;
  onStatusChange?: (car: Car, status: string) => void;
  onCreateDocument?: (car: Car, type?: string) => void;
  onAdd?: () => void;
  selectedIds: Set<string>;
  onSelectionChange: (ids: Set<string>) => void;
  onBatchStatusChange?: (status: string) => void;
  onBatchDelete?: () => void;
  onBatchExport?: () => void;
}
```

Destructure in the component (~line 282):
```tsx
export const CarsList = ({
  ...existing props...,
  onBatchStatusChange,
  onBatchDelete,
  onBatchExport,
}: CarsListProps) => {
```

- [ ] **Step 1b: Pass batch action props in CarsIndex.tsx**

In `src/pages/cars/CarsIndex.tsx`, update the `<CarsList>` component call (~line 598) to pass the new props:
```tsx
<CarsList
  cars={cars}
  isLoading={isLoading}
  onViewDetails={handleViewDetails}
  onEdit={handleEdit}
  onDelete={setCarToDelete}
  onStatusChange={(car, status) => handleStatusChange(car.id, status)}
  onCreateDocument={handleCreateDocument}
  onReserve={handleReserve}
  onAdd={handleAddCar}
  selectedIds={selectedCarIds}
  onSelectionChange={setSelectedCarIds}
  onBatchStatusChange={handleBatchStatusChange}
  onBatchDelete={() => setShowBatchDeleteConfirm(true)}
  onBatchExport={handleExport}
/>
```

- [ ] **Step 2: Add imports for batch action icons**

Add to existing imports from lucide-react (~line 1):
```tsx
import {
  ...existing...,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  X,
} from 'lucide-react';
```

Also add DropdownMenu imports if not already present. Check existing imports — the file already imports DropdownMenu components, so just add any missing ones. Need `DropdownMenuContent`, `DropdownMenuItem`, `DropdownMenuTrigger` — these are already imported.

- [ ] **Step 3: Fix table row styling**

Change table body rows (~line 549):
```tsx
// FROM:
className={cn(
  'hover:bg-muted/50 bg-white dark:bg-background',
  selectedIds.has(car.id) && 'bg-primary/5'
)}
// TO:
className={cn(
  'bg-white dark:bg-background hover:bg-muted/50 [&>td]:py-2 even:bg-muted/30',
  selectedIds.has(car.id) && 'bg-primary/5'
)}
```

- [ ] **Step 4: Fix table header — add uppercase + batch actions**

Replace the entire `<TableHeader>` section (~lines 528-544) with:
```tsx
<TableHeader className="sticky top-0 z-10">
  <TableRow className="bg-muted/40 dark:bg-muted/40 [&>th]:py-1.5 [&>th]:text-[12.5px]">
    <TableHead>
      <Checkbox
        checked={allSelected ? true : someSelected ? 'indeterminate' : false}
        onCheckedChange={toggleAll}
        aria-label="Selectează toate mașinile"
      />
    </TableHead>
    {(someSelected || allSelected) ? (
      <TableHead colSpan={8}>
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium whitespace-nowrap">
            {selectedIds.size} selectați
          </span>
          {onBatchStatusChange && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" className="h-7 text-xs px-2 gap-1">
                  Status
                  <ChevronDown className="h-3 w-3" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="text-xs">
                {STATUS_OPTIONS.map((o) => (
                  <DropdownMenuItem
                    key={o.value}
                    className="text-xs"
                    onSelect={() => onBatchStatusChange(o.value)}
                  >
                    {o.label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          {onBatchDelete && (
            <Button
              variant="outline"
              size="sm"
              className="h-7 text-xs text-destructive hover:text-destructive"
              onClick={onBatchDelete}
            >
              <Trash2 className="h-3 w-3 mr-1" />
              Șterge
            </Button>
          )}
          {onBatchExport && (
            <Button
              variant="outline"
              size="sm"
              className="h-7 text-xs"
              onClick={onBatchExport}
            >
              <Download className="h-3 w-3 mr-1" />
              Export
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            className="h-7 w-7 px-0"
            onClick={() => onSelectionChange(new Set())}
          >
            <X className="h-3.5 w-3.5" />
          </Button>
        </div>
      </TableHead>
    ) : (
      <>
        <TableHead className="text-xs uppercase tracking-wider">Mașină</TableHead>
        <TableHead className="text-xs uppercase tracking-wider">Motor</TableHead>
        <TableHead className="text-xs uppercase tracking-wider">În stoc</TableHead>
        <TableHead className="text-xs uppercase tracking-wider">An / KM</TableHead>
        <TableHead className="text-xs uppercase tracking-wider">ITP/RCA</TableHead>
        <TableHead className="text-xs uppercase tracking-wider">Preț</TableHead>
        <TableHead className="text-xs uppercase tracking-wider">Status</TableHead>
        <TableHead className="text-xs uppercase tracking-wider">Acțiuni</TableHead>
      </>
    )}
  </TableRow>
</TableHeader>
```

- [ ] **Step 5: Fix action column — remove Pencil and Trash, fix Eye size**

Replace the actions TableCell content (~lines 656-707):
```tsx
<TableCell>
  <div className="flex items-center gap-0.5">
    <Button
      variant="ghost"
      size="icon"
      className="h-7 w-7"
      title="Detalii"
      onClick={(e) => {
        e.stopPropagation();
        onViewDetails(car);
      }}
    >
      <Eye className="h-3.5 w-3.5 text-muted-foreground" />
    </Button>
    <CarActionsDropdown
      car={car}
      onViewDetails={onViewDetails}
      onEdit={onEdit}
      onDelete={onDelete}
      onReserve={onReserve}
      onStatusChange={onStatusChange}
      onCreateDocument={onCreateDocument}
      onShowReservation={setReservationCar}
      onCopyVIN={handleCopyVIN}
      onShare={setShareCar}
    />
  </div>
</TableCell>
```

Key changes:
- Eye button: `h-8 w-8 hidden xl:inline-flex` → `h-7 w-7` (always visible)
- Eye icon: `h-4 w-4` → `h-3.5 w-3.5`
- Pencil button: **REMOVED**
- Trash button: **REMOVED**

- [ ] **Step 6: Fix In-Stock column — remove dots**

Replace the In-Stock TableCell content (~lines 602-612):
```tsx
<TableCell>
  {(() => {
    const { days, label } = getDaysInStock(car.invoice_date);
    return (
      <span className={cn('text-sm font-medium', getAgeColorClass(days))}>
        {label}
      </span>
    );
  })()}
</TableCell>
```

Changes:
- Removed the wrapper `<div className="flex items-center gap-2">`
- Removed the dot `<span className={cn('h-2 w-2 rounded-full', getAgeDotClass(days))} />`
- Kept only the colored text

- [ ] **Step 7: Fix pagination — clone customers layout**

Replace the entire pagination section (~lines 715-757):
```tsx
{totalPages > 1 && (
  <div className="flex items-center justify-between gap-2 px-2">
    <p className="text-sm text-muted-foreground">
      {cars.length === 0
        ? 'Nicio mașină'
        : `Afișare ${startIndex + 1}-${Math.min(startIndex + ITEMS_PER_PAGE, cars.length)} din ${cars.length} mașini`}
    </p>
    <div className="flex gap-1">
      <Button
        variant="outline"
        size="icon"
        className="h-8 w-8"
        onClick={() => goToPage(Math.max(1, currentPage - 1))}
        disabled={currentPage === 1}
      >
        <ChevronLeft className="h-4 w-4" />
      </Button>
      {(() => {
        const items: React.ReactNode[] = [];
        if (totalPages <= 7) {
          for (let p = 1; p <= totalPages; p++) {
            items.push(
              <Button
                key={p}
                variant={currentPage === p ? 'default' : 'outline'}
                size="icon"
                className="h-8 w-8"
                onClick={() => goToPage(p)}
              >
                {p}
              </Button>
            );
          }
        } else {
          items.push(
            <Button
              key={1}
              variant={currentPage === 1 ? 'default' : 'outline'}
              size="icon"
              className="h-8 w-8"
              onClick={() => goToPage(1)}
            >
              1
            </Button>
          );
          if (currentPage > 3) {
            items.push(
              <span
                key="ellipsis-left"
                className="flex h-8 w-8 items-center justify-center text-sm text-muted-foreground"
              >
                …
              </span>
            );
          }
          const start = Math.max(2, currentPage - 1);
          const end = Math.min(totalPages - 1, currentPage + 1);
          for (let p = start; p <= end; p++) {
            items.push(
              <Button
                key={p}
                variant={currentPage === p ? 'default' : 'outline'}
                size="icon"
                className="h-8 w-8"
                onClick={() => goToPage(p)}
              >
                {p}
              </Button>
            );
          }
          if (currentPage < totalPages - 2) {
            items.push(
              <span
                key="ellipsis-right"
                className="flex h-8 w-8 items-center justify-center text-sm text-muted-foreground"
              >
                …
              </span>
            );
          }
          items.push(
            <Button
              key={totalPages}
              variant={currentPage === totalPages ? 'default' : 'outline'}
              size="icon"
              className="h-8 w-8"
              onClick={() => goToPage(totalPages)}
            >
              {totalPages}
            </Button>
          );
        }
        return items;
      })()}
      <Button
        variant="outline"
        size="icon"
        className="h-8 w-8"
        onClick={() => goToPage(Math.min(totalPages, currentPage + 1))}
        disabled={currentPage === totalPages}
      >
        <ChevronRight className="h-4 w-4" />
      </Button>
    </div>
  </div>
)}
```

- [ ] **Step 8: Add React import for pagination items type**

The pagination uses `React.ReactNode[]`. Ensure React is imported:
```tsx
import React from 'react';
```

Check if it's already imported — if not, add it.

- [ ] **Step 9: Verify — run `npx tsc --noEmit`**

Expected: PASS — zero errors.

- [ ] **Step 10: Verify in browser**

Navigate to `http://localhost:8080/inventory` and check:
1. Spacing between sections = uniform 20px
2. KPI cards: same text size as /customers
3. Filters: same height, text size, layout
4. Table: zebra rows, batch actions in header, Eye + MoreVertical only
5. In-stock: no dots, just colored text
6. Pagination: horizontal layout with arrow buttons

Also navigate to `http://localhost:8080/customers` and verify visually identical structure.

---

### Task 5: Final Verification + Cleanup

- [ ] **Step 1: Run `npx tsc --noEmit`**

Expected: zero errors

- [ ] **Step 2: Run Biome format**

```bash
npx @biomejs/biome format --write src/pages/cars/CarsIndex.tsx src/components/cars/CarsKpiCards.tsx src/components/cars/CarsFilters.tsx src/components/cars/CarsList.tsx
```

- [ ] **Step 3: Remove unused imports**

After removing Pencil and Trash from the actions column, check if they're still used elsewhere in CarsList.tsx. The `Pencil` icon IS still used in the CarActionsDropdown (line 240), so keep it. The `Trash2` icon IS still used in CarActionsDropdown (line 267), so keep it.

Check if `ChevronDown`, `Download`, `X`, `ChevronLeft`, `ChevronRight` need to be added to imports — they should be added in Step 2 of Task 4.

Check if `getAgeDotClass` function is still used after removing dots from desktop. It IS still used in the mobile card view (line 489), so keep it.

- [ ] **Step 4: Browser verification — both pages side-by-side**

Open `/customers` and `/inventory` in separate tabs and compare:
- [ ] Header: title + description + button — same sizes
- [ ] KPI cards: same height, text sizes, spacing
- [ ] Filters: same search width, button heights, text sizes
- [ ] Table headers: uppercase, same style
- [ ] Table rows: zebra striping, same padding
- [ ] Actions column: Eye + MoreVertical only
- [ ] In-stock: colored text only, no dots
- [ ] Pagination: same layout with arrows
- [ ] Batch actions: appear in table header when selecting

---

## Risk Notes

1. **Filter overflow:** Inventory has 7 filter buttons vs customers' 3. Changing text from `text-xs` to `text-sm` might cause overflow on smaller desktops. Monitor at 1280px width. If overflow occurs, the `flex-wrap` should handle it gracefully, but may need width adjustments.

2. **Mobile batch actions rewritten in CarsFilters** — changed from floating div popup to `createPortal` + bottom `Sheet` (matching customers pattern). Make sure `createPortal` import is added.

3. **Grid view unaffected** — `CarsGridView.tsx` is not touched. It's inventory-specific and not part of the cloning scope.

4. **CarActionsDropdown stays unchanged** — the dropdown menu items (Edit, Delete, etc.) remain inside the dropdown. Only the inline icon buttons are removed.
