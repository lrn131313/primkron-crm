# Romanian Routes & Hexa Review Fixes — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Migrate all routes/tab IDs to Romanian and fix all CRITICAL/WARNING/INFO findings from the hexa review across 8 modules.

**Architecture:** Single source of truth for routes (`src/lib/routes.ts`), tab IDs as module-level constants, systematic find-and-replace verified by `tsc` + grep. GitNexus impact analysis for route migration safety.

**Tech Stack:** React 18, react-router-dom, TypeScript, Vite, Supabase, shadcn/ui

---

## Phase A: CRITICAL Fixes + Tab ID Migration

### Task 1: Fix Tasks `showPrimary` Temporal Dead Zone

**Files:**
- Modify: `src/pages/tasks/TaskDetailPage.tsx:529-556`

- [ ] **Step 1: Move `showPrimary` above `secondaryActions`**

In `src/pages/tasks/TaskDetailPage.tsx`, cut lines 555-556 and paste them before line 529:

```typescript
// Move this ABOVE secondaryActions (before line 529)
const showPrimary =
  task && !['completed', 'cancelled'].includes(task.status || '') && perms.canComplete;

const secondaryActions: HeaderAction[] = [
  ...(showPrimary
    // ... rest stays the same
```

- [ ] **Step 2: Verify**

Run: `npx tsc --noEmit`
Expected: zero errors

---

### Task 2: Cars Dead Code Cleanup

**Files:**
- Modify: `src/components/cars/CarDetailPage.tsx`

- [ ] **Step 1: Remove unused `secondaryActions` array (lines ~267-282)**

Delete the entire `secondaryActions` const declaration — it's defined but never passed to any component.

- [ ] **Step 2: Remove unused imports**

Remove from lucide-react import: `Pencil`
Remove from `@/components/detail-pages` import: `DetailPageHeader`, `HeaderAction`

- [ ] **Step 3: Verify**

Run: `npx tsc --noEmit`
Expected: zero errors

---

### Task 3: Tab ID Migration — All 9 Detail Pages

**Files:**
- Modify: `src/pages/customers/CustomerDetailsPage.tsx`
- Modify: `src/components/cars/CarDetailPage.tsx`
- Modify: `src/pages/sales/SaleDetailPage.tsx`
- Modify: `src/pages/service/ServiceDetailPage.tsx`
- Modify: `src/pages/tasks/TaskDetailPage.tsx`
- Modify: `src/pages/test-drives/TestDriveDetailPage.tsx`
- Modify: `src/pages/contracts/DocumentDetailPage.tsx` (verify no-op)
- Modify: `src/pages/invoices/InvoiceDetailPage.tsx`
- Modify: `src/pages/pipeline/DealDetailPage.tsx`

- [ ] **Step 1: Customer — update VALID_TABS**

```typescript
const VALID_TABS = [
  'info',
  'vanzari',
  'documente',
  'test-drive',
  'rezervari',
  'note',
  'comunicare',
  'facturi',
  'sarcini',
  'activitate',
];
```

Then update sidebar section items IDs to match: `notes`→`note`, `activity`→`activitate`, `sales`→`vanzari`, `contracts`→`documente`, `tasks`→`sarcini`, `testdrives`→`test-drive`, `reserved`→`rezervari`, `communication`→`comunicare`.

Update all `tabContents` entries' `id:` fields to match.

Update any `activeTab === 'facturi'` or `enabled:` checks to use new IDs.

- [ ] **Step 2: Cars — update VALID_TABS**

```typescript
const VALID_TABS = [
  'info',
  'echipament',
  'note',
  'activitate',
  'financiar',
  'vanzari',
  'documente',
  'facturi',
  'sarcini',
  'test-drive',
  'rezervari',
  'service',
];
```

