# T1: Service Detail Page — L-Frame Implementation Report

## What was done

Transformed `ServiceDetailPage.tsx` from card-based layout (header card + TabsList + right sidebar) to L-frame architecture (sticky header + left sidebar nav + scrollable content), matching `CustomerDetailsPage` gold standard.

## Shared components used

- `DetailPageLayout` — L-frame shell: main padding removal, sidebar, mobile drawer, KPI grid, tab content
- `DetailPageHeader` — sticky header: back arrow, identity slot, status dropdown, actions dropdown, primary button, alerts
- `useDetailPageTabs` — hash-based tab navigation (`#info`, `#items`, etc.)
- `kpiColors` + `KPICardConfig` — config-driven KPI cards with colored icons

## Sidebar sections

| Section | Tabs |
|---------|------|
| General | Info, Lucrări & Piese (badge count), Garanție, Note (badge count), Activitate |
| Financiar | Documente, Facturare |
| Media | Fotografii, Comunicare |

## KPI configs (context-aware)

- **Default (info + all):** Recepție (date), Manoperă (RON), Piese (RON), Total (RON, red if overdue)
- **Items tab:** Lucrări count, Piese count, Manoperă (RON), Total (RON)

## Features preserved

- Overdue indicator (red border + banner when `estimated_completion` passed)
- Linked sale banner (emerald, with "Vezi vânzarea" link)
- Equity mining alert (amber, >= 2000 RON, "Crează lead" action)
- EUR/RON currency toggle (existing feature)
- Notes CRUD (add, edit, delete with permission check)
- Service items & parts tables with currency conversion
- Photos tab (`ServicePhotosTab`)
- Communication tab (via `useCommunicationLogs`)
- Activity tab (queries `activity_log` where `entity_type='service_order'`)
- Delete confirmation dialog
- All cross-module links (car, customer, sale, pipeline)

## Cleanup

- Removed: Tasks tab (per spec: "Note e suficient")
- Removed: Right sidebar (Quick Actions, Mechanic, Priority/Status, Financial cards)
- Removed: `TabsList` / `TabsTrigger` (sidebar controls tabs now)
- Removed: Inline sidebar/drawer/header/main-padding code (~200 lines of duplicated layout)
- Removed imports: `useTasks`, `TASK_PRIORITIES`, `TASK_TYPES`, `TaskFormDialog`, `useMediaQuery`, `Sheet*`, `DropdownMenu*`, `Select*` (all handled by shared components)

## Deferred to Phase 3

- Garanție tab (placeholder: "Secțiunea Garanție va fi disponibilă în curând")
- Documente tab (placeholder)
- Facturare tab (placeholder)
- `service_orders.title` field (requires Phase 1a migration)

## Stats

- File: `src/pages/service/ServiceDetailPage.tsx`
- Lines: ~1200 (down from 1429, despite adding 3 new tabs and sidebar)
- tsc: 0 errors
- Console: 0 errors from our code (only pre-existing CORS on BNR rate edge function)
