# Romanian Routes & Hexa Review Fixes — Design Spec
**Updated after subagent review — 12 issues fixed**

## Scope

Two parallel workstreams in one spec:
1. **Route romanization** — all URL paths and tab IDs to Romanian
2. **Hexa review fixes** — all CRITICAL, WARNING, and INFO findings

No external redirects needed — app not launched, no SEO, no emails sent, no external links active.
Exception: `/cont` is an internal alias that redirects to `/setari/plan` (existing behavior, kept).

**Unchanged English paths** (`/dashboard`, `/service`, `/pipeline`, `/calendar`, `/onboarding`) are intentional — either user-requested (`/dashboard`) or universal industry terms. Scope covers all user-facing navigational routes, not universal terms.

**Backend**: This is a frontend-only SPA with Supabase backend. No server-side routing depends on frontend paths. Edge Functions use their own URLs.

**Auth routes**: No emails have been sent yet (app not launched). Auth routes (`/resetare-parola`, `/setare-parola`, etc.) can be changed safely.

**Share routes**: Only `/share/car/:token` exists. Confirmed via grep — no other `/share/` routes.

**localStorage tab persistence**: Old tab IDs stored in localStorage (e.g., `service-nav-collapsed`) will be invalidated by migration. No migration needed — tabs default to `info` when hash is invalid.

## 1. Route Mapping (old → new)

### Main module routes

| Current | New | Module |
|---------|-----|--------|
| `/dashboard` | `/dashboard` | Dashboard (unchanged) |
| `/customers` | `/clienti` | Clienți |
| `/customers/new` | `/clienti/nou` | |
| `/customers/:id` | `/clienti/:id` | |
| `/customers/:id/edit` | `/clienti/:id/editare` | |
| `/cars` | `/masini` | Inventar |
| `/cars/new` | `/masini/nou` | |
| `/cars/:id` | `/masini/:id` | |
| `/cars/:id/edit` | `/masini/:id/editare` | |
| `/sales` | `/vanzari` | Vânzări |
| `/sales/new` | `/vanzari/nou` | |
| `/sales/:id` | `/vanzari/:id` | |
| `/sales/:id/edit` | `/vanzari/:id/editare` | |
| `/tasks` | `/sarcini` | Task-uri |
| `/tasks/new` | `/sarcini/nou` | |
| `/tasks/:id` | `/sarcini/:id` | |
| `/tasks/:id/edit` | `/sarcini/:id/editare` | |
| `/test-drives` | `/test-drive` | Test Drive |
| `/test-drives/new` | `/test-drive/nou` | |
| `/test-drives/:id` | `/test-drive/:id` | |
| `/test-drives/:id/edit` | `/test-drive/:id/editare` | |
| `/service` | `/service` | Service (unchanged) |
| `/service/new` | `/service/nou` | |
| `/service/:id` | `/service/:id` | |
| `/service/:id/edit` | `/service/:id/editare` | |
| `/facturi` | `/facturi` | Facturi (unchanged) |
| `/facturi/new` | `/facturi/nou` | **NEW — route was missing from App.tsx, must add** |
| `/facturi/:id` | `/facturi/:id` | |
| `/documente` | `/documente` | Documente (unchanged) |
| `/documente/lista` | `/documente/lista` | |
| `/documente/generator` | `/documente/generator` | |
| `/documente/:id` | `/documente/:id` | |
| `/pipeline` | `/pipeline` | Pipeline (unchanged) |
| `/pipeline/deals/new` | `/pipeline/oportunitati/nou` | |
| `/pipeline/deals/:id` | `/pipeline/oportunitati/:id` | |
| `/pipeline/deals/:id/edit` | `/pipeline/oportunitati/:id/editare` | |
| `/compare` | `/comparare` | Comparare |
| `/reports` | `/rapoarte` | Rapoarte |
| `/sales-reports` | `/rapoarte-vanzari` | Rapoarte Vânzări |
| `/messages` | `/mesaje` | Mesaje |
| `/calendar` | `/calendar` | Calendar (unchanged) |
| `/alerte` | `/alerte` | Alerte (unchanged) |
| `/performanta` | `/performanta` | Performanța (unchanged) |
| `/planuri` | `/planuri` | Planuri (unchanged) |

### Auth routes

| Current | New |
|---------|-----|
| `/login` | `/autentificare` |
| `/reset-password` | `/resetare-parola` |
| `/invite-accept` | `/acceptare-invitatie` |
| `/set-password` | `/setare-parola` |
| `/onboarding` | `/onboarding` | (unchanged — internal flow, no sidebar visibility) |

### Share routes

| Current | New |
|---------|-----|
| `/share/car/:token` | `/partajare/masina/:token` |

### Settings routes