Update sidebar section items IDs: `equipment`→`echipament`, `notes`→`note`, `activity`→`activitate`, `financials`→`financiar`, `sales`→`vanzari`, `documents`→`documente`, `invoices`→`facturi`, `tasks`→`sarcini`, `testdrives`→`test-drive`, `reservations`→`rezervari`.

Update all `tabs` array entries' `id:` fields.

Update `changeTab('tasks')` → `changeTab('sarcini')` in CarDetailHeader onAddTask prop.

- [ ] **Step 3: Sales — update VALID_TABS**

```typescript
const VALID_TABS = [
  'info',
  'note',
  'activitate',
  'plati',
  'documente',
  'facturi',
  'finantare',
  'checklist',
  'etransport',
  'sarcini',
];
```

Update sidebar items IDs: `notes`→`note`, `activity`→`activitate`, `payments`→`plati`, `documents`→`documente`, `invoices`→`facturi`, `financing`→`finantare`, `tasks`→`sarcini`.

Update tabContents IDs to match.

KPI `changeTab('plati')` and `changeTab('facturi')` — already correct after this change.

- [ ] **Step 4: Service — update VALID_TABS**

```typescript
const VALID_TABS = [
  'info',
  'lucrari',
  'garantie',
  'note',
  'activitate',
  'documente',
  'facturare',
  'fotografii',
];
```

Update sidebar items IDs: `items`→`lucrari`, `warranty`→`garantie`, `notes`→`note`, `activity`→`activitate`, `documents`→`documente`, `billing`→`facturare`, `photos`→`fotografii`.

Update tabContents IDs.

- [ ] **Step 5: Tasks — update VALID_TABS**

```typescript
const VALID_TABS = ['info', 'note', 'activitate', 'atasamente'];
```

Update sidebar items: `notes`→`note`, `activity`→`activitate`, `attachments`→`atasamente`.

Update tabContents IDs.

Update KPI `changeTab('notes')` → `changeTab('note')`.

- [ ] **Step 6: Test Drive — update VALID_TABS**

```typescript
const VALID_TABS = ['info', 'note', 'activitate', 'documente', 'incident'];
```

Update sidebar items: `notes`→`note`, `activity`→`activitate`, `documents`→`documente`.

Update tabContents IDs.

- [ ] **Step 7: Documents — verify no changes needed**

Current: `['info', 'documente', 'note', 'activitate']` — already Romanian. Verify sidebar + tabContents match.

- [ ] **Step 8: Invoices — update VALID_TABS**

```typescript
const VALID_TABS = ['info', 'linii', 'efactura', 'plati', 'documente', 'note', 'activitate'];
```

Update sidebar items: `lines`→`linii`, `payments`→`plati`, `documents`→`documente`, `notes`→`note`, `activity`→`activitate`.

Update tabContents IDs.

- [ ] **Step 9: Deals — update VALID_TABS**

```typescript
const VALID_TABS = ['info', 'note', 'sarcini', 'comunicare', 'activitate'];
```

Update sidebar/tabs: `notes`→`note`, `tasks`→`sarcini`, `activity`→`activitate`.

- [ ] **Step 10: Verify all**

Run: `npx tsc --noEmit`
Expected: zero errors

Grep verification — no English tab IDs should remain in VALID_TABS:
```bash
grep -rn "VALID_TABS" src/pages/ src/components/cars/CarDetailPage.tsx | grep -E "'(notes|activity|sales|contracts|tasks|testdrives|reserved|communication|equipment|financials|documents|invoices|financing|payments|items|warranty|billing|photos|attachments|lines)'"
```
Expected: no matches

---

## Phase B: Route Path Migration

### Task 4: Create Route Constants (`src/lib/routes.ts`)

**Files:**
- Create: `src/lib/routes.ts`

- [ ] **Step 1: Create the routes file**

