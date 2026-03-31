# CarDetailPage Redesign — L-Frame Layout Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Redesign CarDetailPage from a 4,059-line monolith with right sidebar into an L-frame layout matching CustomerDetailsPage — sticky header, sticky left sidebar nav, mobile drawer, extracted tab components.

**Architecture:** Extract 12 inline tab sections into separate components, restructure layout from `flex gap-6` with right sidebar to L-frame (sticky header + left sidebar nav + scrollable content). Move quick actions into header dropdown. Keep CarDetailPageRoute.tsx as the data/mutation orchestrator.

**Tech Stack:** React 18, TailwindCSS, shadcn/ui Tabs + Sheet, react-router-dom hash-based tab navigation

---

## File Structure

### Files to create:
| File | Purpose | ~Lines |
|------|---------|--------|
| `src/components/cars/detail/CarDetailHeader.tsx` | Sticky header: back button, car status badge, title, action buttons, status select | ~120 |
| `src/components/cars/detail/CarDetailSidebar.tsx` | Sidebar sections config + desktop nav + mobile Sheet drawer | ~200 |
| `src/components/cars/detail/CarGalleryTab.tsx` | Image carousel, thumbnails | ~120 |
| `src/components/cars/detail/CarSpecsTab.tsx` | Technical specs, identification, appearance — FieldGrid-based | ~200 |
| `src/components/cars/detail/CarFinancialsTab.tsx` | KPI row, cost breakdown, acquisition details | ~350 |
| `src/components/cars/detail/CarPricesTab.tsx` | Price history table | ~80 |
| `src/components/cars/detail/CarDocumentsTab.tsx` | Documents list (thin wrapper or inline) | ~60 |
| `src/components/cars/detail/CarReservationsTab.tsx` | Active/past reservations, waitlist, customer picker | ~400 |
| `src/components/cars/detail/CarTestDrivesTab.tsx` | Test drives list for this car | ~120 |
| `src/components/cars/detail/CarTasksTab.tsx` | Car-linked tasks with CRUD | ~200 |
| `src/components/cars/detail/CarServiceTab.tsx` | Active/completed service orders | ~200 |
| `src/components/cars/detail/CarNotesTab.tsx` | Notes CRUD with inline editing | ~150 |
| `src/components/cars/detail/CarActivityTab.tsx` | Activity timeline (used in mobile tab + sidebar could reference) | ~80 |
| `src/components/cars/detail/DetailRow.tsx` | Shared DetailRow component (label + value + icon) | ~25 |
| `src/components/cars/detail/ActivityTimeline.tsx` | Shared activity timeline component | ~40 |

### Files to modify:
| File | Changes |
|------|---------|
| `src/components/cars/CarDetailPage.tsx` | **REWRITE** — from 4,059 lines to ~250 lines (orchestrator with L-frame layout) |
| `src/components/cars/CarDetailPage.tsx` → keep same path | Props interface stays the same, CarDetailPageRoute unchanged |

### Files NOT modified:
- `src/pages/cars/CarDetailPageRoute.tsx` — already handles data fetching + mutations correctly
- `src/pages/cars/CarsIndex.tsx` — uses same CarDetailPage component

---

## Layout Target (must match CustomerDetailsPage exactly)

```
Root: <div className="flex-1 flex flex-col">
├── Sticky Header: <div className="sticky top-0 z-10 bg-background px-3 md:px-6 pt-3 md:pt-6 pb-3 md:pb-5 border-b border-border/40 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
│   ├── Left: Back button (h-8 w-8) + CarStatusBadge + h1 (make model)
│   └── Right: Status Select + Acțiuni dropdown + Edit + Share + More (delete)
│
├── Body: <div className="flex flex-1 min-h-0 overflow-x-clip">
│   ├── Desktop Sidebar: <div className="hidden lg:flex flex-col w-44 shrink-0 border-r bg-background">
│   │   └── <nav className="sticky top-[77px] flex flex-col pb-3 pt-5 px-3 max-h-[calc(100vh-77px-56px)] overflow-y-auto">
│   │       └── Collapsible sections with tab buttons + count badges
│   │
│   └── Content: <div className="flex-1 min-w-0 flex flex-col">
│       ├── Mobile drawer trigger: <div className="lg:hidden shrink-0 border-b bg-background px-3 py-2">
│       ├── KPI Cards (optional, contextual)
│       └── <Tabs value={activeTab}> (no TabsList — sidebar controls)
│           └── TabsContent per tab
```

