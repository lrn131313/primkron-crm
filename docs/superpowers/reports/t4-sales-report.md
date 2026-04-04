# T4 Sales — Detail Page L-Frame Report

**Branch:** `feat/detail-sales`
**Worktree:** `dc-t4`
**Dev server:** port 8086
**Date:** 2026-04-05

## What was done

SaleDetailPage.tsx fully rewritten from old layout (horizontal flex + right sidebar + TabsList) to L-frame layout using shared components from `@/components/detail-pages/`.

**Before:** 2228 lines, inline layout, right sidebar with "Acțiuni Rapide" + timeline, TabsList with TabsTrigger.
**After:** 1296 lines (-49%), shared components, left sidebar with collapsible sections, config-driven KPIs.

## Shared components used

| Component | Replaces |
|-----------|----------|
| `DetailPageLayout` | Padding removal, sidebar, mobile Sheet, KPI slot, Tabs wrapper |
| `DetailPageHeader` | Sticky header (back arrow, identity, status select, actions dropdown, primary action) |
| `useDetailPageTabs` | Hash-based tab navigation + URL sync |
| `DetailPageKPIs` + `kpiConfigs` + `kpiColors` | Inline KPI cards |
| `SidebarSection[]` type | Inline sidebar section interface |

## Tabs (10 total, 4 sidebar sections)

| Section | Tabs |
|---------|------|
| General | Info, Note, Activitate |
| Financiar | Plăți, Documente, Facturi, Finanțare |
| Livrare | Checklist, e-Transport |
| Interacțiuni | Sarcini |

## Preserve checklist — all verified

- [x] `is_financially_secured` toggle (Finanțare tab, Switch + badge)
- [x] `canDeliver` gate (checklist complete + payment/financing check)
- [x] Proces-verbal PDF generation (`useSalePdfGenerator`, in Actions dropdown + Checklist tab)
- [x] Communication logging (`LogCommunicationDialog`, in Actions dropdown)
- [x] Related Service Orders cross-links (Info tab)
- [x] Related Test Drives cross-links (Info tab)
- [x] Related Contracts/Documents cross-links (Documente tab)
- [x] `financing_provider` field (Info tab + Finanțare tab)
- [x] Timeline/milestones (`UnifiedTimeline`, Activitate tab)
- [x] Payment CRUD (Plăți tab — add, view, edit, delete)
- [x] Task CRUD (Sarcini tab — add via TaskFormDialog)
- [x] e-Transport card (e-Transport tab, conditional on delivery_type)
- [x] Checklist with progress bar + Switch toggles
- [x] Sale Extras checkboxes (Info tab)
- [x] Trade-in section (Info tab, conditional)
- [x] Cancellation details (Info tab, conditional)
- [x] Sale notes display (Info tab + Note tab)
- [x] Latest communication display (Info tab)
- [x] Delete action (Actions dropdown + confirmation dialog)
- [x] Delivery confirmation dialog
- [x] Status change with activity logging
- [x] VIN copy to clipboard

## Verification

- `tsc --noEmit`: zero errors
- Browser (port 8086): zero app-related console errors (only pre-existing CORS on fetch-bnr-rate)
- Screenshot confirmed: L-frame identical to CustomerDetailsPage

## Deferred to Phase 3

- Finanțare tab: new DB columns (`monthly_rate`, `financing_status`, `financing_type`) — needs Phase 1a migrations
- Note tab: full notes system with `sale_notes` table — currently shows `sale.notes` field only
- Leads vs sales status separation — spec says "later"