```typescript
// src/lib/routes.ts — Single source of truth for all application routes

export const ROUTES = {
  // Auth
  login: '/autentificare',
  resetPassword: '/resetare-parola',
  inviteAccept: '/acceptare-invitatie',
  setPassword: '/setare-parola',
  onboarding: '/onboarding',

  // Main
  dashboard: '/dashboard',
  calendar: '/calendar',
  alerte: '/alerte',
  performanta: '/performanta',
  planuri: '/planuri',
  mesaje: '/mesaje',
  comparare: '/comparare',
  rapoarte: '/rapoarte',
  rapoarteVanzari: '/rapoarte-vanzari',

  // Customers
  clienti: '/clienti',
  clientiNou: '/clienti/nou',
  clientiDetail: (id: string) => `/clienti/${id}`,
  clientiEdit: (id: string) => `/clienti/${id}/editare`,

  // Cars
  masini: '/masini',
  masiniNou: '/masini/nou',
  masiniDetail: (id: string) => `/masini/${id}`,
  masiniEdit: (id: string) => `/masini/${id}/editare`,

  // Sales
  vanzari: '/vanzari',
  vanzariNou: '/vanzari/nou',
  vanzariDetail: (id: string) => `/vanzari/${id}`,
  vanzariEdit: (id: string) => `/vanzari/${id}/editare`,

  // Tasks
  sarcini: '/sarcini',
  sarciniNou: '/sarcini/nou',
  sarciniDetail: (id: string) => `/sarcini/${id}`,
  sarciniEdit: (id: string) => `/sarcini/${id}/editare`,

  // Test Drive
  testDrive: '/test-drive',
  testDriveNou: '/test-drive/nou',
  testDriveDetail: (id: string) => `/test-drive/${id}`,
  testDriveEdit: (id: string) => `/test-drive/${id}/editare`,

  // Service
  service: '/service',
  serviceNou: '/service/nou',
  serviceDetail: (id: string) => `/service/${id}`,
  serviceEdit: (id: string) => `/service/${id}/editare`,

  // Invoices
  facturi: '/facturi',
  facturiNou: '/facturi/nou',
  facturiDetail: (id: string) => `/facturi/${id}`,

  // Documents
  documente: '/documente',
  documenteLista: '/documente/lista',
  documenteGenerator: '/documente/generator',
  documenteDetail: (id: string) => `/documente/${id}`,

  // Pipeline
  pipeline: '/pipeline',
  pipelineNou: '/pipeline/oportunitati/nou',
  pipelineDetail: (id: string) => `/pipeline/oportunitati/${id}`,
  pipelineEdit: (id: string) => `/pipeline/oportunitati/${id}/editare`,

  // Share
  partajareMasina: (token: string) => `/partajare/masina/${token}`,

  // Settings
  setari: '/setari',
  setariProfil: '/setari/profil',
  setariPreferinte: '/setari/preferinte',
  setariNotificari: '/setari/notificari',
  setariSecuritate: '/setari/securitate',
  setariFirma: '/setari/firma',
  setariEchipa: '/setari/echipa',
  setariPuncteDeLucru: '/setari/puncte-de-lucru',
  setariSerii: '/setari/serii',
  setariAutomatizari: '/setari/automatizari',
  setariEfactura: '/setari/efactura',
  setariPlan: '/setari/plan',
  setariFacturare: '/setari/facturare',
  setariRecomanda: '/setari/recomanda',
  setariSecuritateOrg: '/setari/securitate-org',
  setariObiective: '/setari/obiective',

  // Admin
  administrare: '/administrare',
  administrareDealeri: '/administrare/dealeri',
  administrareDealerDetail: (id: string) => `/administrare/dealeri/${id}`,
  administrareFunctionalitati: '/administrare/functionalitati',
  administrareJurnalAudit: '/administrare/jurnal-audit',
  administrareRapoarte: '/administrare/rapoarte',
  administrareSetari: '/administrare/setari',

  // Profile
  profil: '/profil',
  cont: '/cont',
} as const;
```

- [ ] **Step 2: Verify**

Run: `npx tsc --noEmit`

---

### Task 5: Update App.tsx Route Definitions

