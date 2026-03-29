# Mașini / Test Drive / Rezervări — Customer Detail Tabs Redesign

## Overview

Extract and redesign three inline tab implementations from `CustomerDetailsPage.tsx` (~2835 lines) into standalone components matching the established gradient card design pattern (SalesTab, TasksTab, CommunicationTab, NotesTab).

**Target users:** Sales agents at large Romanian auto dealerships (20-50 agents per location).
**Design principle:** Each tab answers ONE primary question at a glance:
- **Mașini:** What cars is this customer connected to, and what's their status?
- **Test Drive:** What's scheduled or incomplete, and what was the outcome?
- **Rezervări:** Which reservations are active or at risk, and what action prevents loss?

---

## 1. MAȘINI TAB — `CarsTab.tsx`

### Card Structure
Single gradient card with transparent background, icon and title — matching sibling tabs.

```
┌─────────────────────────────────────────────────────────────┐
│  🚗 Mașini asociate (3)                      [+ Rezervă]   │
│─────────────────────────────────────────────────────────────│
│                                                             │
│  ┌─ Mașini de interes (active) ─────────────────────────┐  │
│  │ [img] BMW X5 2024  ● Rezervat   48.500 EUR  [→]     │  │
│  │       VIN: ...A3F2  Stoc: #1234                      │  │
│  │ [img] Audi Q7 2023  ● Test Drive  52.000 EUR  [→]   │  │
│  │       VIN: ...B7K9  Stoc: #1567                      │  │
│  └──────────────────────────────────────────────────────┘  │
│                                                             │
│  ┌─ Mașini achiziționate ───────────────────────────────┐  │
│  │ [img] Dacia Duster 2022  ● Vândut   22.000 EUR [→]  │  │
│  │       VIN: ...C1D4  Livrat: 15 feb 2025              │  │
│  └──────────────────────────────────────────────────────┘  │
│                                                             │
│  ┌─ Istoric (test drive fără rezervare/vânzare) ────────┐  │
│  │ [img] Toyota RAV4 2024  ● Doar test drive  [→]      │  │
│  │       Test drive: 10 mar 2025                        │  │
│  └──────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
```

### Data per car card
- **Thumbnail** (56×40px, rounded-md, fallback: Car icon on muted bg)
- **Make Model Year** — `text-sm font-medium`
- **Status badge** — colored, prominent:
  - `Rezervat` — amber
  - `Test Drive` — blue
  - `Contract` — purple
  - `Vândut` — green
  - `Livrat` — emerald
- **Price** — `text-sm font-semibold` right-aligned (list_price in EUR, formatted)
- **VIN last 6** — `text-xs font-mono text-muted-foreground` (hidden on mobile)
- **Stock number** — `text-xs text-muted-foreground`
- **Context line** — date relevant to the relation (reserved at / delivered at / test drive date)
- **ChevronRight** — click navigates to `/cars/:id`

### Grouping (3 sections, auto-collapsed if empty)
1. **Mașini de interes** — cars with active reservation OR scheduled test drive OR active deal (not yet delivered)
2. **Mașini achiziționate** — cars from delivered deals (status = 'livrat'/'delivered')
3. **Istoric** — cars only connected via past test drives (no deal/reservation)

### Actions
- Header button: **"Rezervă mașină"** — opens existing ReserveCarDialog
- Per card: click → navigate to car detail page
- No edit/delete on cars from this tab (managed in /cars module)

### Empty state
Icon Car + "Nicio mașină asociată acestui client."

### Data source
- Existing logic from CustomerDetailsPage: union of cars from sales, contracts, reservations, and test drives
- Filter test-drive-only cars: cars that appear in test_drives but NOT in sales/contracts/reservations

---

## 2. TEST DRIVE TAB — `TestDriveTab.tsx`

### Card Structure
Single gradient card (NOT two-column grid). All test drives in one chronological feed, sorted by urgency.

