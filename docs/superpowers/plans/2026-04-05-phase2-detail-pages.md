# Phase 2: Module Detail Pages — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Convert all 6 module detail pages from right-sidebar layout to L-frame architecture using shared components from Phase 1.

**Architecture:** Each module's existing detail page (flex gap-6 with w-96 right sidebar) is rewritten to use `DetailPageLayout` + `DetailPageHeader` + `useDetailPageTabs`. Right-sidebar content (quick actions, activity timeline, status info) moves into left-nav tabs and header actions. All existing functionality is preserved — zero regressions.

**Tech Stack:** React 18, TypeScript, TailwindCSS, shadcn/ui, shared components from `@/components/detail-pages`

---

## Prerequisites

**Phase 1a migrations MUST be deployed before starting Phase 2.** The following statuses depend on Phase 1a:
- `incident` (Test Drive) — added in `20260405002000_test_drives_incident_fuel.sql`
- `in_progress` (Tasks) — re-added in `20260405004500_tasks_in_progress_status.sql`
- `trimis`, `reziliat` (Contracts) — added in `20260405005000_contracts_new_statuses.sql`

Verify: `npx tsc --noEmit` passes on main before creating worktrees.

---

## Terminal Assignment (6 terminals + 1 coordinator)

| Terminal | Branch | Module | Worktree |
|----------|--------|--------|----------|
| **Main** | `main` | Coordinator | current dir |
| **T1** | `feat/detail-service` | Service | `../dc-t1` |
| **T2** | `feat/detail-testdrive` | Test Drive | `../dc-t2` |
| **T3** | `feat/detail-tasks` | Tasks | `../dc-t3` |
| **T4** | `feat/detail-sales` | Sales | `../dc-t4` |
| **T5** | `feat/detail-contracts` | Contracts | `../dc-t5` |
| **T6** | `feat/detail-invoices` | Invoices | `../dc-t6` |

---

## Common Pattern (ALL modules follow this)

### Before (current — right sidebar)
```
<div className="flex gap-6 lg:h-[calc(100vh-100px)]">
  <div className="flex-1 ...">              ← Main content (cards, info)
  <div className="hidden lg:flex w-96 ...">  ← Right sidebar (actions, activity)
</div>
```

### After (target — L-frame with left nav)
```tsx
<>
  <DetailPageLayout
    isLoading={isLoading}
    entityExists={!!entity}
    notFoundRedirect="/module"
    notFoundMessage="Entitatea nu a fost găsită."
    header={<DetailPageHeader ... />}
    sidebarSections={SIDEBAR_SECTIONS}
    sidebarStorageKey="module-nav-collapsed"
    activeTab={activeTab}
    onTabChange={changeTab}
    kpiConfigs={KPI_CONFIGS}
    tabs={[...]}
  />
  {/* Dialogs stay outside */}
</>
```

### Transformation Checklist (apply to EVERY module)
1. Add imports from `@/components/detail-pages`
2. Replace hash/tab logic → `useDetailPageTabs`
3. Remove padding removal `useEffect` if exists → handled by `DetailPageLayout`
4. Remove loading/404 early returns → handled by `DetailPageLayout`
5. Build `SIDEBAR_SECTIONS` from spec (exact sections below)
6. Build KPI configs
7. Build header config (status options, actions, identity)
8. Convert right-sidebar quick actions → `DetailPageHeader.secondaryActions`
9. Convert right-sidebar activity timeline → `#activity` tab
10. Move status change logic → `DetailPageHeader.onStatusChange`
11. Preserve ALL existing dialogs outside `<DetailPageLayout>`
12. Run preserve checklist (per module below)
13. Run cleanup checklist (per module below)
14. `npx tsc --noEmit` → zero errors
15. Browser verify