**Files:**
- Modify: `src/App.tsx`

- [ ] **Step 1: Import routes and update all `path=` attributes**

Replace every `path="/customers"` with `path="/clienti"`, etc. — use the route mapping from Section 1 of the spec. Add the missing `/facturi/nou` route (currently absent from App.tsx).

Key replacements in App.tsx:
- `/customers` → `/clienti`, `/customers/new` → `/clienti/nou`, `/customers/:id` → `/clienti/:id`, `/customers/:id/edit` → `/clienti/:id/editare`
- `/cars` → `/masini`, `/cars/new` → `/masini/nou`, `/cars/:id` → `/masini/:id`, `/cars/:id/edit` → `/masini/:id/editare`
- `/sales` → `/vanzari`, `/sales/new` → `/vanzari/nou`, `/sales/:id` → `/vanzari/:id`, `/sales/:id/edit` → `/vanzari/:id/editare`
- `/tasks` → `/sarcini`, `/tasks/new` → `/sarcini/nou`, `/tasks/:id` → `/sarcini/:id`, `/tasks/:id/edit` → `/sarcini/:id/editare`
- `/test-drives` → `/test-drive` (all sub-routes)
- `/compare` → `/comparare`
- `/reports` → `/rapoarte`
- `/sales-reports` → `/rapoarte-vanzari`
- `/messages` → `/mesaje`
- `/settings` → `/setari`
- `/admin` → `/administrare` (all sub-routes)
- `/login` → `/autentificare`
- `/reset-password` → `/resetare-parola`
- `/invite-accept` → `/acceptare-invitatie`
- `/set-password` → `/setare-parola`
- `/share/car/:token` → `/partajare/masina/:token`
- `/pipeline/deals` → `/pipeline/oportunitati`
- `/cont` → redirect to `/setari/plan`
- Add: `<Route path="/facturi/nou" element={<InvoiceFormPage />} />` (or navigate to generator)

- [ ] **Step 2: Verify**

Run: `npx tsc --noEmit`

---

### Task 6: Update Navigation Components

**Files:**
- Modify: `src/components/layout/AppSidebar.tsx`
- Modify: `src/components/layout/GlobalSearch.tsx`
- Modify: `src/components/layout/Header.tsx`
- Modify: `src/pages/settings/SettingsSidebar.tsx`
- Modify: `src/pages/settings/SettingsLayout.tsx`

- [ ] **Step 1: AppSidebar — update all `url:` values**

Replace:
- `'/customers'` → `'/clienti'`
- `'/cars'` → `'/masini'`
- `'/sales'` → `'/vanzari'`
- `'/test-drives'` → `'/test-drive'`
- `'/tasks'` → `'/sarcini'`
- `'/compare'` → `'/comparare'`
- `'/reports'` → `'/rapoarte'`
- `'/sales-reports'` → `'/rapoarte-vanzari'`

- [ ] **Step 2: GlobalSearch — update PAGES array**

Update all hardcoded paths in the PAGES array and any `navigate()` calls.

- [ ] **Step 3: Header — update quick action links**

Replace `/cars/new` → `/masini/nou`, `/customers/new` → `/clienti/nou`, `/test-drives/new` → `/test-drive/nou`, `/tasks/new` → `/sarcini/nou`, `/settings/profil` → `/setari/profil`, `/settings/plan` → `/setari/plan`, `/admin/dealers` → `/administrare/dealeri`, `/admin/features` → `/administrare/functionalitati`.

- [ ] **Step 4: SettingsSidebar — update all `/settings/` paths to `/setari/`**

- [ ] **Step 5: SettingsLayout — update default redirect**

`Navigate to="/setari/profil"`

- [ ] **Step 6: Verify**

Run: `npx tsc --noEmit`

---

### Task 7: Update All Module Pages (navigate/Link calls)

**Files:** ~30 files across pages/components — see spec Section 3 for full list.