```
┌──────────────────────────────────────────────────────────────┐
│  🗓️ Test Drive-uri (4)                   [+ Programează]    │
│──────────────────────────────────────────────────────────────│
│                                                              │
│  ┌─ Programate ─────────────────────────────────────────┐   │
│  │ BMW X5 (2024)  ● Programat       29 mar, 14:00      │   │
│  │ Agent: Ion Popescu  Rută: Oraș  30 min               │   │
│  │ ☐ Act identitate  ☐ Acord semnat  ☐ Asigurare       │   │
│  │                    [✓ Finalizează] [✎] [👁] [🗑]     │   │
│  └──────────────────────────────────────────────────────┘   │
│                                                              │
│  ┌─ Finalizate ─────────────────────────────────────────┐   │
│  │ Audi Q7 (2023)  ● Finalizat  ✅ Interesat            │   │
│  │ 25 mar, 10:00  Agent: Maria Ion  12 km parcurși      │   │
│  │ Feedback: "Mașina e foarte confortabilă"              │   │
│  │                              [👁] [✎] [🗑]           │   │
│  │─────────────────────────────────────────────────────  │   │
│  │ Toyota RAV4 (2024)  ● Finalizat  ❌ Neinteresat       │   │
│  │ 20 mar, 15:30  Agent: Ion Popescu  8 km parcurși     │   │
│  │                              [👁] [✎] [🗑]           │   │
│  └──────────────────────────────────────────────────────┘   │
│                                                              │
│  ┌─ Anulate / Neprezentări ─────────────────────────────┐   │
│  │ Dacia Duster (2022)  ● Neprezentat                   │   │
│  │ 18 mar, 09:00  Agent: Ion Popescu                    │   │
│  └──────────────────────────────────────────────────────┘   │
└──────────────────────────────────────────────────────────────┘
```

### Data per test drive card
- **Car make/model (year)** — `text-sm font-medium`
- **Status badge** — colored:
  - `Programat` — blue
  - `În desfășurare` — amber (pulsing dot)
  - `Finalizat` — emerald
  - `Anulat` — destructive/red
  - `Neprezentat` — gray
- **Date/time** — `text-xs text-muted-foreground` with Calendar icon
- **Duration** — `text-xs` with Clock icon (e.g., "30 min")
- **Agent** — `text-xs` agent name
- **Route** — `text-xs` if set
- **Interested indicator** (only for completed):
  - ✅ `Interesat` — green badge
  - ❌ `Neinteresat` — gray badge
- **KM driven** (only for completed with km data): `text-xs` — e.g., "12 km parcurși"
- **Customer feedback** (only for completed, if present): `text-xs text-muted-foreground italic` — truncated to 1 line
- **Checklist summary** (only for scheduled/upcoming): 3 inline indicators showing checked/unchecked status
  - ☐/☑ Act identitate
  - ☐/☑ Acord semnat
  - ☐/☑ Asigurare activă

### Grouping (3 sections)
1. **Programate** — status = 'scheduled' or 'in_progress', sorted by date ascending (nearest first)
2. **Finalizate** — status = 'completed', sorted by date descending (most recent first)
3. **Anulate / Neprezentări** — status = 'cancelled' or 'no_show', sorted by date descending. Collapsed by default if >0 items, hidden section header if 0.

### Actions
- Header button: **"Programează"** — opens TestDriveAddDialog (existing, with customerId pre-filled)
- Per scheduled card:
  - **Finalizează** (green check) — quick status change to 'completed'
  - **Editează** (pencil) — opens TestDriveEditDialog
  - **Vezi detalii** (eye) — opens TestDriveViewDialog
  - **Șterge** (trash) — confirm dialog then delete
- Per completed card:
  - **Vezi detalii** (eye)
  - **Editează** (pencil) — to update feedback/interested/km
  - **Șterge** (trash)
- Per cancelled/no_show:
  - **Vezi detalii** (eye)
  - **Șterge** (trash)
- Actions: hover-visible on desktop (`sm:opacity-0 sm:group-hover:opacity-100`), always visible on mobile

### Checklist behavior
- **Inline display only** — show 3 small indicators (check/uncheck) next to scheduled items
- **Full editing** happens in the TestDriveViewDialog or TestDriveEditDialog (already exists)
- No step-by-step wizard (too heavy for this context)