### CRITICAL Rules
- Do NOT modify any hooks (useServiceOrderById, etc.)
- Do NOT change data fetching logic
- Do NOT rename routes
- Do NOT add new features (that's Phase 3)
- Preserve every dialog, every handler, every mutation
- **Soft-delete for fiscal entities:** Service Orders, Sales, Contracts, Invoices cannot be hard-deleted (Romanian accounting law OUG 140/2021). "Șterge" action must use `deleted_at` column, NOT hard delete. Tasks and Test Drives CAN be hard-deleted.

### Reference
Read `src/pages/customers/CustomerDetailsPage.tsx` to see the exact pattern used.

---

## T1: Service (`/service/:id`)

### File: `src/pages/service/ServiceDetailPage.tsx` (1,429 lines)

### SIDEBAR_SECTIONS
```typescript
const SIDEBAR_SECTIONS: SidebarSection[] = [
  {
    key: 'general',
    label: 'General',
    items: [
      { id: 'info', label: 'Info', Icon: Info },
      { id: 'items', label: 'Lucrări & Piese', Icon: Wrench, count: (serviceItems?.length || 0) + (serviceParts?.length || 0) || undefined },
      { id: 'photos', label: 'Fotografii', Icon: Camera, count: photos?.length || undefined },
      { id: 'notes', label: 'Note', Icon: MessageSquare, count: notes?.length || undefined },
      { id: 'activity', label: 'Activitate', Icon: History },
    ],
  },
  {
    key: 'financiar',
    label: 'Financiar',
    items: [
      { id: 'documents', label: 'Documente', Icon: FileText },
    ],
  },
];
```

### Header
```typescript
backTo="/service"
backLabel="Înapoi la service"

identity={
  <>
    <h1 className="text-xl font-bold truncate">{order.title || order.order_number}</h1>
    {order.title && <span className="text-sm text-muted-foreground">#{order.order_number}</span>}
  </>
}

// Status — EXACT 4 values from DB
statusOptions = [
  { value: 'scheduled', label: 'Programat', triggerClass: 'bg-blue-100 text-blue-700 border-blue-200 hover:bg-blue-200' },
  { value: 'in_service', label: 'În service', triggerClass: 'bg-orange-100 text-orange-700 border-orange-200 hover:bg-orange-200' },
  { value: 'completed', label: 'Finalizat', triggerClass: 'bg-green-100 text-green-700 border-green-200 hover:bg-green-200' },
  { value: 'cancelled', label: 'Anulat', triggerClass: 'bg-red-100 text-red-700 border-red-200 hover:bg-red-200' },
]

primaryAction={{ label: 'Editează', icon: Pencil, onClick: () => navigate(`/service/${id}/edit`) }}

secondaryActions = [
  { label: 'Adaugă Lucrare', icon: Plus, onClick: () => navigate(`/service/${id}/edit#items`) },
  { label: 'Adaugă Piesă', icon: Plus, onClick: () => navigate(`/service/${id}/edit#parts`) },
  { label: 'Adaugă la pipeline', icon: TrendingUp, onClick: () => navigate(`/pipeline/deals/new?car_id=${order.car_id}`) },
  { label: 'Șterge', icon: Trash2, onClick: () => setShowDeleteDialog(true), destructive: true },
  // NOTE: Șterge = soft-delete (deleted_at), NOT hard delete
]
```

### KPI (config-driven, context-aware)
```typescript
const kpiConfigs: Record<string, KPICardConfig[]> = {
  default: [
    { label: 'Data recepție', value: formatDate(order.reception_date), icon: Calendar, iconBg: kpiColors.blue.bg, iconColor: kpiColors.blue.text },
    { label: 'Manoperă', value: fmt(order.labor_total), icon: Wrench, iconBg: kpiColors.amber.bg, iconColor: kpiColors.amber.text },
    { label: 'Piese', value: fmt(order.parts_total), icon: Package, iconBg: kpiColors.emerald.bg, iconColor: kpiColors.emerald.text },
    { label: 'Total', value: fmt(order.total_amount), icon: DollarSign, iconBg: kpiColors.green.bg, iconColor: kpiColors.green.text },
  ],
  items: [
    { label: 'Nr. lucrări', value: String(serviceItems?.length || 0), icon: Wrench, iconBg: kpiColors.blue.bg, iconColor: kpiColors.blue.text },
    { label: 'Subtotal manoperă', value: fmt(order.labor_total), icon: DollarSign, iconBg: kpiColors.amber.bg, iconColor: kpiColors.amber.text },
    { label: 'Ore estimate', value: '—', icon: Clock, iconBg: kpiColors.purple.bg, iconColor: kpiColors.purple.text },
    { label: 'Total general', value: fmt(order.total_amount), icon: DollarSign, iconBg: kpiColors.green.bg, iconColor: kpiColors.green.text },
  ],
};
```

### Tabs
```typescript
const VALID_TABS = ['info', 'items', 'photos', 'documents', 'notes', 'activity'];
```

- `#info` — Main info card: car (link), mechanic, km recepție, dates. Warranty summary. Customer link if exists. Overdue indicator.
- `#items` — Existing items/parts table
- `#photos` — Existing photos section
- `#documents` — Documents related to this order
- `#notes` — Existing notes component
- `#activity` — Activity timeline (moved from right sidebar)

### Preserve Checklist
- [ ] `isOverdue` visual indicator — red card border + "Termen depășit" banner when `estimated_completion` passed
- [ ] Priority badge display
- [ ] Customer link (→ `/customers/:id`) when customer exists
- [ ] Estimated completion date in KPI or Info
- [ ] "Adaugă la pipeline" action — navigates to `/pipeline/deals/new?car_id=...`
- [ ] Linked Sale cross-link ("Oportunitate de vânzare" badge)
- [ ] Equity mining alert for high-cost services (≥2000 RON)

### Cleanup
- [ ] Remove Tasks tab from Service detail (Note e suficient)

### Deferred to Phase 3
- Garanție tab (NEW — warranty claims) — add to General sidebar group
- Facturare tab (NEW — invoicing from service) — add to Financiar sidebar group
- Comunicare tab (NEW) — add new Media sidebar group with Comunicare + move Fotografii there