- [ ] **Step 1: Use grep to find ALL remaining old paths**

```bash
grep -rn "'/customers\|'/cars\|'/sales\|'/tasks\|'/test-drives\|'/compare\|'/reports\|'/messages\|'/settings\|'/admin\|'/share/car\|'/pipeline/deals" src/ --include="*.tsx" --include="*.ts" | grep -v node_modules | grep -v ".d.ts"
```

- [ ] **Step 2: Update each file systematically**

For each match from grep, replace the old path with the new Romanian path from the spec mapping. Group by module for efficiency:

**Customers module:** `CustomerDetailsPage.tsx`, `CustomersIndex.tsx`, `CustomerEditPage.tsx`, `CustomerFormPage.tsx`
**Cars module:** `CarDetailPageRoute.tsx`, `CarsIndex.tsx`, `CarEditPage.tsx`, `CarFormPage.tsx`, `CarDetailPage.tsx`
**Sales module:** `SaleDetailPage.tsx`, `SalesIndex.tsx`, `SaleFormPage.tsx`
**Tasks module:** `TaskDetailPage.tsx`, `TasksIndex.tsx`, `TaskFormPage.tsx`
**Test Drive module:** `TestDriveDetailPage.tsx`, `TestDrivesIndex.tsx`, `TestDriveFormPage.tsx`
**Service module:** `ServiceDetailPage.tsx`, `ServiceIndex.tsx`, `ServiceFormPage.tsx`
**Pipeline module:** `DealDetailPage.tsx`, `PipelineIndex.tsx`, `DealFormPage.tsx`
**Invoice module:** `InvoiceDetailPage.tsx`, `InvoicesPage.tsx`
**Document module:** `DocumentDetailPage.tsx`, `DocumentsListPage.tsx`, `DocumentsLayout.tsx`

- [ ] **Step 3: Update component-level navigations**

Files: `AlertsList.tsx`, `TestDriveActionsDropdown.tsx`, `TestDriveIncidentTab.tsx`, `ServiceActionsDropdown.tsx`, `TaskDetailsSheet.tsx`, `DashboardTasksWidget.tsx`, `ContractsList.tsx`, `CarInvoicesTab.tsx`, `InvoicesTab.tsx`

- [ ] **Step 4: Update hooks**

Files: `useTaskForm.ts`, `useTestDriveForm.ts`, `useTestDriveIncident.ts`, `useCalendarEvents.ts`

- [ ] **Step 5: Update dashboard widgets**

Files: `StatsCards.tsx`, `RecentSalesCard.tsx`, `UpcomingTestDrives.tsx`, `RecentTasks.tsx`, `AlertsItpRcaCard.tsx`, `PerformanceWidget.tsx`

- [ ] **Step 6: Update calendar**

Files: `CalendarSidebar.tsx`, `FullCalendarView.tsx`

- [ ] **Step 7: Update auth/misc**

Files: `Index.tsx`, `NotFound.tsx`, `InviteAcceptPage.tsx`, `ResetPasswordPage.tsx`, `PricingPage.tsx`, `SecurityOrgSection.tsx` (raw `<a href>` — not react-router!), `BillingSection.tsx`, `AdminDashboard.tsx`, `AdminDealerDetail.tsx`, `ProtectedRoute.tsx`, `DocumentsLayout.tsx`

- [ ] **Step 8: Final grep verification — no old paths remain**

```bash
grep -rn "'/customers\|'/cars/\|'/sales/\|'/tasks/\|'/test-drives\|'/compare'\|'/reports'\|'/messages'\|'/settings/\|'/admin/\|'/share/car\|'/pipeline/deals" src/ --include="*.tsx" --include="*.ts" | grep -v node_modules | grep -v ".d.ts" | grep -v "routes.ts"
```
Expected: zero matches

- [ ] **Step 9: Verify**

Run: `npx tsc --noEmit`
Expected: zero errors

---

## Phase C: WARNING Fixes

