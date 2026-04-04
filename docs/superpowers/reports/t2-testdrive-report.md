# T2: Test Drive Detail Page — Report

## What was done

Rewrote `src/pages/test-drives/TestDriveDetailPage.tsx` from old card-based layout to L-frame architecture, then refactored to use shared `@/components/detail-pages/` components.

## Shared components used

| Component | Purpose |
|-----------|---------|
| `DetailPageLayout` | L-frame: sticky header + sidebar + KPIs + tabs + loading/404 + main padding removal |
| `DetailPageHeader` | Back arrow, title, status dropdown, actions dropdown, primary button |
| `useDetailPageTabs` | Hash-based tab navigation (`#info`, `#notes`, etc.) |
| `kpiConfigs` + `kpiColors` | Config-driven KPI cards with colored icons |
| `SidebarSection`, `StatusOption`, `HeaderAction`, `KPICardConfig` | Shared types |

## Cleanup items applied

| Item | Status |
|------|--------|
| Remove Tasks tab | Done |
| Remove Feedback client (keep only internal Notes) | Done |
| Remove Check-in from actions | Done |
| Remove Comunicare tab | Done |
| Rename "Observații interne" → "Note" | Done (frontend) |

## Layout structure

- **Header:** `← Client — Mașină` + phone icon + colored status dropdown + Acțiuni (Reprogramează, Raportează Incident, Anulează, Creează Ofertă, Șterge) + primary (Finalizează/Editează)
- **Sidebar:** General (Info, Note, Activitate) · Financiar (Documente) · Interacțiuni (Incident)
- **KPIs:** Data programată · Durată · KM start · KM final
- **Tabs:** info, notes, activity, documents, incident

## Features preserved

- Linked sale banner, interested toggle (Da/Nu buttons)
- Pre-drive checklist warning + checklist card
- Client/Car enriched cards with navigation links
- Reschedule dialog (date, route, duration)
- Delete confirmation dialog
- TestDriveActivityLog, TestDriveDocumentsCard, TestDriveIncidentTab
- Incident sidebar alert badge
- VIN copy button, car image, status badges

## File stats

- **Before:** 1634 lines (old layout, inline everything)
- **After:** 1425 lines (shared components, no duplicated boilerplate)
- **Branch:** `feat/detail-testdrive` (worktree `dc-t2`)

## Verification

- `tsc --noEmit`: 0 errors
- Browser (Playwright): 0 console errors, all 5 tabs render correctly

## Deferred (not in scope)

- DB migration: delete/archive `test_drive_notes` rows with `type='feedback'` (Phase 1a)
- DB migration: add `incident` status to `test_drives.status` check constraint (Phase 1a)
- DB migration: `fuel_level_start`, `fuel_level_end` columns (Phase 1a)
- Backend column rename: "observații" → "note" (Phase 1a, expand-migrate-contract)