### Data source
- `useAllTestDrives({ customerId })` — already supports customer filtering via RPC
- The RPC `search_test_drives` already accepts `p_customer_id`

---

## 3. REZERVĂRI TAB — `ReservationsTab.tsx`

### Card Structure
Single gradient card with urgency-focused layout.

```
┌──────────────────────────────────────────────────────────────┐
│  🔒 Rezervări (2)                          [+ Rezervă]       │
│──────────────────────────────────────────────────────────────│
│                                                              │
│  ┌─ Active ─────────────────────────────────────────────┐   │
│  │ [img] BMW X5 (2024)  ● Rezervat  ⏰ Expiră în 18h   │   │
│  │       Stoc: #1234  VIN: ...A3F2                      │   │
│  │       Tip: Temporară  Avans: —                       │   │
│  │       Rezervat de: Ion Popescu  28 mar, 10:00        │   │
│  │                    [✎ Editează] [✕ Anulează]         │   │
│  │─────────────────────────────────────────────────────  │   │
│  │ [img] Audi Q7 (2023)  ● Rezervat  💰 Cu avans       │   │
│  │       Stoc: #1567  VIN: ...B7K9                      │   │
│  │       Tip: Cu avans  Avans: 2.000 EUR                │   │
│  │       Rezervat de: Maria Ion  27 mar, 14:00          │   │
│  │                    [✎ Editează] [✕ Anulează]         │   │
│  └──────────────────────────────────────────────────────┘   │
│                                                              │
│  ┌─ Istoric ────────────────────────────────────────────┐   │
│  │ Dacia Duster (2022)  ● Eliberat  Motiv: Vândut      │   │
│  │ 20 mar — 22 mar 2025  Avans: 1.500 EUR              │   │
│  └──────────────────────────────────────────────────────┘   │
└──────────────────────────────────────────────────────────────┘
```

### Data per reservation card

**Active reservations:**
- **Car thumbnail** (56×40px)
- **Car make/model (year)** — `text-sm font-medium`
- **Status badge**: `Rezervat` — amber with Lock icon
- **Expiry indicator** (only for temporary type):
  - `>24h` — blue text: "Expiră în Xh" or "X zile"
  - `<24h` — amber text: "Expiră în Xh"
  - `<6h` — red text: "Expiră în Xh" (pulsing)
  - `Expirat` — red badge (if past expiry but not released)
- **Deposit badge** (only for deposit type):
  - Green outline: "Cu avans (X EUR)"
- **Stock + VIN** — `text-xs text-muted-foreground`
- **Reservation type** — "Temporară" or "Cu avans"
- **Deposit amount** — if deposit type, formatted amount; else "—"
- **Reserved by** — agent name + date
- **Car price** — `text-sm font-semibold` right-aligned

**Past reservations:**
- **Car make/model (year)** — `text-sm font-medium`
- **Status badge**:
  - `Eliberat` — gray
  - `Vândut` — green (if release_reason = 'sold')
  - `Anulat` — red (if release_reason = 'cancelled')
  - `Înlocuit` — blue (if release_reason = 'replaced')
- **Date range** — "reserved_at — released_at" formatted
- **Deposit info** — if had deposit

### Grouping (2 sections)
1. **Active** — `released_at IS NULL`, sorted by expiry ascending (soonest expiry first for urgency)
2. **Istoric** — `released_at IS NOT NULL`, sorted by released_at descending

### Actions
- Header button: **"Rezervă mașină"** — opens ReserveCarDialog in 'reserve' mode
- Per active reservation:
  - **Editează** (pencil) — opens ReservationEditDialog (new component)
  - **Anulează** (X) — confirm dialog then unreserve via RPC
- Per past reservation:
  - View only (click expands details inline or navigates to car)
- **Bulk cancel removed** — keep UI simple; agents rarely cancel more than 1 at a time on customer detail page. Bulk cancel stays on the main reservations list page.