### Task 8: W1 — Fix `expiringReservationsToday` Logic

**Files:**
- Modify: `src/pages/customers/CustomerDetailsPage.tsx`
- Modify: `src/components/cars/CarDetailPage.tsx`

- [ ] **Step 1: Fix in both files**

Find the filter that checks expiring reservations. Change from:

```typescript
return new Date(reservation.expires_at).getTime() - Date.now() < 86400000;
```

To:

```typescript
const diff = new Date(reservation.expires_at).getTime() - Date.now();
return diff > 0 && diff < 86400000;
```

- [ ] **Step 2: Verify**

Run: `npx tsc --noEmit`

---

### Task 9: W2 — Sales Hooks After Early Return

**Files:**
- Modify: `src/pages/sales/SaleDetailPage.tsx`

- [ ] **Step 1: Move UUID guard below all hooks**

Find the early return guard `if (id && !UUID_REGEX.test(id)) return ...` and move it BELOW all hook calls. After all hooks, add:

```typescript
if (id && !UUID_REGEX.test(id)) {
  return <Navigate to="/vanzari" replace />;
}
```

- [ ] **Step 2: Verify**

Run: `npx tsc --noEmit`

---

### Task 10: W3 — Sales Delivered Bypass

**Files:**
- Modify: `src/pages/sales/SaleDetailPage.tsx`

- [ ] **Step 1: Disable `delivered` in status options when prerequisites not met**

Find where `statusOptions` are built. Add `disabled` to the 'delivered' option:

```typescript
const statusOptions: StatusOption[] = SALE_STATUSES.map((s) => ({
  value: s.value,
  label: s.label,
  triggerClass: statusTriggerColors[s.color] || statusTriggerColors.slate,
  disabled: s.value === 'delivered' && !canDeliver,
}));
```

Check that `StatusOption` type supports `disabled` — if not, add it to the type in `src/components/detail-pages/DetailPageHeader.tsx`.

- [ ] **Step 2: Verify**

Run: `npx tsc --noEmit`

---

### Task 11: W4 — Sales Remove Unused Queries

**Files:**
- Modify: `src/pages/sales/SaleDetailPage.tsx`

- [ ] **Step 1: Remove `saleServiceOrders` and `saleTestDrives` queries**

Delete the `useQuery` calls for `saleServiceOrders` and `saleTestDrives`, plus any related imports (`Wrench`, `CarFront` if unused after removal).

- [ ] **Step 2: Verify**

Run: `npx tsc --noEmit`

---

### Task 12: W5 — Service RON Only

**Files:**
- Modify: `src/pages/service/ServiceDetailPage.tsx`

- [ ] **Step 1: Remove all EUR-related code**

Delete:
- `const [displayCurrency, setDisplayCurrency] = useState<'EUR' | 'RON'>('RON');`
- `const baseCur = (order?.currency || 'RON') as 'EUR' | 'RON';`
- The `convertPrice` function
- The `cur` variable
- The `exRate` variable and related calculation
- Any "Curs: 1 EUR = ..." display text

Replace all `formatCurrency(convertPrice(amount), cur)` with `formatCurrency(amount, 'RON')` or `formatCurrency(amount)` if RON is the default.

- [ ] **Step 2: Verify**

Run: `npx tsc --noEmit`

---

### Task 13: W6 — Service Remove Unused Hook + W7 — Note Delete Confirmation

**Files:**
- Modify: `src/pages/service/ServiceDetailPage.tsx`

- [ ] **Step 1: Remove `useCommunicationLogs` hook call**

Delete the hook call and its import. Also delete `CHANNEL_LABELS` and `DIRECTION_LABELS` constants if they exist and are unused.

- [ ] **Step 2: Add note delete confirmation dialog**

Replace direct `deleteNote.mutate(note.id)` with a state-gated AlertDialog. Add state:

```typescript
const [deleteNoteId, setDeleteNoteId] = useState<string | null>(null);
```