| Current | New |
|---------|-----|
| `/settings` | `/setari` |
| `/settings/profil` | `/setari/profil` |
| `/settings/preferinte` | `/setari/preferinte` |
| `/settings/notificari` | `/setari/notificari` |
| `/settings/securitate` | `/setari/securitate` |
| `/settings/firma` | `/setari/firma` |
| `/settings/echipa` | `/setari/echipa` |
| `/settings/puncte-de-lucru` | `/setari/puncte-de-lucru` |
| `/settings/serii` | `/setari/serii` |
| `/settings/automatizari` | `/setari/automatizari` |
| `/settings/efactura` | `/setari/efactura` |
| `/settings/plan` | `/setari/plan` |
| `/settings/facturare` | `/setari/facturare` |
| `/settings/recomanda` | `/setari/recomanda` |
| `/settings/securitate-org` | `/setari/securitate-org` |
| `/settings/obiective` | `/setari/obiective` |
| `/profil` | `/profil` | (unchanged) |
| `/cont` | `/cont` → redirect to `/setari/plan` |

### Admin routes

| Current | New |
|---------|-----|
| `/admin` | `/administrare` |
| `/admin/dealers` | `/administrare/dealeri` |
| `/admin/dealers/:id` | `/administrare/dealeri/:id` |
| `/admin/features` | `/administrare/functionalitati` |
| `/admin/audit-log` | `/administrare/jurnal-audit` |
| `/admin/reports` | `/administrare/rapoarte` |
| `/admin/settings` | `/administrare/setari` |

## 2. Tab ID Mapping (all Romanian, per module)

**Rule: no diacritics in tab IDs** (URLs must be ASCII-safe).

### Customer Detail (`/clienti/:id`)

| Current | New |
|---------|-----|
| `info` | `info` |
| `notes` | `note` |
| `activity` | `activitate` |
| `sales` | `vanzari` |
| `contracts` | `documente` |
| `facturi` | `facturi` |
| `tasks` | `sarcini` |
| `testdrives` | `test-drive` |
| `reserved` | `rezervari` |
| `communication` | `comunicare` |

### Car Detail (`/masini/:id`)

| Current | New |
|---------|-----|
| `info` | `info` |
| `equipment` | `echipament` |
| `notes` | `note` |
| `activity` | `activitate` |
| `financials` | `financiar` |
| `sales` | `vanzari` |
| `documents` | `documente` |
| `invoices` | `facturi` |
| `tasks` | `sarcini` |
| `testdrives` | `test-drive` |
| `reservations` | `rezervari` |
| `service` | `service` |

### Sales Detail (`/vanzari/:id`)

| Current | New |
|---------|-----|
| `info` | `info` |
| `notes` | `note` |
| `activity` | `activitate` |
| `payments` | `plati` |
| `documents` | `documente` |
| `invoices` | `facturi` |
| `financing` | `finantare` |
| `checklist` | `checklist` |
| `etransport` | `etransport` |
| `tasks` | `sarcini` |

### Service Detail (`/service/:id`)

| Current | New |
|---------|-----|
| `info` | `info` |
| `notes` | `note` |
| `activity` | `activitate` |
| `items` | `lucrari` |
| `warranty` | `garantie` |
| `documents` | `documente` |
| `billing` | `facturare` |
| `photos` | `fotografii` |

### Task Detail (`/sarcini/:id`)

| Current | New |
|---------|-----|
| `info` | `info` |
| `notes` | `note` |
| `activity` | `activitate` |
| `attachments` | `atasamente` |

### Test Drive Detail (`/test-drive/:id`)

| Current | New |
|---------|-----|
| `info` | `info` |
| `notes` | `note` |
| `activity` | `activitate` |
| `documents` | `documente` |
| `incident` | `incident` |

### Document Detail (`/documente/:id`)

Already uses Romanian IDs — **no changes needed**:
- `info`, `documente`, `note`, `activitate`

### Invoice Detail (`/facturi/:id`)

| Current | New |
|---------|-----|
| `info` | `info` |
| `lines` | `linii` |
| `efactura` | `efactura` |
| `payments` | `plati` |
| `documents` | `documente` |
| `notes` | `note` |
| `activity` | `activitate` |

### Deal Detail (`/pipeline/oportunitati/:id`)

| Current | New |
|---------|-----|
| `info` | `info` |
| `notes` | `note` |
| `tasks` | `sarcini` |
| `comunicare` | `comunicare` |
| `activity` | `activitate` |

## 3. Files Requiring Route Updates (~40+ files)

### Core routing
- `src/App.tsx` — all `<Route path=...>`
- `src/components/layout/AppSidebar.tsx` — sidebar URLs
- `src/components/layout/GlobalSearch.tsx` — hardcoded PAGES array
- `src/components/layout/Header.tsx` — quick action links