### ReservationEditDialog (NEW)
Simple dialog matching TaskFormDialog pattern:
- **Fields:**
  - Reservation type: Select (Temporară / Cu avans) — current value pre-selected
  - Deposit amount: Number input (visible only when type = 'deposit')
  - Notes: Textarea (optional, for internal notes)
- **Footer:** Anulează / Salvează
- **Width:** max-w-lg
- **Uses:** existing `useCarReservationMutations().updateReservation`

### Data source
- `useCarReservations(customerId)` — already returns `{ reservations, activeReservations, pastReservations }`

---

## 4. CONTEXTUAL KPIs

Update `CustomerDetailKPIs.tsx` to add entries for the 3 new tabs in the `KPI_CONFIG` record.

### Mașini tab KPIs
| KPI | Source | Icon |
|-----|--------|------|
| Mașini de interes | Count of cars with active relation (not delivered) | Car |
| Rezervări active | Count of active reservations | Lock |
| Mașini achiziționate | Count of delivered deals | ShoppingCart |
| Valoare totală | Sum of list_price for purchased cars | CreditCard |

### Test Drive tab KPIs
| KPI | Source | Icon |
|-----|--------|------|
| Programate | Count of scheduled test drives | Calendar |
| Finalizate | Count of completed test drives | CheckCircle2 |
| Rata interes | % of completed where interested=true | TrendingUp |
| Anulate / Neprezentări | Count of cancelled + no_show | XCircle |

### Rezervări tab KPIs
| KPI | Source | Icon |
|-----|--------|------|
| Active | Count of active reservations | Lock |
| Expiră azi | Count of active temp reservations expiring within 24h | Clock |
| Cu avans | Count of deposit-type active reservations | CreditCard |
| Total avans | Sum of deposit_amount on active reservations | Banknote |

---

## 5. SIDEBAR INTEGRATION

The sidebar already has an "Inventar" section with these tabs. Update tab labels and icons:

| Tab ID | Current Label | New Label | Icon |
|--------|---------------|-----------|------|
| `masini` | Mașini | Mașini | Car |
| `testdrives` | Test Drive | Test Drive | CalendarClock |
| `reserved` | Rezervări | Rezervări | Lock |

No sidebar changes needed — labels and icons are already correct.

---

## 6. DESIGN TOKENS (Mandatory)

All components MUST use these exact patterns:

### Gradient card container
```tsx
<div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
```

### Header
```tsx
<div className="flex items-center justify-between mb-4">
  <h3 className="text-sm font-semibold flex items-center gap-2">
    <Icon className="h-4 w-4 text-primary" />
    Title
    {count > 0 && (
      <span className="min-w-[18px] h-[18px] flex items-center justify-center rounded-full bg-primary text-primary-foreground text-[11px] font-medium px-1.5">
        {count}
      </span>
    )}
  </h3>
  <Button variant="outline" size="xs">
    <Plus className="h-3.5 w-3.5 mr-1" /> Action
  </Button>
</div>
```

### Card entry
```tsx
<div className="border border-border/60 hover:border-border hover:shadow-sm transition-all rounded-md p-3 cursor-pointer group">
```

### Hover actions
```tsx
<div className="flex gap-0.5 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
  <Button variant="ghost" size="icon" className="h-7 w-7">
    <Icon className="h-3.5 w-3.5" />
  </Button>
</div>
```

### Empty state
```tsx
<div className="flex flex-col items-center justify-center py-12 text-center">
  <Icon className="h-12 w-12 text-muted-foreground/40 mb-3" />
  <p className="text-sm text-muted-foreground">Message</p>
</div>
```

### Section headers (within card)
```tsx
<div className="flex items-center gap-2 mb-2 mt-4 first:mt-0">
  <h4 className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Title</h4>
  <div className="flex-1 border-t border-border/40" />
</div>
```

### Spacing
- Between cards in list: `space-y-2`
- Between sections: `mt-4` on section header
- Card padding: `p-3`
- Container padding: `p-5`
- Line spacing within card: `mb-1.5`

### Responsive
- All content single column (no lg:grid-cols-2 split)
- VIN hidden on mobile: `hidden sm:block`
- Price visible always
- Actions always visible on mobile, hover-only on desktop