Change delete button onClick to `setDeleteNoteId(note.id)`.

Add AlertDialog at the end of the component (before closing `</>`) — same pattern as the existing order delete dialog.

- [ ] **Step 3: Verify**

Run: `npx tsc --noEmit`

---

### Task 14: W8 — TestDrive Reschedule Spinner

**Files:**
- Modify: `src/pages/test-drives/TestDriveDetailPage.tsx`

- [ ] **Step 1: Fix spinner reference**

Find the reschedule button that checks `createTestDriveMutation.isPending`. Change to `updateTd.isPending`.

- [ ] **Step 2: Verify**

Run: `npx tsc --noEmit`

---

### Task 15: W9 — Documents `window.open` noopener

**Files:**
- Modify: `src/pages/contracts/DocumentDetailPage.tsx`

- [ ] **Step 1: Fix all `window.open` calls**

Find all `window.open(url, '_blank')` and change to `window.open(url, '_blank', 'noopener,noreferrer')`.

- [ ] **Step 2: Verify**

Run: `npx tsc --noEmit`

---

### Task 16: W10-W12 — Invoices Fixes

**Files:**
- Modify: `src/pages/invoices/InvoiceDetailPage.tsx`

- [ ] **Step 1: W10 — Restrict status transitions**

Find where status options are built. Only allow valid transitions:
- `draft` → `validated`
- `validated` → `sent` (only via handleMarkSent with XML)
- `sent` → `accepted` or `rejected` (only via ANAF response)

Disable status options that aren't valid transitions from the current status.

- [ ] **Step 2: W11 — Chain `handleMarkSent` atomically**

Change from:
```typescript
storeAuditXml.mutate(...);
updateInvoice.mutate(...);
```

To:
```typescript
storeAuditXml.mutate(..., {
  onSuccess: () => {
    updateInvoice.mutate(...);
  },
  onError: () => {
    toast.error('Eroare la salvarea XML-ului de audit');
  },
});
```

- [ ] **Step 3: W12 — Fix `isOverdue` logic**

Change from checking `anaf_status !== 'accepted'` to checking payment status:

```typescript
const isOverdue = invoice.due_date
  && new Date(invoice.due_date) < new Date()
  && (invoice.remaining_amount ?? invoice.total_amount ?? 0) > 0;
```

- [ ] **Step 4: Verify**

Run: `npx tsc --noEmit`

---

### Task 17: W14 — Tasks `ownerIds` Dealership Filter

**Files:**
- Modify: `src/pages/tasks/TaskDetailPage.tsx`

- [ ] **Step 1: Add dealership filter to ownerIds query**

Find the `user_roles` query (around line 258). Add `.eq('dealership_id', profile?.dealership_id)` filter.

- [ ] **Step 2: Verify**

Run: `npx tsc --noEmit`

---

### Task 18: W15 — VinCopyField setTimeout Cleanup

**Files:**
- Modify: `src/pages/sales/SaleDetailPage.tsx` (VinCopyField + CopyField)
- Modify: `src/pages/service/ServiceDetailPage.tsx` (VinCopyField)
- Modify: `src/pages/test-drives/TestDriveDetailPage.tsx` (TdVinCopy)
- Modify: `src/pages/tasks/TaskDetailPage.tsx` (TaskVinCopy)

- [ ] **Step 1: Add cleanup to all VinCopy/CopyField components**

In each component, replace the bare `setTimeout`:

```typescript
// Before
setTimeout(() => setCopied(false), 2000);

// After — add useRef + useEffect cleanup
const timeoutRef = useRef<ReturnType<typeof setTimeout>>();

// In onClick:
clearTimeout(timeoutRef.current);
timeoutRef.current = setTimeout(() => setCopied(false), 2000);

// Add cleanup (can be done with useEffect return, or since these are small components, just clear on next click)
```

Since these are sub-components defined inside the file (not top-level), the simplest fix is `clearTimeout` before setting new timeout + the component unmounts with the parent anyway.