### Hooks
- `src/hooks/useTaskForm.ts` — `/tasks` redirects
- `src/hooks/useTestDriveForm.ts` — `/test-drives` redirects
- `src/hooks/useTestDriveIncident.ts` — `/service?orderId=`
- `src/hooks/useCalendarEvents.ts` — actionUrl builder with old paths

### Dashboard widgets
- `src/components/dashboard/StatsCards.tsx`
- `src/components/dashboard/RecentSalesCard.tsx`
- `src/components/dashboard/UpcomingTestDrives.tsx`
- `src/components/dashboard/RecentTasks.tsx`
- `src/components/dashboard/AlertsItpRcaCard.tsx`
- `src/components/dashboard/PerformanceWidget.tsx`

### Detail/index/form pages (all modules)
- All Car pages: `CarDetailPageRoute.tsx`, `CarsIndex.tsx`, `CarEditPage.tsx`, `CarFormPage.tsx`
- All Customer pages: `CustomerDetailsPage.tsx`, `CustomersIndex.tsx`, `CustomerEditPage.tsx`, `CustomerFormPage.tsx`
- All Sales pages: `SaleDetailPage.tsx`, `SalesIndex.tsx`, `SaleFormPage.tsx`
- All Task pages: `TaskDetailPage.tsx`, `TasksIndex.tsx`, `TaskFormPage.tsx`
- All Test Drive pages: `TestDriveDetailPage.tsx`, `TestDrivesIndex.tsx`, `TestDriveFormPage.tsx`
- All Service pages: `ServiceDetailPage.tsx`, `ServiceIndex.tsx`, `ServiceFormPage.tsx`
- All Pipeline pages: `DealDetailPage.tsx`, `PipelineIndex.tsx`, `DealFormPage.tsx`
- All Invoice pages: `InvoiceDetailPage.tsx`, `InvoicesPage.tsx`
- Document pages: `DocumentDetailPage.tsx`, `DocumentsListPage.tsx`

### Component-level navigations
- `src/components/alerts/AlertsList.tsx`
- `src/components/test-drives/TestDriveActionsDropdown.tsx`
- `src/components/test-drives/TestDriveIncidentTab.tsx`
- `src/components/service/ServiceActionsDropdown.tsx`
- `src/components/tasks/TaskDetailsSheet.tsx`
- `src/components/tasks/DashboardTasksWidget.tsx`
- `src/components/contracts/ContractsList.tsx`
- `src/components/cars/detail/CarInvoicesTab.tsx`
- `src/components/customers/InvoicesTab.tsx`

### Calendar
- `src/components/calendar/CalendarSidebar.tsx`
- `src/components/calendar/FullCalendarView.tsx`

### Auth/misc
- `src/pages/Index.tsx`, `src/pages/NotFound.tsx`
- `src/pages/auth/InviteAcceptPage.tsx`, `src/pages/auth/ResetPasswordPage.tsx`
- `src/pages/pricing/PricingPage.tsx`
- `src/pages/settings/SettingsSidebar.tsx`, `src/pages/settings/SettingsLayout.tsx`
- `src/pages/settings/sections/SecurityOrgSection.tsx` — raw `<a href>` (not react-router!)
- `src/pages/settings/sections/BillingSection.tsx`
- `src/pages/admin/AdminDashboard.tsx`, `src/pages/admin/AdminDealerDetail.tsx`
- `src/components/auth/ProtectedRoute.tsx`
- `src/pages/contracts/DocumentsLayout.tsx`

## 4. CRITICAL Fixes

### C1: Tasks — `showPrimary` temporal dead zone
**File:** `src/pages/tasks/TaskDetailPage.tsx`
**Fix:** Move `const showPrimary = ...` declaration above `secondaryActions`.

### C2-C4: Tab ID mismatches (Customer, Sales, Documents)
**Fix:** Solved by Section 2 tab ID migration. These CRITICAL bugs remain broken until tab ID migration is complete — Phase B2 must ship to fix them.

## 5. WARNING Fixes

### W1: `expiringReservationsToday` logic (Customer + Cars)
**Files:** `CustomerDetailsPage.tsx`, `CarDetailPage.tsx`
**Fix:** `const diff = expires_at - now; return diff > 0 && diff < 86400000;`

### W2: Sales — hooks after early return
**File:** `SaleDetailPage.tsx`
**Fix:** Move UUID guard below all hooks. Return fallback UI after hooks.

### W3: Sales — delivered bypass
**File:** `SaleDetailPage.tsx`
**Fix:** Disable `'delivered'` in status dropdown when `!canDeliver`.

### W4: Sales — unused queries
**File:** `SaleDetailPage.tsx`
**Fix:** Remove `saleServiceOrders` and `saleTestDrives` queries entirely.