---

## 7. DIALOG PATTERN

All dialogs (add/edit) MUST match TaskFormDialog:

```tsx
<Dialog open={open} onOpenChange={onOpenChange}>
  <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
    <DialogHeader>
      <DialogTitle className="text-base">Title</DialogTitle>
      <DialogDescription className="sr-only">Description</DialogDescription>
    </DialogHeader>
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-3">
        {/* fields */}
        <DialogFooter className="pt-3 border-t">
          <Button type="button" variant="outline" size="sm" className="h-8">Anulează</Button>
          <Button type="submit" size="sm" className="h-8">Salvează</Button>
        </DialogFooter>
      </form>
    </Form>
  </DialogContent>
</Dialog>
```

---

## 8. WHAT STAYS THE SAME

- **TestDriveAddDialog** — reuse as-is (already max-w-lg)
- **TestDriveEditDialog** — reuse as-is
- **TestDriveViewDialog** — reuse as-is
- **ReserveCarDialog** — reuse as-is (it's already well-structured)
- **useAllTestDrives** / **useCarReservations** / **useCars** hooks — no changes needed
- **useUpdateTestDriveStatus** / **useDeleteTestDrive** — reuse as-is

---

## 9. WHAT CHANGES

### CustomerDetailsPage.tsx
- **Remove:** ~400 lines of inline masini tab code (lines 1363-1425)
- **Remove:** ~290 lines of inline testdrives tab code (lines 1437-1724)
- **Remove:** ~200 lines of inline reserved tab code (lines 1752-1980+)
- **Remove:** related state variables (isAddTestDriveOpen, viewTestDrive, isEditTestDriveOpen, etc.)
- **Remove:** related imports (TestDriveAddDialog, TestDriveEditDialog, TestDriveViewDialog from top-level)
- **Add:** `<CarsTab>`, `<TestDriveTab>`, `<ReservationsTab>` components with simple props

### New files
1. `src/components/customers/CarsTab.tsx` — ~150 lines
2. `src/components/customers/TestDriveTab.tsx` — ~250 lines
3. `src/components/customers/ReservationsTab.tsx` — ~200 lines
4. `src/components/customers/ReservationEditDialog.tsx` — ~100 lines

### CustomerDetailKPIs.tsx
- Add `masini`, `testdrives`, `reserved` entries to KPI_CONFIG

### No new migrations needed
All DB tables, RPCs, and policies already exist.

---

## 10. SCOPE — What We're NOT Doing

- No new DB tables or migrations
- No new RPCs
- No test drive agreement PDF generation (Phase 3)
- No SMS/email notifications (Phase 3)
- No offline support (Phase 3)
- No keyboard shortcuts (Phase 3)
- No data prefetching on tab hover (nice-to-have, not MVP)
- No virtual scrolling (not needed — customer rarely has >20 items per tab)
- No bottom sheet on mobile (vaul not needed — dialogs with max-h-[90vh] are sufficient)
- Not changing ReserveCarDialog (it works, just needs to be called from ReservationsTab)
- Not changing TestDrive add/edit/view dialogs (they work, just called from TestDriveTab)

---

## 11. FILE STRUCTURE

```
src/components/customers/
├── CarsTab.tsx                    (NEW — ~150 lines)
├── TestDriveTab.tsx               (NEW — ~250 lines)
├── ReservationsTab.tsx            (NEW — ~200 lines)
├── ReservationEditDialog.tsx      (NEW — ~100 lines)
├── CustomerDetailKPIs.tsx         (MODIFY — add 3 KPI configs)
├── SalesTab.tsx                   (existing, reference pattern)
├── TasksTab.tsx                   (existing, reference pattern)
├── CustomerCommunicationTab.tsx   (existing, reference pattern)
├── NotesTab.tsx                   (existing, reference pattern)
├── DocumentsTab.tsx               (existing, reference pattern)
├── InvoicesTab.tsx                (existing, reference pattern)
└── ReserveCarDialog.tsx           (existing, unchanged)
```