---

## Sidebar Sections (car-specific)

```typescript
const SIDEBAR_SECTIONS = [
  {
    key: 'general',
    label: 'General',
    items: [
      { id: 'gallery', label: 'Galerie', Icon: Image, count: images.length },
      { id: 'specs', label: 'Specificații', Icon: Settings },
      { id: 'equipment', label: 'Dotări', Icon: ListChecks },
      { id: 'notes', label: 'Observații', Icon: MessageSquare, count: carNotes.length },
      { id: 'activity', label: 'Activitate', Icon: History },
    ],
  },
  {
    key: 'financiar',
    label: 'Financiar',
    items: [
      { id: 'financials', label: 'Financiar', Icon: DollarSign },
      { id: 'prices', label: 'Istoric Prețuri', Icon: TrendingUp, count: priceHistory.length },
      { id: 'documents', label: 'Documente', Icon: FileText },
    ],
  },
  {
    key: 'management',
    label: 'Management',
    items: [
      { id: 'reservations', label: 'Rezervări', Icon: CalendarClock, count: activeCarReservations.length },
      { id: 'testdrives', label: 'Test Drive', Icon: CarFront, count: carTestDrives.length },
      { id: 'tasks', label: 'Sarcini', Icon: ClipboardList, count: carTasks.filter(t => t.status === 'pending').length },
      { id: 'service', label: 'Service', Icon: Wrench, count: activeServices.length },
    ],
  },
];
```

---

## Tasks

### Task 1: Create directory + shared components (DetailRow, ActivityTimeline)

**Files:**
- Create: `src/components/cars/detail/DetailRow.tsx`
- Create: `src/components/cars/detail/ActivityTimeline.tsx`

- [ ] **Step 1: Create detail directory**

```bash
mkdir -p src/components/cars/detail
```

- [ ] **Step 2: Create DetailRow.tsx**

Extract from CarDetailPage.tsx lines 162-181. Exact same component, just in its own file:

```tsx
import type React from 'react';

export const DetailRow = ({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: React.ReactNode;
  icon?: React.ComponentType<{ className?: string }>;
}) => {
  if (value == null || value === '' || value === '-' || value === '—') return null;
  return (
    <div className="flex items-start justify-between py-1.5">
      <div className="flex items-center gap-2 text-muted-foreground">
        {Icon && <Icon className="h-4 w-4" />}
        <span className="text-sm">{label}</span>
      </div>
      <span className="text-sm font-medium text-right max-w-[60%]">{value}</span>
    </div>
  );
};
```

- [ ] **Step 3: Create ActivityTimeline.tsx**

Extract from CarDetailPage.tsx lines 183-226. Include the color function:

```tsx
import type { ActivityLogEntry } from '@/hooks/useCustomerActivityLog';
import { safeFormatDate } from '@/lib/utils';

function getActivityDotColor(actionType: string): string {
  if (actionType.startsWith('contract')) return 'bg-primary';
  if (actionType.startsWith('task')) return 'bg-amber-500';
  if (actionType.startsWith('car_reserved') || actionType.startsWith('car_reservation'))
    return 'bg-purple-500';
  if (actionType.startsWith('car')) return 'bg-blue-500';
  if (actionType.startsWith('service')) return 'bg-green-500';
  if (actionType.startsWith('deal')) return 'bg-emerald-500';
  if (actionType.startsWith('test_drive')) return 'bg-cyan-500';
  return 'bg-muted-foreground';
}

export function ActivityTimeline({ entries }: { entries: ActivityLogEntry[] }) {
  if (entries.length === 0) {
    return (
      <p className="text-sm text-muted-foreground text-center py-8">
        Nicio activitate înregistrată.
      </p>
    );
  }

  return (
    <div className="relative pl-6 space-y-4">
      <div className="absolute left-2 top-2 bottom-2 w-px bg-border" />
      {entries.map((entry) => {
        const dotColor = getActivityDotColor(entry.action_type);
        return (
          <div key={entry.id} className="relative flex items-start gap-3">
            <div
              className={`absolute -left-6 top-1.5 h-2.5 w-2.5 rounded-full border-2 border-background ${dotColor}`}
            />
            <div className="flex-1 min-w-0">
              <p className="text-sm">{entry.description?.replace(/\s*\(cancelled\)\s*/gi, '')}</p>
              <p className="text-xs text-muted-foreground">
                {entry.user_name && <span>{entry.user_name} &middot; </span>}
                {safeFormatDate(entry.created_at, 'dd MMM yyyy, HH:mm')}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
```

- [ ] **Step 4: Verify TypeScript compiles**

```bash
npx tsc --noEmit
```

- [ ] **Step 5: Commit**

```bash
git add src/components/cars/detail/
git commit -m "refactor: extract DetailRow and ActivityTimeline into shared car detail components"
```

---

### Task 2: Extract CarDetailHeader.tsx

**Files:**
- Create: `src/components/cars/detail/CarDetailHeader.tsx`

This matches CustomerDetailsPage header exactly: sticky top-0 z-10, back button, badges, title, action buttons.

- [ ] **Step 1: Create CarDetailHeader.tsx**

Must match Customer header structure:
- `sticky top-0 z-10 bg-background px-3 md:px-6 pt-3 md:pt-6 pb-3 md:pb-5 border-b border-border/40`
- Left: Back button (h-8 w-8 ghost) + CarStatusBadge + condition Badge + h1 (make model)
- Right: Status Select (colored trigger like Customer) + Acțiuni dropdown (Zap icon) + Edit button + More dropdown (delete)
- Quick info under title: year • trim • stock # • VIN copyable

Props:
```typescript
interface CarDetailHeaderProps {
  car: Car;
  onBack: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onStatusChange: (carId: string, status: string) => void;
  onReserve?: () => void;
  onCreateDocument?: () => void;
  onAddTestDrive?: () => void;
  onShare: () => void;
  isUpdating?: boolean;
}
```