### Steps
- [ ] Read entire `ServiceDetailPage.tsx`
- [ ] Read `CustomerDetailsPage.tsx` as reference pattern
- [ ] Rewrite to L-frame using shared components
- [ ] Verify preserve checklist
- [ ] Apply cleanup items
- [ ] `npx tsc --noEmit` → zero errors
- [ ] Browser verify at `http://localhost:8080/service/:id`

---

## T2: Test Drive (`/test-drives/:id`)

### File: `src/pages/test-drives/TestDriveDetailPage.tsx` (1,634 lines)

### SIDEBAR_SECTIONS
```typescript
const SIDEBAR_SECTIONS: SidebarSection[] = [
  {
    key: 'general',
    label: 'General',
    items: [
      { id: 'info', label: 'Info', Icon: Info },
      { id: 'notes', label: 'Note', Icon: MessageSquare, count: notes?.length || undefined },
      { id: 'activity', label: 'Activitate', Icon: History },
    ],
  },
  {
    key: 'financiar',
    label: 'Financiar',
    items: [
      { id: 'documents', label: 'Documente', Icon: FileText, alertCount: missingRequiredDocs ? 1 : undefined },
    ],
  },
  {
    key: 'interactiuni',
    label: 'Interacțiuni',
    items: [
      { id: 'incident', label: 'Incident', Icon: AlertTriangle, alertCount: hasIncident ? 1 : undefined },
    ],
  },
];
```

### Header
```typescript
backTo="/test-drives"
backLabel="Înapoi la test drive"

identity={
  <h1 className="text-xl font-bold truncate">
    {customerName} — {carName}
  </h1>
}

// Status — 5 values (incident added by Phase 1a migration)
statusOptions = [
  { value: 'scheduled', label: 'Programat', triggerClass: 'bg-blue-100 text-blue-700 ...' },
  { value: 'completed', label: 'Finalizat', triggerClass: 'bg-green-100 text-green-700 ...' },
  { value: 'cancelled', label: 'Anulat', triggerClass: 'bg-red-100 text-red-700 ...' },
  { value: 'no_show', label: 'Neprezentare', triggerClass: 'bg-gray-100 text-gray-700 ...' },
  { value: 'incident', label: 'Incident', triggerClass: 'bg-orange-100 text-orange-700 ...' },
]

primaryAction={{
  label: 'Finalizează',
  icon: CheckCircle,
  onClick: handleComplete,
  visibleStatuses: ['scheduled'],  // only show when scheduled
}}

secondaryActions = [
  { label: 'Reprogramează', icon: CalendarClock, onClick: () => setRescheduleOpen(true) },
  { label: 'Raportează Incident', icon: AlertTriangle, onClick: () => handleReportIncident() },
  { label: 'Anulează', icon: XCircle, onClick: () => handleCancel() },
  { label: 'Șterge', icon: Trash2, onClick: () => setShowDeleteDialog(true), destructive: true },
  // NOTE: Hard delete OK for Test Drives
]
```

### KPI
```typescript
const kpiConfigs: Record<string, KPICardConfig[]> = {
  default: [
    { label: 'Data programată', value: formatDate(td.test_drive_date), icon: Calendar, iconBg: kpiColors.blue.bg, iconColor: kpiColors.blue.text },
    { label: 'Durata', value: `${td.test_drive_duration || '—'} min`, icon: Clock, iconBg: kpiColors.amber.bg, iconColor: kpiColors.amber.text },
    { label: 'KM start', value: td.test_drive_km_start?.toLocaleString('ro-RO') || '—', icon: Gauge, iconBg: kpiColors.emerald.bg, iconColor: kpiColors.emerald.text },
    { label: 'KM final', value: td.test_drive_km_end?.toLocaleString('ro-RO') || '—', icon: Gauge, iconBg: kpiColors.green.bg, iconColor: kpiColors.green.text },
  ],
};
```

### Tabs
```typescript
const VALID_TABS = ['info', 'documents', 'incident', 'notes', 'activity'];
```

- `#info` — Car link, customer link + phone, agent, pre-drive checklist (visual warnings), "Clientul este interesat" toggle, route, inspection data (KM, fuel levels), linked sale cross-link
- `#documents` — Documents section (with warning if required docs missing)
- `#incident` — Incident description, date, damage photos, linked service order
- `#notes` — Notes component
- `#activity` — Activity timeline (moved from right sidebar)

### Preserve Checklist
- [ ] `test_drive_route` field display
- [ ] "Clientul este interesat" toggle — `useUpdateTestDriveInterested` mutation (not just badge)
- [ ] Reschedule dialog fields: new date, route, duration
- [ ] KM parcurși computed value (`km_end - km_start`)
- [ ] Linked Sale cross-link badge ("Există o vânzare legată")
- [ ] Service order link from Incident — navigate to `/service/:id`
- [ ] Pre-drive checklist visual indicators (permis, RCA, GDPR, KM start, combustibil)