- [ ] **Step 2: Verify**

Run: `npx tsc --noEmit`

---

## Phase D: INFO Fixes

### Task 19: I1 + I2 — useMemo for Derived Calculations and Tabs

**Files:**
- Modify: `src/pages/customers/CustomerDetailsPage.tsx`
- Modify: `src/components/cars/CarDetailPage.tsx`
- Modify: `src/pages/service/ServiceDetailPage.tsx`
- Modify: `src/pages/sales/SaleDetailPage.tsx`

- [ ] **Step 1: Wrap filter/reduce chains in useMemo**

For each file, find all `.filter()` and `.reduce()` chains that compute derived values (openTasks, overdueCount, totalCost, etc.) and wrap them:

```typescript
const stats = useMemo(() => {
  const openTasks = tasks.filter(t => ...);
  const overdue = tasks.filter(t => ...);
  return { openTasks, overdue, ... };
}, [tasks]);
```

- [ ] **Step 2: Wrap tabs arrays in useMemo**

For Cars, Service, and Sales detail pages, wrap the `tabs` array in `useMemo` with appropriate dependencies.

- [ ] **Step 3: Verify**

Run: `npx tsc --noEmit`

---

### Task 20: I3 — Type Safety (Remove `Record<string, any>`)

**Files:**
- Modify: `src/pages/tasks/TaskDetailPage.tsx`

- [ ] **Step 1: Replace `Record<string, any>` with proper types**

Import `TaskWithRelations` from `@/hooks/useTasks` and use it for `InfoTab`, `CustomerCard`, and `CarCard` props instead of `Record<string, any>`.

- [ ] **Step 2: Verify**

Run: `npx tsc --noEmit`

---

### Task 21: I4 — Accessibility: VinCopyField `<p>` → `<button>`

**Files:**
- Modify: `src/pages/sales/SaleDetailPage.tsx`
- Modify: `src/pages/service/ServiceDetailPage.tsx`
- Modify: `src/pages/test-drives/TestDriveDetailPage.tsx`
- Modify: `src/pages/tasks/TaskDetailPage.tsx`

- [ ] **Step 1: Change `<p role="button">` to `<button>`**

In each VinCopyField/CopyField/TdVinCopy component, change the outer `<p>` to `<button>` and remove `role="button"`, `tabIndex={0}`, and `onKeyDown` handler (native button handles these).

```tsx
// Before
<p className="..." onClick={...} role="button" tabIndex={0} onKeyDown={...}>

// After
<button type="button" className="..." onClick={...}>
```

- [ ] **Step 2: Verify**

Run: `npx tsc --noEmit`

---

## Final Verification

### Task 22: Full Verification Pass

- [ ] **Step 1: TypeScript check**

Run: `npx tsc --noEmit`
Expected: zero errors

- [ ] **Step 2: Grep for remaining old English paths**

```bash
grep -rn "'/customers\|'/cars/\|'/sales/\|'/tasks/\|'/test-drives\|'/compare'\|'/reports'\|'/messages'\|'/settings/\|'/admin/" src/ --include="*.tsx" --include="*.ts" | grep -v node_modules | grep -v routes.ts
```
Expected: zero matches

- [ ] **Step 3: Grep for remaining old English tab IDs in VALID_TABS**

```bash
grep -A20 "VALID_TABS" src/pages/ src/components/cars/CarDetailPage.tsx -r | grep -E "'(notes|activity|sales|contracts|tasks|testdrives|reserved|communication|equipment|financials|documents|invoices|financing|payments|items|warranty|billing|photos|attachments|lines)'"
```
Expected: zero matches

- [ ] **Step 4: Reindex GitNexus**

```bash
npx gitnexus analyze
```

- [ ] **Step 5: Run GitNexus detect_changes to verify scope**

Use `gitnexus_detect_changes({scope: "all"})` to confirm only expected files were modified.