Key elements from current header Card to move here:
- CarStatusBadge + condition badge
- Status Select dropdown
- Share, Edit, Delete buttons
- Title (make + model), subtitle (year • trim • stock #)
- VIN copy button
- ITP/RCA alerts
- Reservation/Sale/Pipeline banners (keep inline, they're contextual alerts)

Move KPI row and notes banners OUT of header — they go into the info/gallery tab content area.

- [ ] **Step 2: Verify TypeScript compiles**

```bash
npx tsc --noEmit
```

- [ ] **Step 3: Commit**

```bash
git add src/components/cars/detail/CarDetailHeader.tsx
git commit -m "refactor: extract CarDetailHeader with sticky L-frame layout"
```

---

### Task 3: Extract CarDetailSidebar.tsx (desktop nav + mobile drawer)

**Files:**
- Create: `src/components/cars/detail/CarDetailSidebar.tsx`

This must be pixel-identical to CustomerDetailsPage sidebar:
- Desktop: `hidden lg:flex flex-col w-44 shrink-0 border-r bg-background`
- Nav: `sticky top-[77px] flex flex-col pb-3 pt-5 px-3 max-h-[calc(100vh-77px-56px)] overflow-y-auto`
- Collapsible sections with `max-h-0/max-h-40` animation
- Tab buttons: `bg-primary/[0.07] text-primary font-medium` when active
- Count badges: `text-[10px] font-medium min-w-[18px] h-[18px] rounded-full bg-primary text-primary-foreground`
- Mobile: Sheet (side="left", w-64, p-0)
- Mobile trigger: `h-9 px-3 rounded-md border border-border/60 bg-muted/30`

Props:
```typescript
interface CarDetailSidebarProps {
  sections: SidebarSection[];
  activeTab: string;
  onTabChange: (tab: string) => void;
  mobileNavOpen: boolean;
  onMobileNavChange: (open: boolean) => void;
}
```

- [ ] **Step 1: Create CarDetailSidebar.tsx**

Include both desktop sidebar div AND mobile Sheet with trigger bar. Collapsible sections with localStorage persistence (`car-nav-collapsed` key).

- [ ] **Step 2: Verify TypeScript compiles**

```bash
npx tsc --noEmit
```

- [ ] **Step 3: Commit**

```bash
git add src/components/cars/detail/CarDetailSidebar.tsx
git commit -m "refactor: extract CarDetailSidebar with desktop nav + mobile drawer"
```

---

### Task 4: Extract tab components — Gallery, Specs, Equipment

**Files:**
- Create: `src/components/cars/detail/CarGalleryTab.tsx`
- Create: `src/components/cars/detail/CarSpecsTab.tsx`

Note: CarEquipmentTab already exists at `src/components/cars/CarEquipmentTab.tsx` — keep it, just import from there.

- [ ] **Step 1: Create CarGalleryTab.tsx**

Extract gallery tab content (Carousel, image grid, empty state). Props: `car: Car, images: CarImage[], onUpdateCar: ...`

Includes: Carousel with navigation, thumbnail dots, image count, empty state with ImageIcon.

- [ ] **Step 2: Create CarSpecsTab.tsx**

Extract specs tab (lines ~1115-1295). Three sections using Card + DetailRow:
1. Technical Specs (body_type, engine, horsepower, transmission, drivetrain, fuel, etc.)
2. Identification & Documents (VIN, stock number, condition, registration, ITP, RCA, keys, service book)
3. Appearance & Origin (colors, country, supplier, location, boolean badges)

Props: `car: Car`

- [ ] **Step 3: Verify TypeScript compiles**

```bash
npx tsc --noEmit
```

- [ ] **Step 4: Commit**

```bash
git add src/components/cars/detail/CarGalleryTab.tsx src/components/cars/detail/CarSpecsTab.tsx
git commit -m "refactor: extract CarGalleryTab and CarSpecsTab components"
```

---

### Task 5: Extract tab components — Financials, Prices, Documents

**Files:**
- Create: `src/components/cars/detail/CarFinancialsTab.tsx`
- Create: `src/components/cars/detail/CarPricesTab.tsx`
- Create: `src/components/cars/detail/CarDocumentsTab.tsx`

- [ ] **Step 1: Create CarFinancialsTab.tsx**

Extract financials tab (~lines 1629-2200). Includes:
- KPI row (grid-cols-2 sm:grid-cols-3 lg:grid-cols-6): Cost Total, Price, Potential Profit, Margin %, Days in Inventory, Profit/Day
- Cost Breakdown card (all cost categories)
- Acquisition card (invoice number, date, MSRP)

Props: `car: Car` (uses useCurrencyFormat internally)

- [ ] **Step 2: Create CarPricesTab.tsx**

Extract price history tab. Props: `priceHistory: PriceHistoryEntry[]`

- [ ] **Step 3: Create CarDocumentsTab.tsx**

Extract documents tab. Props: `carId: string`

- [ ] **Step 4: Verify TypeScript compiles**

```bash
npx tsc --noEmit
```

- [ ] **Step 5: Commit**

```bash
git add src/components/cars/detail/CarFinancialsTab.tsx src/components/cars/detail/CarPricesTab.tsx src/components/cars/detail/CarDocumentsTab.tsx
git commit -m "refactor: extract CarFinancialsTab, CarPricesTab, CarDocumentsTab"
```

---

### Task 6: Extract tab components — Reservations, TestDrives

**Files:**
- Create: `src/components/cars/detail/CarReservationsTab.tsx`
- Create: `src/components/cars/detail/CarTestDrivesTab.tsx`

- [ ] **Step 1: Create CarReservationsTab.tsx**

This is the most complex extraction (~400 lines). Includes:
- Active reservations list with edit/cancel
- Past reservations (collapsible)
- Edit reservation dialog (inline Dialog with customer picker using Command/Popover)
- Cancel confirmation dialog
- Waitlist section with add/remove/promote

All reservation state (editReserveType, editCustomerId, editCustomerSearchOpen, etc.) moves into this component.

Props: `car: Car, onCancelReservations, onUpdateReservation, onReserve`

- [ ] **Step 2: Create CarTestDrivesTab.tsx**

Extract test drives tab. Props: `carId: string, testDrives: TestDrive[]`

- [ ] **Step 3: Verify TypeScript compiles**

```bash
npx tsc --noEmit
```

- [ ] **Step 4: Commit**

```bash
git add src/components/cars/detail/CarReservationsTab.tsx src/components/cars/detail/CarTestDrivesTab.tsx
git commit -m "refactor: extract CarReservationsTab and CarTestDrivesTab"
```

---

### Task 7: Extract tab components — Tasks, Service, Notes, Activity

**Files:**
- Create: `src/components/cars/detail/CarTasksTab.tsx`
- Create: `src/components/cars/detail/CarServiceTab.tsx`
- Create: `src/components/cars/detail/CarNotesTab.tsx`
- Create: `src/components/cars/detail/CarActivityTab.tsx`

- [ ] **Step 1: Create CarTasksTab.tsx**

Extract tasks tab with task list, status management, add/edit/delete. Includes TaskFormDialog.
Props: `carId: string`

Task state (isTaskFormOpen, editingTask, selectedTaskIds) moves into this component.

- [ ] **Step 2: Create CarServiceTab.tsx**

Extract service tab with active/completed service order lists. Includes ServiceFormDialog.
Props: `carId: string`

Service state (isServiceFormOpen, editingService) moves into this component.

- [ ] **Step 3: Create CarNotesTab.tsx**

Extract notes tab with inline editing, add/delete.
Props: `carId: string`

Note state (newNote, editingNoteId, editingNoteContent) moves into this component.

- [ ] **Step 4: Create CarActivityTab.tsx**

Thin wrapper around ActivityTimeline. Props: `carId: string`

- [ ] **Step 5: Verify TypeScript compiles**

```bash
npx tsc --noEmit
```

- [ ] **Step 6: Commit**

```bash
git add src/components/cars/detail/CarTasksTab.tsx src/components/cars/detail/CarServiceTab.tsx src/components/cars/detail/CarNotesTab.tsx src/components/cars/detail/CarActivityTab.tsx
git commit -m "refactor: extract CarTasksTab, CarServiceTab, CarNotesTab, CarActivityTab"
```

---

### Task 8: Rewrite CarDetailPage.tsx — L-frame layout orchestrator

**Files:**
- Modify: `src/components/cars/CarDetailPage.tsx` (4,059 → ~250 lines)

This is the critical task. The rewritten component:
1. Keeps the same props interface (CarDetailPageProps) — no changes to CarDetailPageRoute
2. Removes main's padding via useEffect (same as CustomerDetailsPage)
3. Uses hash-based tab navigation (same as current)
4. Renders L-frame layout: CarDetailHeader + CarDetailSidebar + Tabs with extracted tab components
5. Moves all tab-specific state into the extracted tab components
6. Only keeps shared state: activeTab, mobileNavOpen, showDeleteDialog, showShareDialog

- [ ] **Step 1: Rewrite CarDetailPage.tsx**

Structure:
```tsx
export function CarDetailPage({ car, onBack, onEdit, onDelete, ... }: CarDetailPageProps) {
  // Tab navigation (hash-based, same as Customer)
  // Remove main padding (same useEffect as Customer)
  // Sidebar sections config with counts

  return (
    <div className="flex-1 flex flex-col">
      <CarDetailHeader ... />

      <div className="flex flex-1 min-h-0 overflow-x-clip">
        {/* Desktop sidebar */}
        <CarDetailSidebar ... />

        {/* Main content */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Mobile drawer trigger — rendered by CarDetailSidebar */}

          <div className="flex-1 min-h-0 overflow-y-auto flex flex-col" style={{ scrollbarGutter: 'stable' }}>
            <Tabs value={activeTab} onValueChange={changeTab} className="flex-1 min-h-0 flex flex-col">
              <TabsContent value="gallery" className="flex-1 min-h-0 data-[state=inactive]:hidden px-4 pb-4 mt-0">
                <CarGalleryTab ... />
              </TabsContent>
              <TabsContent value="specs" ...>
                <CarSpecsTab car={car} />
              </TabsContent>
              {/* ... all other tabs ... */}
            </Tabs>
          </div>
        </div>
      </div>

      <ShareCarDialog ... />
      <AlertDialog ... /> {/* delete confirmation */}
    </div>
  );
}
```

- [ ] **Step 2: Verify TypeScript compiles**

```bash
npx tsc --noEmit
```

- [ ] **Step 3: Verify in browser — all 12 tabs render correctly**

Open `http://localhost:8080/cars/:id` and check:
- Sticky header works (scroll down, header stays)
- Sidebar nav visible on desktop (≥1024px)
- Mobile drawer works on smaller screens
- Each tab renders its content
- Tab switching via sidebar works
- Count badges show correct numbers
- All action buttons functional (edit, delete, share, status change)

- [ ] **Step 4: Commit**

```bash
git add src/components/cars/CarDetailPage.tsx
git commit -m "refactor: rewrite CarDetailPage as L-frame layout orchestrator (4059→250 lines)"
```

---

### Task 9: Final cleanup and verification

- [ ] **Step 1: Remove dead code**

Check for any unused imports, dead state variables, or orphaned utility functions in the old location.

- [ ] **Step 2: Run full TypeScript check**

```bash
npx tsc --noEmit
```

- [ ] **Step 3: Run Biome format**

```bash
npx @biomejs/biome format --write src/components/cars/detail/ src/components/cars/CarDetailPage.tsx
```

- [ ] **Step 4: Verify CarsIndex still works**

The CarsIndex inline detail view must also work — it passes the same props to CarDetailPage.

- [ ] **Step 5: Browser verification — full test**

Test all tabs, mobile/desktop, all action buttons, all dialogs.

- [ ] **Step 6: Final commit**

```bash
git add -A
git commit -m "refactor: CarDetailPage L-frame redesign — complete with extracted tabs"
```

---

## Key Constraints

1. **Props interface unchanged** — CarDetailPageRoute.tsx and CarsIndex.tsx must NOT be modified
2. **All 12 tabs preserved** — gallery, specs, equipment, financials, prices, documents, reservations, testdrives, tasks, service, notes, activity
3. **CSS classes must match CustomerDetailsPage** — sticky header (top-0 z-10), sidebar (top-[77px] w-44), mobile drawer (w-64), content area spacing
4. **Main padding removal** — same useEffect pattern as CustomerDetailsPage (removes ProtectedLayout padding for edge-to-edge L-frame)
5. **Romanian UI text** — all labels, buttons, tooltips
6. **Quick Actions move to header dropdown** — no more right sidebar; actions go into Acțiuni dropdown (like Customer)
7. **Activity timeline** — on desktop, visible in last tab; no right sidebar for activity anymore (moved into tabs)