### Cleanup (MANDATORY — do during Phase 2)
- [ ] Remove Check-in from actions and frontend (backend RPC stays — just don't call it)
- [ ] Remove Comunicare tab entirely (frontend only — no backend component exists for TD)
- [ ] Rename all UI labels "Observații interne" → "Note" (column is already `notes`)
- [ ] Remove "Feedback client" from UI — hide `customer_feedback` field, don't display it
- [ ] Remove Tasks tab from Test Drive detail
- [ ] Add migration: DELETE FROM `test_drive_notes` WHERE `type = 'feedback'` (create file `supabase/migrations/20260405010000_cleanup_td_feedback_notes.sql`)

### Deferred to Phase 3
- Fuel level start/end fields (columns added in Phase 1a, UI in Phase 3)

### Steps
- [ ] Read entire `TestDriveDetailPage.tsx`
- [ ] Read `CustomerDetailsPage.tsx` as reference pattern
- [ ] Rewrite to L-frame using shared components
- [ ] Apply ALL cleanup items (Check-in, Comunicare, Feedback removal, label rename)
- [ ] Write cleanup migration for `test_drive_notes` feedback rows
- [ ] Push cleanup migration: `supabase db push`
- [ ] Verify preserve checklist
- [ ] `npx tsc --noEmit` → zero errors
- [ ] Browser verify at `http://localhost:8080/test-drives/:id`

---

## T3: Tasks (`/tasks/:id`)

### File: `src/pages/tasks/TaskDetailPage.tsx` (1,098 lines)

### SIDEBAR_SECTIONS
```typescript
const SIDEBAR_SECTIONS: SidebarSection[] = [
  {
    key: 'general',
    label: 'General',
    items: [
      { id: 'info', label: 'Info', Icon: Info },
      { id: 'comments', label: 'Comentarii', Icon: MessageSquare, count: commentsCount || undefined },
      { id: 'attachments', label: 'Atașamente', Icon: Paperclip, count: attachmentsCount || undefined },
      { id: 'notes', label: 'Note', Icon: StickyNote },
      { id: 'activity', label: 'Activitate', Icon: History },
    ],
  },
];
```

### Header
```typescript
backTo="/tasks"
backLabel="Înapoi la sarcini"

identity={<h1 className="text-xl font-bold truncate">{task.title}</h1>}

// Status — 4 settable values (overdue is COMPUTED, not in dropdown)
statusOptions = [
  { value: 'pending', label: 'În așteptare', triggerClass: 'bg-slate-100 text-slate-700 ...' },
  { value: 'in_progress', label: 'În progres', triggerClass: 'bg-blue-100 text-blue-700 ...' },
  { value: 'completed', label: 'Finalizat', triggerClass: 'bg-green-100 text-green-700 ...' },
  { value: 'cancelled', label: 'Anulat', triggerClass: 'bg-red-100 text-red-700 ...' },
]
// NOTE: 'overdue' is computed from due_date, NOT a settable status

primaryAction={{ label: 'Marchează finalizat', icon: CheckCircle, onClick: handleComplete }}

secondaryActions = [
  { label: 'Editează', icon: Pencil, onClick: () => navigate(`/tasks/${id}/edit`) },
  { label: 'Reatribuie', icon: UserPlus, onClick: () => setReassignOpen(true) },
  { label: 'Șterge', icon: Trash2, onClick: () => setShowDeleteDialog(true), destructive: true },
  // NOTE: Hard delete OK for Tasks
]
```

### KPI
```typescript
const kpiConfigs: Record<string, KPICardConfig[]> = {
  default: [
    { label: 'Zile rămase', value: daysRemainingStr, icon: Clock, iconBg: isOverdue ? kpiColors.red.bg : kpiColors.blue.bg, iconColor: isOverdue ? kpiColors.red.text : kpiColors.blue.text },
    { label: 'Prioritate', value: priorityLabel, icon: Flag, iconBg: priorityColor.bg, iconColor: priorityColor.text },
    { label: 'Status', value: statusLabel, icon: CircleDot, iconBg: kpiColors.emerald.bg, iconColor: kpiColors.emerald.text },
    { label: 'Comentarii', value: String(commentsCount), icon: MessageSquare, iconBg: kpiColors.purple.bg, iconColor: kpiColors.purple.text },
  ],
};
```

### Tabs
```typescript
const VALID_TABS = ['info', 'comments', 'attachments', 'notes', 'activity'];
```

- `#info` — Description (inline editable with save/cancel), task type, priority badge, deadline (red if overdue), assignees (PLURAL — multiple, show all with avatars), linked entity (rich card display), creator, completed_at, recurrence
- `#comments` — Existing `TaskComments` component
- `#attachments` — Existing `TaskAttachments` component
- `#notes` — Notes component
- `#activity` — Activity timeline (moved from right sidebar)

### Preserve Checklist
- [ ] Role-based permissions (`computeTaskPermissions`) — `canEdit`, `canComplete`, `canDelete`
- [ ] Multi-assignee support — `task_assignees` table, show ALL assignees
- [ ] Inline description editing with save/cancel
- [ ] Recurrence display (`recurrence_type`, `recurrence_interval`)
- [ ] Linked entity rich card (Customer shows name/CNP/phone, Car shows make/model/VIN)
- [ ] Overdue visual indicator (red styling when deadline passed)

### Steps
- [ ] Read entire `TaskDetailPage.tsx`
- [ ] Read `CustomerDetailsPage.tsx` as reference pattern
- [ ] Rewrite to L-frame using shared components
- [ ] Verify preserve checklist
- [ ] `npx tsc --noEmit` → zero errors
- [ ] Browser verify at `http://localhost:8080/tasks/:id`

---

## T4: Sales (`/sales/:id`)

### File: `src/pages/sales/SaleDetailPage.tsx` (2,228 lines — LARGEST)

### SIDEBAR_SECTIONS
```typescript
const SIDEBAR_SECTIONS: SidebarSection[] = [
  {
    key: 'general',
    label: 'General',
    items: [
      { id: 'info', label: 'Info', Icon: Info },
      { id: 'notes', label: 'Note', Icon: MessageSquare },
      { id: 'activity', label: 'Activitate', Icon: History },
    ],
  },
  {
    key: 'financiar',
    label: 'Financiar',
    items: [
      { id: 'payments', label: 'Plăți', Icon: CreditCard, count: paymentsCount || undefined },
      { id: 'documents', label: 'Documente', Icon: FileText, count: docsCount || undefined },
      { id: 'invoices', label: 'Facturi', Icon: Receipt, count: invoicesCount || undefined },
      { id: 'financing', label: 'Finanțare', Icon: Building2 },
    ],
  },
  {
    key: 'livrare',
    label: 'Livrare',
    items: [
      { id: 'checklist', label: 'Checklist', Icon: ClipboardList, alertCount: incompleteChecklistCount || undefined },
      { id: 'etransport', label: 'e-Transport', Icon: Truck },
    ],
  },
  {
    key: 'interactiuni',
    label: 'Interacțiuni',
    items: [
      { id: 'tasks', label: 'Sarcini', Icon: ListTodo, count: openTasksCount || undefined },
    ],
  },
];
```

### Header
```typescript
backTo="/sales"
backLabel="Înapoi la vânzări"

identity={<h1 className="text-xl font-bold truncate">{customerName} — {carName}</h1>}

// Status — map ALL from SALE_STATUSES constant in useSales hook
// There are ~6 active statuses. Read the exact values from the hook:
// waiting_payment, preparation, documents, ready, delivered, cancelled
// Each needs a triggerClass with appropriate colors (use same pattern as other modules)

primaryAction={{ label: 'Editează', icon: Pencil, onClick: () => navigate(`/sales/${id}/edit`) }}

secondaryActions = [
  { label: 'Adaugă Plată', icon: CreditCard, onClick: () => setPaymentDialogOpen(true) },
  { label: 'Generează Factură', icon: Receipt, onClick: () => handleGenerateInvoice() },
  { label: 'Creează Contract', icon: FileText, onClick: () => handleCreateContract() },
  { label: 'Generează PV', icon: FileText, onClick: () => handleGeneratePvr() },
  { label: 'Șterge', icon: Trash2, onClick: () => setShowDeleteDialog(true), destructive: true },
  // NOTE: Șterge = soft-delete (deleted_at), NOT hard delete — Sales are fiscal entities
]
```

### KPI
```typescript
const kpiConfigs: Record<string, KPICardConfig[]> = {
  default: [
    { label: 'Preț total', value: fmt(sale.sale_price), icon: DollarSign, iconBg: kpiColors.blue.bg, iconColor: kpiColors.blue.text },
    { label: 'Achitat', value: fmt(sale.total_paid), icon: CheckCircle, iconBg: kpiColors.green.bg, iconColor: kpiColors.green.text },
    { label: 'Rest de plată', value: fmt(sale.remaining_amount), icon: CreditCard, iconBg: remaining > 0 ? kpiColors.red.bg : kpiColors.emerald.bg, iconColor: remaining > 0 ? kpiColors.red.text : kpiColors.emerald.text },
    { label: 'Nr. facturi', value: String(invoicesCount), icon: Receipt, iconBg: kpiColors.purple.bg, iconColor: kpiColors.purple.text },
  ],
};
```

### Tabs
```typescript
const VALID_TABS = ['info', 'payments', 'documents', 'invoices', 'financing', 'checklist', 'etransport', 'tasks', 'notes', 'activity'];
```

- `#info` — Sale details, customer/car links, financial badge, trade-in collapsible section, sale extras (`SALE_EXTRAS` checkbox card), communication logging
- `#payments` — Existing payment table + add/edit dialog
- `#documents` — Related documents/contracts
- `#invoices` — Related invoices
- `#financing` — Placeholder tab for Phase 3 (show existing `financing_details` JSONB data if present, otherwise empty state)
- `#checklist` — Existing PDI/delivery checklist with progress bar + `canDeliver` gate
- `#etransport` — Existing `EtransportCard` component
- `#tasks` — Related tasks
- `#notes` — Notes component
- `#activity` — Activity timeline (moved from right sidebar)

### Preserve Checklist
- [ ] `is_financially_secured` toggle — overrides payment gate for delivery
- [ ] Proces-verbal PDF generation (`useSalePdfGenerator`) — add to Actions dropdown
- [ ] Communication logging (`LogCommunicationDialog` + `useCommunicationLogs`) — preserve in Info tab
- [ ] Related Service Orders cross-links (same car)
- [ ] Related Test Drives cross-links (same customer+car)
- [ ] Related Contracts/Documents cross-links
- [ ] `financing_provider` field — carry over to Finanțare tab
- [ ] Sale Extras (`SALE_EXTRAS` checkbox card) — preserve in Info tab or Financiar
- [ ] Timeline/milestones — adapt to Activity tab
- [ ] `canDeliver` gate: all checklist items checked + `is_financially_secured` before status → "livrat"
- [ ] Payment dialogs (add/view/edit)
- [ ] Delivery checklist status items (PDI, detailing, RCA, factură, numere, PV)

### Steps
- [ ] Read entire `SaleDetailPage.tsx` (2,228 lines — read fully before starting)
- [ ] Read `CustomerDetailsPage.tsx` as reference pattern
- [ ] Rewrite to L-frame using shared components
- [ ] Verify preserve checklist (12 items)
- [ ] `npx tsc --noEmit` → zero errors
- [ ] Browser verify at `http://localhost:8080/sales/:id`

---

## T5: Contracts (`/documente/:id`)

### File: `src/pages/contracts/DocumentDetailPage.tsx` (1,414 lines)

**IMPORTANT: Route stays `/documente/:id`** — do NOT change.

### SIDEBAR_SECTIONS
```typescript
const SIDEBAR_SECTIONS: SidebarSection[] = [
  {
    key: 'general',
    label: 'General',
    items: [
      { id: 'info', label: 'Info', Icon: Info },
      { id: 'preview', label: 'Previzualizare', Icon: Eye },
      { id: 'documents', label: 'Documente', Icon: FileText },
      { id: 'notes', label: 'Note', Icon: MessageSquare },
      { id: 'activity', label: 'Activitate', Icon: History },
    ],
  },
];
```

### Header
```typescript
backTo="/documente"
backLabel="Înapoi la documente"

identity={
  <>
    <ContractTypeBadge type={contract.document_type} className="h-6 text-xs shrink-0" />
    <h1 className="text-xl font-bold truncate">{contractTypeLabel} — {customerName}</h1>
  </>
}

// Status — 6 values (generated exists in hook, trimis+reziliat from Phase 1a)
statusOptions = [
  { value: 'draft', label: 'Ciornă', triggerClass: 'bg-slate-100 text-slate-700 ...' },
  { value: 'generated', label: 'Generat', triggerClass: 'bg-blue-100 text-blue-700 ...' },
  { value: 'trimis', label: 'Trimis', triggerClass: 'bg-purple-100 text-purple-700 ...' },
  { value: 'signed', label: 'Semnat', triggerClass: 'bg-green-100 text-green-700 ...' },
  { value: 'cancelled', label: 'Anulat', triggerClass: 'bg-red-100 text-red-700 ...' },
  { value: 'reziliat', label: 'Reziliat', triggerClass: 'bg-orange-100 text-orange-700 ...' },
]

primaryAction={{ label: 'Descarcă PDF', icon: Download, onClick: handleDownloadPdf }}

secondaryActions = [
  { label: 'Editează', icon: Pencil, onClick: () => navigate(`/documente/${id}/edit`) },
  { label: 'Generează PDF', icon: FileText, onClick: handleGeneratePdf, disabled: !canGeneratePdf },
  { label: 'Duplică', icon: Copy, onClick: handleDuplicate },
  { label: 'Șterge', icon: Trash2, onClick: () => setShowDeleteDialog(true), destructive: true },
  // NOTE: Șterge = soft-delete (deleted_at), NOT hard delete
]
```

### KPI
```typescript
const kpiConfigs: Record<string, KPICardConfig[]> = {
  default: [
    { label: 'Tip contract', value: contractTypeLabel, icon: FileText, iconBg: kpiColors.blue.bg, iconColor: kpiColors.blue.text },
    { label: 'Data generare', value: formatDate(contract.created_at), icon: Calendar, iconBg: kpiColors.amber.bg, iconColor: kpiColors.amber.text },
    { label: 'Data semnare', value: formatDate(contract.signed_date) || '—', icon: Pencil, iconBg: kpiColors.green.bg, iconColor: kpiColors.green.text },
    { label: 'Valoare', value: fmt(contract.sale_price), icon: DollarSign, iconBg: kpiColors.emerald.bg, iconColor: kpiColors.emerald.text },
  ],
};
```

### Tabs
```typescript
const VALID_TABS = ['info', 'preview', 'documents', 'notes', 'activity'];
```

- `#info` — Type, customer link, car link, related sale link, agent, validity, relations section (existing `#relatii` content), document sequence callout (`NEXT_DOCUMENT_MAP`), discount display
- `#preview` — Existing PDF preview iframe with Download + Print buttons
- `#documents` — Uploaded documents related to this contract
- `#notes` — Notes component
- `#activity` — Activity timeline

### Preserve Checklist
- [ ] PDF preview tab (`#previzualizare`) — now `#preview` tab
- [ ] Relations tab (`#relatii`) — now section in Info tab
- [ ] Document sequence workflow (`NEXT_DOCUMENT_MAP`) — "Următorul pas" callout in Info
- [ ] PDF generation (`usePdfGenerator`) with `canGeneratePdf` check
- [ ] Contract snapshot (`useContractSnapshot`) — frozen copy at signing time
- [ ] Duplicate document action
- [ ] Discount display
- [ ] Multiple contract types: oferta, cvcs, cvc_cadru, pvr, ditl_inreg, ditl_scot, test_drive
- [ ] `ContractTypeBadge`, `ContractStatusBadge` components

### Deferred to Phase 3
- Clauze tab (editable contract clauses)
- Finalizare tab (AML + delivery protocol)
- Plăți tab
- Facturi tab

### Steps
- [ ] Read entire `DocumentDetailPage.tsx`
- [ ] Read `CustomerDetailsPage.tsx` as reference pattern
- [ ] Rewrite to L-frame using shared components
- [ ] Verify preserve checklist (9 items)
- [ ] `npx tsc --noEmit` → zero errors
- [ ] Browser verify at `http://localhost:8080/documente/:id`

---

## T6: Invoices (`/invoices/:id`)

### File: `src/pages/invoices/InvoiceDetailPage.tsx` (1,030 lines)

**IMPORTANT:** Most different transformation — from grid (grid-cols-3) to L-frame. No tabs exist today.

### SIDEBAR_SECTIONS
```typescript
const SIDEBAR_SECTIONS: SidebarSection[] = [
  {
    key: 'general',
    label: 'General',
    items: [
      { id: 'info', label: 'Info', Icon: Info },
      { id: 'lines', label: 'Linii factură', Icon: List },
      { id: 'notes', label: 'Note', Icon: MessageSquare },
      { id: 'activity', label: 'Activitate', Icon: History },
    ],
  },
  {
    key: 'financiar',
    label: 'Financiar',
    items: [
      { id: 'payments', label: 'Plăți', Icon: CreditCard },
      { id: 'efactura', label: 'e-Factura', Icon: Send },
      { id: 'documents', label: 'Documente', Icon: FileText },
    ],
  },
];
```

### Header
```typescript
backTo="/invoices"
backLabel="Înapoi la facturi"

identity={<h1 className="text-xl font-bold truncate">Factura #{invoice.invoice_number}</h1>}

// Status — 6 ANAF statuses
statusOptions = [
  { value: 'draft', label: 'Ciornă', triggerClass: 'bg-slate-100 text-slate-700 ...' },
  { value: 'xml_generated', label: 'XML generat', triggerClass: 'bg-blue-100 text-blue-700 ...' },
  { value: 'sent', label: 'Trimis SPV', triggerClass: 'bg-purple-100 text-purple-700 ...' },
  { value: 'accepted', label: 'Acceptat', triggerClass: 'bg-green-100 text-green-700 ...' },
  { value: 'rejected', label: 'Respins', triggerClass: 'bg-red-100 text-red-700 ...' },
  { value: 'error', label: 'Eroare', triggerClass: 'bg-orange-100 text-orange-700 ...' },
]

primaryAction={{ label: 'Descarcă PDF', icon: Download, onClick: handleDownloadPdf }}

secondaryActions = [
  { label: 'Generare XML', icon: Code, onClick: handleGenerateXml },
  { label: 'Trimite e-Factura', icon: Send, onClick: () => setConfirmSendOpen(true) },
  { label: 'Descarcă XML salvat', icon: Download, onClick: handleDownloadXml, disabled: !invoice.xml_storage_path },
  { label: 'Adaugă Plată', icon: CreditCard, onClick: () => setPaymentDialogOpen(true) },
  { label: 'Marchează Acceptat', icon: CheckCircle, onClick: () => handleManualStatus('accepted') },
  { label: 'Marchează Respins', icon: XCircle, onClick: () => handleManualStatus('rejected') },
  { label: 'Stornează', icon: RotateCcw, onClick: () => setStornoDialogOpen(true) },
  { label: 'Șterge', icon: Trash2, onClick: () => setShowDeleteDialog(true), destructive: true },
  // NOTE: Șterge = soft-delete (deleted_at), NOT hard delete
]
```

### KPI
```typescript
const kpiConfigs: Record<string, KPICardConfig[]> = {
  default: [
    { label: 'Total cu TVA', value: fmt(invoice.total_with_vat), icon: DollarSign, iconBg: kpiColors.blue.bg, iconColor: kpiColors.blue.text },
    { label: 'Achitat', value: fmt(totalPaid), icon: CheckCircle, iconBg: kpiColors.green.bg, iconColor: kpiColors.green.text },
    { label: 'Rest de plată', value: fmt(remaining), icon: CreditCard, iconBg: remaining > 0 ? kpiColors.red.bg : kpiColors.emerald.bg, iconColor: remaining > 0 ? kpiColors.red.text : kpiColors.emerald.text },
    { label: 'Status SPV', value: anafStatusLabel, icon: Send, iconBg: kpiColors.purple.bg, iconColor: kpiColors.purple.text },
  ],
};
```

### Tabs
```typescript
const VALID_TABS = ['info', 'lines', 'efactura', 'payments', 'documents', 'notes', 'activity'];
```

- `#info` — Invoice number, series, issue date, due date (red if overdue), customer link, linked entity (sale/service), storno links, VAT regime, invoice type label, supplier card (full details), payment method + terms, invoice notes
- `#lines` — Existing lines table (products, quantities, VAT per line, subtotals per VAT rate, total)
- `#efactura` — ANAF status timeline (draft→XML→sent→accepted/rejected), upload index, dates, errors, retry button
- `#payments` — Payments list
- `#documents` — PDFs, XMLs, ANAF responses, audit trail
- `#notes` — Notes component
- `#activity` — Activity timeline

### Preserve Checklist
- [ ] ANAF validation panel (`validateInvoiceForAnaf`) — error/warning lists BEFORE XML generation
- [ ] "Generare XML" as separate action (intermediate step before "Trimite e-Factura")
- [ ] "Descarcă XML salvat" — downloads from Supabase Storage (`xml_storage_path`)
- [ ] "Mark as Accepted / Mark as Rejected" manual buttons
- [ ] Supplier card (full: name, CUI, reg.com, address, IBAN, bank, phone, email)
- [ ] `invoice_type` label (standard / avans / storno / proformă)
- [ ] Payment method + payment terms fields
- [ ] Invoice notes (`invoice.notes`) — different from Notes tab
- [ ] Sale link (`navigate('/sales/:sale_id')`)
- [ ] Storno links: "Stornată de: FC-00789" or "Stornează: FC-00123"
- [ ] "new" mode guard — config message for owners

### Steps
- [ ] Read entire `InvoiceDetailPage.tsx`
- [ ] Read `CustomerDetailsPage.tsx` as reference pattern
- [ ] Rewrite to L-frame using shared components (grid→L-frame, most different transformation)
- [ ] Verify preserve checklist (11 items)
- [ ] `npx tsc --noEmit` → zero errors
- [ ] Browser verify at `http://localhost:8080/invoices/:id`

---

## Worktree Setup

Run from main project directory (`/home/lrn/Projects/CRM/dealership-companion`):

```bash
# Create 6 worktrees
git worktree add ../dc-t1 -b feat/detail-service
git worktree add ../dc-t2 -b feat/detail-testdrive
git worktree add ../dc-t3 -b feat/detail-tasks
git worktree add ../dc-t4 -b feat/detail-sales
git worktree add ../dc-t5 -b feat/detail-contracts
git worktree add ../dc-t6 -b feat/detail-invoices
```

### Per-terminal launch
```bash
# Terminal 1 — Service
cd /home/lrn/Projects/CRM/dc-t1 && claude

# Terminal 2 — Test Drive
cd /home/lrn/Projects/CRM/dc-t2 && claude

# Terminal 3 — Tasks
cd /home/lrn/Projects/CRM/dc-t3 && claude

# Terminal 4 — Sales
cd /home/lrn/Projects/CRM/dc-t4 && claude

# Terminal 5 — Contracts
cd /home/lrn/Projects/CRM/dc-t5 && claude

# Terminal 6 — Invoices
cd /home/lrn/Projects/CRM/dc-t6 && claude
```

### Coordinator (main terminal) workflow
```
list_peers({ scope: "repo" })              # discover all 6 peers
send_message(peer_id, "Read docs/superpowers/plans/2026-04-05-phase2-detail-pages.md section T1 and implement it")
```

---

## Merge Strategy

After all 6 terminals complete:
1. Merge one branch at a time into `main`
2. Order: T3 (Tasks, simplest) → T1 (Service) → T2 (Test Drive) → T5 (Contracts) → T6 (Invoices) → T4 (Sales, largest)
3. After each merge: `npx tsc --noEmit` + browser verify
4. Conflicts unlikely — each branch touches different files

```bash
# Example merge flow
git checkout main
git merge feat/detail-tasks --no-ff
npx tsc --noEmit  # verify
git merge feat/detail-service --no-ff
npx tsc --noEmit  # verify
# ... repeat for each branch
```

---

## Acceptance Criteria (Phase 2 complete when ALL pass)

- [ ] All 6 detail pages use `DetailPageLayout`, `DetailPageHeader`, `useDetailPageTabs`
- [ ] All 6 have left-nav sidebar with collapsible sections
- [ ] All 6 have hash-based tab navigation (`#info`, `#notes`, `#activity`, etc.)
- [ ] All 6 have context-aware KPI cards
- [ ] All 6 have mobile Sheet sidebar
- [ ] All existing functionality preserved (zero regressions per preserve checklists)
- [ ] Test Drive cleanup complete (Check-in, Comunicare, Feedback removed)
- [ ] Service cleanup complete (Tasks tab removed)
- [ ] Soft-delete enforced on fiscal entities (Service, Contracts, Invoices)
- [ ] `npx tsc --noEmit` → zero errors on main after all merges
- [ ] Browser verify each module at `/module/:id`