### W5: Service — RON only, remove EUR completely
**File:** `ServiceDetailPage.tsx`
**Fix:** Remove `displayCurrency` state, `convertPrice()`, `exRate`, all EUR-related code. All service amounts are RON only. The global header EUR toggle is view-only reference (BNR rate) and does not affect service module calculations.

### W6: Service — remove `useCommunicationLogs`
**File:** `ServiceDetailPage.tsx`
**Fix:** Remove hook call (Comunicare tab already removed).

### W7: Service — note deletion confirmation
**File:** `ServiceDetailPage.tsx`
**Fix:** Add `AlertDialog` confirmation before `deleteNote.mutate(note.id)`.

### W8: TestDrive — reschedule spinner mismatch
**File:** `TestDriveDetailPage.tsx`
**Fix:** Change `createTestDriveMutation.isPending` to `updateTd.isPending`.

### W9: Documents — `window.open` noopener
**File:** `DocumentDetailPage.tsx`
**Fix:** `window.open(url, '_blank', 'noopener,noreferrer')`.

### W10: Invoices — status change validation
**File:** `InvoiceDetailPage.tsx`
**Fix:** Filter status options to valid transitions only.

### W11: Invoices — atomic `handleMarkSent`
**File:** `InvoiceDetailPage.tsx`
**Fix:** Chain `storeAuditXml` → on success → `updateInvoice`.

### W12: Invoices — `isOverdue` logic
**File:** `InvoiceDetailPage.tsx`
**Fix:** Base on `due_date` + payment status, not ANAF status.

### W13: Cars — dead code cleanup
**File:** `CarDetailPage.tsx`
**Fix:** Remove unused `secondaryActions`, imports (`Pencil`, `DetailPageHeader`, `HeaderAction`).

### W14: Tasks — `ownerIds` dealership filter
**File:** `TaskDetailPage.tsx`
**Fix:** Add `.eq('dealership_id', dealershipId)` to `user_roles` query.

### W15: VinCopyField — setTimeout cleanup
**Files:** All files with VinCopyField/CopyField
**Fix:** Use `useRef` for timeout ID, clear on unmount via `useEffect`.

## 6. INFO Fixes

### I1: useMemo for derived calculations
**Files:** `CustomerDetailsPage.tsx`, `CarDetailPage.tsx`, `ServiceDetailPage.tsx`, `SaleDetailPage.tsx`
**Fix:** Wrap `.filter()` / `.reduce()` chains in `useMemo`.

### I2: useMemo for tabs array
**Files:** `CarDetailPage.tsx`, `ServiceDetailPage.tsx`, `SaleDetailPage.tsx`
**Fix:** Wrap `tabs` array in `useMemo`.

### I3: Type safety — remove `Record<string, any>`
**File:** `TaskDetailPage.tsx` (InfoTab, CustomerCard, CarCard)
**Fix:** Import `TaskWithRelations` or define proper interfaces.

### I4: Accessibility — VinCopyField `<p>` → `<button>`
**Files:** All VinCopyField/CopyField instances
**Fix:** Change `<p role="button">` to `<button>`.

## 7. Implementation Phases

### Phase A — ALL CRITICAL fixes (immediate)
1. C1: Tasks showPrimary TDZ fix
2. W13: Cars dead code cleanup
3. Tab ID migration on ALL 9 detail pages (fixes C2, C3, C4):
   - Update VALID_TABS + sidebar sections + tabContents
   - Update all `changeTab()` calls in KPIs and cross-references
   - DocumentDetailPage — already Romanian, verify no-op

### Phase B — Route path migration
4. Create route constants file (`src/lib/routes.ts`) — single source of truth
5. Update `App.tsx` route definitions
6. Update `AppSidebar.tsx`, `GlobalSearch.tsx`, `Header.tsx`
7. Update all ~40 files with navigate/Link calls (use GitNexus impact analysis)
8. Add missing `/facturi/nou` route to App.tsx

### Phase C — WARNING fixes (per module)
11. W1: expiringReservationsToday
12. W2: Sales hooks guard
13. W3: Sales delivered bypass
14. W4: Sales unused queries
15. W5: Service RON only
16. W6: Service remove useCommunicationLogs
17. W7: Service note delete confirmation
18. W8: TestDrive reschedule spinner
19. W9: Documents window.open
20. W10-W12: Invoices fixes
21. W14: Tasks ownerIds filter
22. W15: VinCopyField cleanup

### Phase D — INFO fixes
23. I1-I4: useMemo, type safety, a11y

## 8. Risk Assessment

- **Route migration** highest risk — mitigation: `src/lib/routes.ts` as single source + exhaustive grep verification after migration
- **Tab ID changes** already caused CRITICAL bugs — mitigation: single const per module, referenced everywhere
- **Service RON only** — ensure `formatCurrency()` always uses RON for service
- **~40+ files** touched in Phase B1 — mitigation: run `tsc` + manual grep for any remaining old paths after each batch
