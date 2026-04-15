# Customer Module — Architecture Reference

> **Scope:** Structural/architectural map of the Customer module — file tree, import relationships, hook contracts, context shapes. **NO UI values here** (those live in `DESIGN-SYSTEM.md`).
>
> **Purpose:** Single source of truth when cloning this module into another domain (Cars, Sales, Pipeline, Test Drive, etc.). The Customer module is the **gold standard** for list + detail + form patterns across the CRM.

---

## 0. Overview

The Customer module has **four surfaces**, each with its own page entry and a shared substrate of hooks/types/mutations:

| Surface | Route | Entry page |
|---|---|---|
| **List / Index** | `/clienti` | `src/pages/customers/CustomersIndex.tsx` |
| **Add form** | `/clienti/nou` | `src/pages/customers/CustomerFormPage.tsx` |
| **Detail** | `/clienti/:id` | `src/pages/customers/CustomerDetailsPage.tsx` |
| **Edit form** | `/clienti/:id/editare` | `src/pages/customers/CustomerEditPage.tsx` |

Shared primitives:
- **Data hooks**: `src/hooks/useCustomers.ts` (two query variants + combobox search + single fetch), `src/hooks/useCustomerMutations.ts` (dual-cache mutations), `src/hooks/useCustomerBatchOps.ts` (serial batch)
- **Detail-page L-frame**: `src/components/detail-pages/` (generic, shared across all modules)
- **Form 3-layer pattern**: `src/features/customer-form/` (schema → context → content)
- **Query keys**: `src/lib/queryKeys.ts` (`queryKeys.customers` base)
- **Types**: exported from `src/hooks/useCustomers.ts` (`Customer`, `CustomerInsert`, `CustomerUpdate`, `CustomersFilters`)

---

## 1. Route Wiring (`src/App.tsx`)

```tsx
<Route path="/clienti" element={<CustomersIndex />} />
<Route path="/clienti/nou" element={<CustomerFormPage />} />
<Route path="/clienti/:id" element={<CustomerDetailsPage />} />
<Route path="/clienti/:id/editare" element={<CustomerEditPage />} />
```

All four pages are **lazy-loaded** (`React.lazy`) and wrapped in `Suspense` + `ErrorBoundary` at the App level. Customer detail is additionally wrapped in its own `ErrorBoundary` in App.tsx.

**UI text convention:** Romanian routes (`/clienti`, not `/customers`; `/nou`, not `/new`; `/editare`, not `/edit`). Enforced project-wide.

---

## 2. Surface 1 — List / Index (`/clienti`)

### 2.1 File tree

```
src/pages/customers/
└── CustomersIndex.tsx                    # entry page (orchestrator)

src/components/customers/
├── CustomersKpiCards.tsx                 # KPI grid (data via useQuery, not prop-driven)
├── CustomersFilters.tsx                  # filter bar (desktop row + mobile Sheet + mobile batch FAB)
├── CustomersList.tsx                     # pagination + mobile/desktop switch
├── CustomersDesktopTable.tsx             # desktop table rows (sticky header, batch, zebra)
├── CustomersMobileCards.tsx              # mobile card deck (lg:hidden)
├── CustomersBatchBar.tsx                 # batch action bar (mounted inside TableHead when selection active)
├── CustomerActionsDropdown.tsx           # per-row 3-dots menu (ordered actions + closing block)
├── CustomerTypeBadge.tsx                 # PF / PJ pill
├── LeadStatusBadge.tsx                   # CustomerStatusBadge (named) + LeadStatusBadge (alias)
├── customer-status.ts                    # status constants + color class helpers (+ dot colors)
├── CustomerDetailKPIs.tsx                # [used by detail page — NOT index KPIs]
│
├── ReserveCarDialog.tsx                  # modal: reserve a car for a customer
├── LogCommunicationDialog.tsx            # modal: log a phone/email/meeting interaction
└── DuplicateCustomerDialog.tsx           # modal: shown when add-flow finds duplicates

src/hooks/
├── useCustomers.ts                       # (see §5 — contains 4 exported hooks)
├── useCustomerMutations.ts               # shared mutations with dual-cache handling
└── useCustomerBatchOps.ts                # serial batch delete + batch status change
```

### 2.2 Import graph (CustomersIndex entry point)

```
CustomersIndex
├── CustomersKpiCards          (self-fetches counts; no props for data)
├── CustomersFilters           (filter state + mobile/desktop UI + mobile batch FAB)
├── CustomersList              (wrapper for pagination + mobile/desktop switch)
│   ├── CustomersDesktopTable  (hidden lg:block)
│   │   ├── CustomerActionsDropdown  (module-specific actions + closing block)
│   │   ├── CustomerTypeBadge
│   │   ├── CustomersBatchBar        (replaces col headers when selection active)
│   │   └── customer-status      (SelectTrigger color helper)
│   └── CustomersMobileCards   (lg:hidden)
│       └── [same badges + actions dropdown]
│
├── useCustomers               (flat list hook — returns Customer[])
├── useCustomerBatchOps        (serial batch ops on selectedIds)
│
└── Dialogs (rendered outside the list):
    ├── ReserveCarDialog
    ├── LogCommunicationDialog
    ├── DuplicateCustomerDialog
    └── AlertDialog            (shadcn delete confirm + batch delete confirm)
```

**Note:** `CustomersKpiCards` runs its **own** `useQuery` against Supabase for exact counts (5 parallel `count: 'exact', head: true` queries). It is **not** prop-driven from the list data. This decouples KPI accuracy from list pagination.

### 2.3 Component contracts (types only — not implementations)

| Component | Exported as | Key props |
|---|---|---|
| `CustomersIndex` | default | — (route page) |
| `CustomersKpiCards` | named | — (self-fetches) |
| `CustomersFilters` | named | `filters: CustomersFilters`, `onFiltersChange`, `onExport?`, `selectedCount?`, `onBatchExport?`, `onBatchStatusChange?`, `onBatchDelete?`, `onClearSelection?` |
| `CustomersList` | named | `customers: Customer[]`, `isLoading`, `onView`, `onEdit`, `onDelete`, `onCreateDocument?`, `onReserveCar?`, `onCancelReservation?`, `reservedCarsByCustomer?: Map<…>`, `onCreateTask?`, `onStatusChange?`, `onAdd`, `selectedIds: Set<string>`, `onSelectionChange: (ids: Set<string>) => void`, `onBatchStatusChange?`, `onBatchDelete?`, `onBatchExport?` |
| `CustomersDesktopTable` | named | same as `CustomersList` + `allPageSelected`, `someSelected`, `onToggleSelect`, `onToggleAll`, `onClearSelection`, `onLogCommunication`, `getDisplayName`, `getLocation` |
| `CustomersMobileCards` | named | similar to desktop table — mobile variant |
| `CustomersBatchBar` | named | `selectedCount`, `onClearSelection`, `onBatchStatusChange?`, `onBatchDelete?`, `onBatchExport?` |
| `CustomerActionsDropdown` | named | `customer: Customer`, `onView?`, `onEdit`, `onDelete`, `onReserveCar?`, `onCancelReservation?`, `reservedCar?: {id, make, model, year} \| null`, `onCreateTask?`, `onStatusChange?`, `onLogCommunication?`, `triggerClassName?`, `showViewAction?` |
| `customer-status.ts` | `CUSTOMER_STATUS_OPTIONS`, `customerStatusTriggerClass(status)`, `CUSTOMER_STATUS_DOT_COLORS` | constants + helpers |

### 2.4 Selection-state ownership

- **Lives in `CustomersIndex`**: `const [selectedCustomerIds, setSelectedCustomerIds] = useState<Set<string>>(new Set())`
- Passed down through `CustomersList` → `CustomersDesktopTable`
- **Select-all checkbox = CURRENT PAGE ONLY** (not across paginated pages). See §3.6 in `DESIGN-SYSTEM.md` for the behavior rule.
- Reset on filter change via `useEffect` in `CustomersIndex`.

### 2.5 Dialogs and module-specific actions

Module-specific actions render as dropdown items **above** the standard closing block (`<Separator />` + Detalii/Editează/Schimbă status/Șterge). For Customer:

1. `Generare Document` → navigates to `/documente/generator`
2. `Rezervă Mașină` / `Anulează Rezervare` (mutex on `reservedCar`)
3. `Adaugă Task` → `TaskFormDialog`
4. `Programează Test Drive` → navigates to `/test-drive/nou?customerId=…`
5. `Log comunicare` → `LogCommunicationDialog`
6. `Crează deal` → navigates to `/pipeline/oportunitati/nou?customerId=…`

When cloning, this list changes per module but the **ordering pattern** (module-specific → Separator → closing block) must be preserved. See `DESIGN-SYSTEM.md §3.2`.

---

## 3. Surface 2 — Detail (`/clienti/:id`)

### 3.1 Entry: `src/pages/customers/CustomerDetailsPage.tsx`

The detail page is a thin orchestrator that:
1. Parses `:id` from URL via `useParams`
2. Fetches customer via `useCustomers({ customerId: id })`
3. Fetches all related collections (notes, tasks, contracts, test drives, sales, invoices, reserved cars)
4. Computes derived stats via `useCustomerDetailsStats`
5. Builds header/sidebar/actions config via `useCustomerDetailPageHeader`
6. Renders `<DetailPageLayout>` with header, sidebar sections, KPI slot, and tab panels
7. Keeps all dialogs (delete, task form, test drive add, reserve car) as siblings outside `DetailPageLayout`

```tsx
const CustomerDetailsPage = () => {
  const { id } = useParams<{ id: string }>();
  const { activeTab, changeTab } = useDetailPageTabs({ validTabs: VALID_TABS });

  const { customers } = useCustomers({ customerId: id });
  const customer = customers[0] ?? null;
  const notes = useCustomerNotes(id);
  const tasks = useTasks({ customerId: id });
  const contracts = useContracts({ customerId: id });
  const sales = useCustomerSales(id);
  const invoices = useInvoicesByCustomer(id);
  const allTestDrives = useAllTestDrives();
  const reservations = useCarReservations({ customerId: id });

  const stats = useCustomerDetailsStats({ customer, tasks, contracts, customerInvoices: invoices, customerSales: sales, allTestDrives });
  const header = useCustomerDetailPageHeader({ customer, id, /* handlers */, ...stats });

  return (
    <DetailPageLayout
      isLoading={!customer && isLoading}
      entityExists={!!customer}
      notFoundRedirect="/clienti"
      notFoundMessage="Clientul nu există"
      header={<DetailPageHeader {...header.headerProps} />}
      sidebarSections={header.sidebarSections}
      sidebarStorageKey={`crm:customer_sidebar:${id}`}
      activeTab={activeTab}
      onTabChange={changeTab}
      kpiConfigs={{}}
      kpiSlot={<CustomerDetailKPIs customer={customer} stats={stats} />}
      tabs={[
        { id: 'info', content: <CustomerInfoTab … /> },
        { id: 'vanzari', content: <SalesTab … /> },
        // … 10 total, see VALID_TABS below
      ]}
    />
  );
};
```

### 3.2 `VALID_TABS` (locked order)

```ts
const VALID_TABS = [
  'info',         // CustomerInfoTab
  'vanzari',      // SalesTab
  'documente',    // DocumentsTab
  'test-drive',   // TestDriveTab
  'rezervari',    // ReservationsTab
  'note',         // NotesTab
  'comunicare',   // CustomerCommunicationTab
  'facturi',      // InvoicesTab
  'sarcini',      // TasksTab
  'activitate',   // ActivityTab
];
```

Tab components live in `src/components/customers/*Tab.tsx`. Plus `CarsTab.tsx` exists but isn't in `VALID_TABS` (legacy or reserved for future use — flag if cloning).

### 3.3 Shared L-frame — `src/components/detail-pages/`

Generic (not customer-specific), used by **all** detail pages in the app. Barrel-exported from `src/components/detail-pages/index.ts`.

```
src/components/detail-pages/
├── DetailPageLayout.tsx        # L-frame container (sticky header + sidebar + main + KPI grid + tabs)
├── DetailPageHeader.tsx        # back arrow + identity + status select + actions + alerts
├── DetailPageSidebar.tsx       # desktop sidebar + mobile nav drawer (collapsible sections, badges)
├── DetailPageKPIs.tsx          # config-driven KPI grid (accepts KPICardConfig[])
└── ActivityFeed.tsx            # shared timeline primitive
```

**`DetailPageLayout` props:**

```ts
interface DetailPageLayoutProps {
  isLoading: boolean;
  entityExists: boolean;          // after loading — if false, shows 404 + redirect
  notFoundRedirect: string;       // e.g. '/clienti'
  notFoundMessage: string;
  header: ReactNode;              // usually <DetailPageHeader />
  sidebarSections: SidebarSection[];
  sidebarStorageKey: string;      // localStorage key for collapse state per-entity
  activeTab: string;
  onTabChange: (tab: string) => void;
  kpiConfigs: Record<string, KPICardConfig[]>;  // keyed by tab id
  kpiSlot?: ReactNode;            // ALTERNATIVE to kpiConfigs — custom KPI component
  tabs: DetailPageTab[];          // { id, content, className? }
}
```

**Key flag — `kpiSlot` vs `kpiConfigs`:**
- **Customer** uses `kpiSlot={<CustomerDetailKPIs ... />}` — a **bespoke** KPI component (contract-readiness bar, unpaid totals, TD conversion rate, etc.)
- **Service / Test Drive / Sales / Contracts / Invoices** (Phase 2 clones) use `kpiConfigs={...}` — config-driven per tab
- When cloning: if your KPIs are just `{ icon, label, value, trend }`, prefer `kpiConfigs`. If you need bespoke logic (bars, conditional warnings), use `kpiSlot`.
- ⚠️ **Customer is the outlier** — see §8.

**`DetailPageTab`:**

```ts
interface DetailPageTab {
  id: string;
  content: ReactNode;
  className?: string;  // default: 'px-4 pb-4'; pass '' to remove padding
}
```

### 3.4 `useDetailPageTabs` (shared hook, hash-based nav)

Located at `src/components/detail-pages/useDetailPageTabs.ts` (re-exported from the barrel).

```ts
function useDetailPageTabs(input: {
  validTabs: string[];
  defaultTab?: string;  // defaults to validTabs[0]
}): {
  activeTab: string;
  changeTab: (tab: string) => void;  // writes to location.hash
};
```

Reads `location.hash` (e.g., `#sarcini`), falls back to `defaultTab`. Writes back on `changeTab`. Works with deep-links and browser back/forward.

### 3.5 Customer-specific detail hooks

Located in `src/hooks/` and `src/pages/customers/`:

#### `useCustomerDetailsStats` — `src/hooks/useCustomerDetailsStats.ts`

```ts
interface UseCustomerDetailsStatsInput {
  customer: Customer | null;
  tasks: TaskWithRelations[];
  contracts: Contract[];
  customerInvoices: Invoice[];
  customerSales: SalesData[];
  allTestDrives: TestDriveWithRelations[];
}

interface CustomerDetailsStats {
  missingFields: string[];          // for contract readiness
  openTasks: TaskWithRelations[];
  overdueTasksCount: number;
  draftContractsCount: number;
  invoiceIssuesCount: number;
  activeDeals: SalesData[];
  wonDeals: SalesData[];
  kpiConversionRate: number | undefined;
  totalUnpaid: number;
  daysSinceContact: number | null;
  completedTds: TestDriveWithRelations[];
  tdInterestRate: number | undefined;
}

function useCustomerDetailsStats(input: UseCustomerDetailsStatsInput): CustomerDetailsStats;
```

Pure computation hook — no queries, no state. Takes everything as input, returns derived KPIs. Safe to call during render.

#### `useCustomerDetailPageHeader` — `src/pages/customers/useCustomerDetailPageHeader.tsx`

(Note: lives in `pages/customers/`, not `hooks/`, because it's customer-specific and only used by `CustomerDetailsPage`.)

```ts
interface UseCustomerDetailPageHeaderInput {
  customer: Customer | null | undefined;
  id: string | undefined;
  getDisplayName: () => string;
  customerNotes: CustomerNote[];
  allTestDrives: TestDriveWithRelations[];
  activeReservations: CarReservation[];
  openTasks: TaskWithRelations[];
  overdueTasksCount: number;
  draftContractsCount: number;
  invoiceIssuesCount: number;
  reservedCars: unknown[];
  // action handlers (wired to dialogs in CustomerDetailsPage)
  onReserveCarClick: () => void;
  onAddTaskClick: () => void;
  onScheduleTestDriveClick: () => void;
  onGenerateDocumentClick: () => void;
  onDeleteClick: () => void;
}

interface CustomerDetailPageHeaderResult {
  sidebarSections: SidebarSection[];  // nav with counts + alert counts
  statusOptions: StatusOption[];       // for the status dropdown
  secondaryActions: HeaderAction[];    // actions dropdown in header
  extraControls: ReactNode;            // phone/email quick buttons
  headerIdentity: ReactNode;           // title + subtitle + badges
}

function useCustomerDetailPageHeader(input): CustomerDetailPageHeaderResult;
```

### 3.6 Sidebar sections pattern

Customer sidebar is **config-driven** via `SidebarSection[]`:

```ts
interface SidebarSection {
  key: string;
  label: string;         // section header (e.g., "General", "Financiar", "Interacțiuni")
  items: SidebarItem[];
}

interface SidebarItem {
  id: string;            // matches VALID_TABS id
  label: string;
  Icon: LucideIcon;
  count?: number;        // neutral counter badge
  alertCount?: number;   // red alert badge (e.g., overdue tasks)
}
```

Customer groups tabs into three sections: **General** (info, note, activitate), **Financiar** (vânzări, documente, facturi), **Interacțiuni** (sarcini, test-drive, rezervări, comunicare). The grouping is defined inside `useCustomerDetailPageHeader`.

Section collapse state persists in `localStorage` under `sidebarStorageKey`. Customer uses `crm:customer_sidebar:${id}`.

### 3.7 Dialogs attached to detail page

Rendered as siblings of `DetailPageLayout` (NOT inside it):
- `AlertDialog` — delete confirm
- `TaskFormDialog` — create/edit task
- `TestDriveAddDialog` — schedule test drive
- `ReserveCarDialog` — reserve a car

---

## 4. Surface 3 — Form (`/clienti/nou` + `/clienti/:id/editare`)

The form follows a **3-layer pattern** explicitly documented in `CLAUDE.md`:

- **Layer 1 — Schema**: Zod + types + `superRefine` conditional validation
- **Layer 2 — Context**: RHF form instance + UI state + actions (split into 2 contexts for render optimization)
- **Layer 3 — Content**: presentational tab + section components

### 4.1 File tree

```
src/pages/customers/
├── CustomerFormPage.tsx        # entry: /clienti/nou (add mode)
└── CustomerEditPage.tsx        # entry: /clienti/:id/editare (edit mode)

src/hooks/
└── useCustomerForm.ts          # orchestrator hook (composes layer-2 internal hooks)

src/features/customer-form/
├── schema.ts                   # LAYER 1 — Zod schema, types, constants, helpers
│
├── context/
│   ├── CustomerFormContext.tsx          # LAYER 2 — two split contexts + provider + hooks
│   └── NavigateToCustomerContext.tsx    # navigation strategy for duplicate resolution
│
├── hooks/                      # LAYER 2 — internal form hooks
│   ├── useCustomerFormState.ts          # RHF instance + close confirm
│   ├── useCustomerFormTabs.ts           # tab FSM (contact → documente → marketing)
│   ├── useCustomerFormSubmit.ts         # submit pipeline + duplicate gate
│   ├── useCuiLookup.ts                  # ANAF RPC lookup for business CUI
│   └── useCustomerDuplicates.ts         # find_duplicate_customers RPC
│
├── components/                 # LAYER 3 — presentational
│   ├── ContactTab.tsx                   # dispatches to sections below
│   ├── contact/
│   │   ├── PfIdentitySection.tsx        # first_name, last_name, CNP
│   │   ├── PjCompanySection.tsx         # company_name, CUI, legal_form
│   │   ├── AddressSection.tsx           # city, county, street, ...
│   │   ├── LeadSection.tsx              # lead_status, lead_source, notes
│   │   ├── GdprSection.tsx              # consents + channels
│   │   └── VehicleInterestSection.tsx   # model_interes, buget, trade_in, ...
│   │
│   ├── DocumenteTab.tsx                 # dispatches to cards below
│   ├── documente/
│   │   ├── PfIdentityCard.tsx           # ID series/number, issued_by, dates
│   │   ├── PfCnpCard.tsx                # CNP field
│   │   ├── PfBankAndLicenseCard.tsx     # bank, IBAN, driving license
│   │   ├── PjRepresentativeCard.tsx     # representative name + CNP
│   │   ├── PjContactPersonCard.tsx      # contact person phone/email
│   │   └── PjBankCard.tsx               # bank, IBAN
│   │
│   ├── MarketingTab.tsx                 # marketing preferences
│   ├── CustomerFormErrorBoundary.tsx
│   └── fields/
│       └── CnpField.tsx                 # custom CNP input (validation + modal lookup)
│
└── mappers/
    ├── customerToFormValues.ts          # DB Customer → form shape
    ├── formValuesToInsert.ts            # form shape → insert/update payload
    ├── emptyValues.ts                   # scaffold empty form for add mode
    ├── index.ts
    └── __tests__/                       # vitest coverage for mappers
```

### 4.2 Layer 1 — Schema (`src/features/customer-form/schema.ts`)

```ts
export const customerFormSchema = z.object({
  customer_type: z.enum(['individual', 'business']),

  // Individual identity — optional at schema level, enforced by superRefine
  first_name: z.string().optional(),
  last_name: z.string().optional(),
  cnp: z.string().optional(),

  // Business identity — same pattern
  company_name: z.string().optional(),
  cui: z.string().optional(),
  representative_cnp: z.string().optional(),

  // Contact (always required)
  email: z.string().email('Email invalid'),
  phone: z.string().min(1).refine(romanianPhoneRegex, { message: '…' }),
  // … (all other fields — see source for full list)
})
.superRefine((data, ctx) => {
  if (data.customer_type === 'individual') {
    if (!data.first_name) ctx.addIssue({ code: 'custom', path: ['first_name'], message: '…' });
    if (!data.last_name) ctx.addIssue({ … });
    if (!data.cnp) ctx.addIssue({ … });
  } else if (data.customer_type === 'business') {
    if (!data.company_name) ctx.addIssue({ … });
    if (!data.cui) ctx.addIssue({ … });
  }
});

export type CustomerFormData = z.infer<typeof customerFormSchema>;
export type TabValue = 'contact' | 'documente' | 'marketing';
```

**Why `superRefine` instead of `z.discriminatedUnion`?** The flat schema + superRefine approach was chosen over discriminated unions because it keeps the form state shape stable across type switches (avoids RHF re-registering fields on type change). Documented in memory note A1.

### 4.3 Layer 2 — Context (`src/features/customer-form/context/CustomerFormContext.tsx`)

**Two separate contexts** for render optimization:

```ts
// Stable across tab/popover changes
interface CustomerFormInstanceValue {
  form: UseFormReturn<CustomerFormData>;
  customer: Customer | null;
  isSubmitting: boolean;
  syncContactFromRepresentative: (force?: boolean) => void;
  handleFormSubmit: (data: CustomerFormData) => Promise<void>;
}

// High-frequency UI state
interface CustomerFormUiValue {
  // Tabs
  activeTab: TabValue;
  setActiveTab: (tab: TabValue) => void;
  handleTabChange: (tab: string) => Promise<void>;
  handleContinue: () => Promise<void>;
  handleBack: () => void;

  // County popover
  countyOpen: boolean;
  setCountyOpen: (open: boolean) => void;

  // CUI lookup (business pre-step)
  cuiPhase: 'cui' | 'form';
  cuiInput: string;
  cuiCheckStatus: 'idle' | 'loading' | 'valid' | 'invalid';
  onCuiLookup: () => void;
  onCuiManual: () => void;
  // (+ setters)

  // Close + duplicate + type-change confirmations
  showCloseConfirm: boolean;
  handleOpenChange: (open: boolean) => void;
  showDuplicateConfirm: boolean;
  duplicateMatches: DuplicateMatch[];
  duplicateResolveRef: MutableRefObject<((resolution) => void) | null>;

  // Type pre-step (add mode only)
  typeStep: 'select' | 'form';
  preStepChoice: 'individual' | 'business' | null;
  onTypeSelect: (type) => void;
  onRequestTypeChange: () => void;
  showTypeChangeConfirm: boolean;
  onConfirmTypeChange: () => void;

  // Duplicate field check (blur-time)
  onDuplicateFieldBlur: (field: 'phone' | 'email' | 'cnp' | 'cui', value: string) => void;
  duplicateFieldWarnings: Record<string, FieldDuplicateWarning | null>;
  duplicateFieldChecking: Record<string, boolean>;
}
```

Consumers pick the slice they need:

```ts
const { form, isSubmitting } = useCustomerFormInstance();  // stable
const { activeTab, setActiveTab } = useCustomerFormUi();   // UI
```

This prevents the whole form tree from re-rendering when a popover opens.

### 4.4 Orchestrator hook — `src/hooks/useCustomerForm.ts`

```ts
interface UseCustomerFormParams {
  customer: Customer | null;
  onSubmit: (data: Omit<CustomerInsert, 'dealership_id' | 'added_by'>) => Promise<void>;
  onClose: () => void;
  defaultType?: 'individual' | 'business';
  defaultTab?: string;
  isEditMode?: boolean;                       // edit pages may receive null customer while loading
  onTabChangeExternal?: (tab: string) => void;
  onNavigateToDuplicate?: (customerId: string) => void;
}

function useCustomerForm(params): CustomerFormContextValue;
```

Composes 5 internal hooks from `src/features/customer-form/hooks/`:
- `useCustomerFormState` — RHF instance, EDIT reset, close confirmation
- `useCuiLookup` — ANAF CUI lookup (business-only, add mode)
- `useCustomerDuplicates` — duplicate detection gate
- `useCustomerFormTabs` — tab FSM + validation per tab
- `useCustomerFormSubmit` — submit pipeline with duplicate gate

Returns a single merged `CustomerFormContextValue` that's passed directly to `CustomerFormProvider`.

### 4.5 Layer 3 — Content

The content layer is **purely presentational**. Section components import from `useCustomerFormInstance()` (for the RHF form) and `useCustomerFormUi()` (for UI state), render `<FormField>` children, and never touch mutations or navigation.

Sections are **render-conditional on customer_type** — `PfIdentitySection` shows only when type is individual; `PjCompanySection` only for business. Same split in `documente/` for cards.

### 4.6 Entry points wiring

```
/clienti/nou                          /clienti/:id/editare
   |                                      |
CustomerFormPage                       CustomerEditPage
   |                                      |
   | useCustomerForm({                    | fetch customer via useCustomers({ customerId })
   |   customer: null,                    | useCustomerForm({
   |   onSubmit: addCustomer,             |   customer,
   |   isEditMode: false,                 |   onSubmit: updateCustomer,
   |   ...                                |   isEditMode: true,
   | })                                   |   ...
   |                                      | })
   |                                      |
   +---------> <CustomerFormProvider value={…}> <---------+
                 <CustomerFormErrorBoundary>
                   <NavigateToCustomerProvider>
                     <Form form={…}>
                       <CustomerFormShell>
                         <CustomerFormContent>
                           <Tabs>
                             <TabsContent value="contact"><ContactTab /></TabsContent>
                             <TabsContent value="documente"><DocumenteTab /></TabsContent>
                             <TabsContent value="marketing"><MarketingTab /></TabsContent>
                           </Tabs>
                         </CustomerFormContent>
                       </CustomerFormShell>
                     </Form>
                   </NavigateToCustomerProvider>
                 </CustomerFormErrorBoundary>
               </CustomerFormProvider>
```

**Differences between add and edit:**
- Add mode has a **type pre-step** (`typeStep === 'select'`) — user picks individual/business before seeing the form
- Add mode (business only) has **CUI lookup** — optional ANAF RPC to auto-populate company fields
- Edit mode skips both steps — goes straight to `typeStep === 'form'` + `cuiPhase === 'form'`

### 4.7 Draft / dirty tracking

- **No localStorage persistence.** Draft state lives only in RHF's in-memory `formState`.
- **Unsaved-changes gate:** `handleOpenChange` checks `form.formState.isDirty`; if true, shows `showCloseConfirm` dialog. User must confirm discard before navigation.
- **Duplicate gate:** on submit, `useCustomerDuplicates` calls the `find_duplicate_customers` RPC. If matches are found, submission is paused, `showDuplicateConfirm` opens, and `duplicateResolveRef.current` resolves with `'continue' | 'cancel' | <customerId>`. Selecting an existing ID triggers navigation via `onNavigateToDuplicate`.

---

## 5. Shared Cross-Surface — Hooks

All exported from `src/hooks/useCustomers.ts` (single file, 4 hooks):

### 5.1 `useCustomers(filters?)` — flat list + single fetch

```ts
const useCustomers = (filters: CustomersFilters = {}) => {
  // ...
  return {
    customers: Customer[],       // flat array, client-side search, diacritic-insensitive
    isLoading: boolean,
    error: Error | null,
    refetch: () => void,
    // Mutations shared via useCustomerMutations:
    addCustomer,
    updateCustomer,
    deleteCustomer,
    isAdding, isUpdating, isDeleting,
  };
};
```

- **Query key:** `[...queryKeys.customers, dealershipId, filters]`
- **Cache:** flat `Customer[]`
- **Stale time:** 5 minutes
- **Search:** client-side, diacritic-insensitive (NFD normalize)
- **Filters applied server-side:** customerType, leadStatus[], leadSource[], customerId
- **Used by:** CustomerDetailsPage (passed `{ customerId: id }` to fetch a single customer)

### 5.2 `useCustomersPaginated(filters?)` — server-paginated with keyset

```ts
interface UseCustomersPaginatedResult extends ServerPaginatedResult<Customer> {
  updateCustomer, deleteCustomer, isUpdating, isDeleting;
}

const useCustomersPaginated = (filters: CustomersFilters = {}): UseCustomersPaginatedResult;
```

- **Underlying:** `useServerPaginatedQuery<Customer>` (generic, shared) — keyset pagination, server-side search via `search_vector` column, soft-delete aware
- **Page size:** 25
- **Query key prefix:** `queryKeys.customers`
- **Cache shape:** `InfiniteData<PageShape>` where `PageShape = { rows: Customer[], hasMore, cursor, totalCount }`
- **Used by:** (reserved for views that need server-side pagination — when cloning to cars/sales, use this)

⚠️ **`useCustomers` and `useCustomersPaginated` store data in DIFFERENT cache shapes.** Mutations must handle both — see §6.

### 5.3 `useCustomerSearch(term, { enabled? })` — combobox search

```ts
const useCustomerSearch = (term: string, options?: { enabled?: boolean }) => {
  // ...
  return useQuery<Customer[]>({ ... });  // limit 30
};
```

Lightweight search for comboboxes/pickers — fetches max 30 matches via server-side `*_search` generated columns + pg_trgm GIN indexes. Pair with `useCustomerById` to resolve the selected label when it isn't in the current search page.

### 5.4 `useCustomerById(id?)` — single fetch

```ts
const useCustomerById = (id?: string) => ({
  customer: Customer | null,
  isLoading, error, isError,
});
```

Gated by `enabled`. Used in comboboxes to resolve a selected customer's label.

---

## 6. Shared Cross-Surface — Mutations (`src/hooks/useCustomerMutations.ts`)

```ts
const useCustomerMutations = (dealershipId: string | undefined) => ({
  addCustomer, isAdding,
  updateCustomer, isUpdating,
  deleteCustomer, isDeleting,  // soft delete
});
```

### 6.1 Dual-cache pattern — **CRITICAL when cloning**

Both `useCustomers` (flat) and `useCustomersPaginated` (infinite) hold customer data, but in **different cache shapes**. Every mutation must update **both** or lists get out of sync.

```ts
// Flat cache shape
queryClient.setQueriesData<Customer[]>(
  { queryKey: [...queryKeys.customers, dealershipId] },
  (old) => {
    if (!Array.isArray(old)) return old;
    return [data, ...old.filter(c => c.id !== data.id)];
  }
);

// Paginated cache shape
queryClient.setQueriesData<InfiniteData<PageShape>>(
  { queryKey: [...queryKeys.customers, 'paginated', dealershipId] },
  (old) => {
    if (!isInfinitePages(old)) return old;
    // … splice into pages[].rows
  }
);
```

The `isInfinitePages` guard differentiates the two:

```ts
function isInfinitePages(value: unknown): value is InfiniteData<PageShape> {
  if (!value || typeof value !== 'object') return false;
  const v = value as { pages?: unknown; pageParams?: unknown };
  if (!Array.isArray(v.pages) || !Array.isArray(v.pageParams)) return false;
  if (v.pages.length === 0) return true;
  const first = v.pages[0] as { rows?: unknown } | null;
  return !!first && Array.isArray(first.rows);
}
```

**Consumers must NEVER duplicate mutation logic locally.** Always use `useCustomerMutations` via `useCustomers` / `useCustomersPaginated`. Rollback on error uses snapshots captured in `onMutate`.

### 6.2 `logActivity` must run BEFORE `invalidateQueries` — ordering is load-bearing

In every mutation's `onSuccess`, the sequence is:

```ts
onSuccess: async (order, variables) => {
  // 1. Optimistic splice into caches (if needed)
  // 2. Write the activity log row FIRST
  if (profile) {
    await logActivity({
      actionType: 'service_updated',
      entityType: 'service_orders',
      entityId: variables.id,
      // ...
      description: `Comandă service actualizată: ${order.order_number}`,
    });
  }
  // 3. THEN invalidate the relevant caches (which triggers refetch)
  await invalidateRelated(order.customer_id, order.car_id, variables.id);
},
```

**Why the order matters.** `invalidateRelated` invalidates the Activity tab's query (`['service-activity-log', orderId]` / `['customer-activity-log', customerId]` / etc.). That triggers an immediate refetch. If `logActivity` runs AFTER `invalidate`, the refetch races the insert: the tab refreshes with the OLD rows (no new entry), and the user sees the Activity tab "lag" by 200–500ms until the next invalidation cycle catches up. Rearranging to `logActivity → invalidate` guarantees the refetch reads the row the user just triggered.

**Anti-pattern** (what to NOT do):
```ts
await invalidateRelated(...);   // ❌ refetch fires without the new row
await logActivity(...);         // row written after refetch completed
```

**Precedent**: Service mutations 2026-04-15 — status updates needed a manual page refresh to surface on the Activity tab because the ordering was inverted. Fixed in commit `f8ddbde` after review-all audit caught it.

**Applies to**: every `useXxxMutations` hook (Service, Customer, Car, Sale, Deal, Task, Contract, etc.). No exceptions — if you're writing to `activity_log` inside a mutation's `onSuccess`, the write MUST come before any `invalidateQueries` that touches the activity log cache.

**When cloning to another module:** start by copying `useCustomerMutations` structure verbatim, then adjust:
- Table name (`.from('customers')` → `.from('cars')`)
- Type imports (`Customer` → `Car`)
- Query key base (`queryKeys.customers` → `queryKeys.cars`)
- Entity-specific post-mutation side effects (toast messages, activity logger calls)

---

## 7. Shared Cross-Surface — Types, Keys, Constants

### 7.1 Types (`src/hooks/useCustomers.ts`, top of file)

```ts
export type Customer = Database['public']['Tables']['customers']['Row'];
export type CustomerInsert = Database['public']['Tables']['customers']['Insert'];
export type CustomerUpdate = Database['public']['Tables']['customers']['Update'];

export interface CustomersFilters {
  search?: string;
  customerType?: 'individual' | 'business';
  leadStatus?: string[];
  leadSource?: string[];
  customerId?: string;
}
```

Database types are **auto-generated** from Supabase via `gen types` — do not edit by hand. `CustomerFormData` is a separate Zod-inferred type (see §4.2).

### 7.2 Constants (same file)

```ts
export const CUSTOMER_STATUSES = [
  { value: 'nou',            label: 'Nou',            color: 'slate' },
  { value: 'activ',          label: 'Activ',          color: 'blue'  },
  { value: 'client',         label: 'Client',         color: 'green' },
  { value: 'inactiv',        label: 'Inactiv',        color: 'gray'  },
  { value: 'de_recontactat', label: 'De recontactat', color: 'amber' },
  { value: 'refuzat',        label: 'Refuzat',        color: 'red'   },
] as const;

export const LEAD_SOURCES = ['Showroom', 'Online', 'Referral', 'Facebook', 'Instagram', 'OLX', 'Autovit', 'Mobile.de', 'Walk-in', 'Phone', 'Email', 'Altele'] as const;

export const CUSTOMER_CATEGORIES = [
  { value: 'vip', label: 'VIP' },
  { value: 'regular', label: 'Standard' },
  { value: 'wholesale', label: 'En-gros' },
] as const;

export const ROMANIAN_COUNTIES = ['Alba', 'Arad', …]; // all 41
```

UI-level color classes are derived in `src/components/customers/customer-status.ts`:

```ts
export const CUSTOMER_STATUS_OPTIONS: { value, label, triggerClass }[];
export function customerStatusTriggerClass(status: string): string;
export const CUSTOMER_STATUS_DOT_COLORS: Record<string, string>;
```

### 7.3 Query keys (`src/lib/queryKeys.ts`)

```ts
export const queryKeys = {
  customers: ['customers'] as const,                         // base
  customer: (id: string) => ['customer', id] as const,      // single
  customerActivityLog: (customerId?: string) => [...],
  customerNotes: (customerId?: string) => [...],
  customerSales: (customerId: string) => [...],
  customerServiceTotal: (customerId: string) => [...],
  customerCarsUnified: (customerId: string) => [...],
  // … more
};
```

Mutation cache updates use **spread syntax** with `dealershipId` partial matching:

```ts
queryClient.setQueriesData({ queryKey: [...queryKeys.customers, dealershipId] }, …);
// Matches every cache keyed [...queryKeys.customers, dealershipId, <filters>]
// → flat-list caches
```

---

## 8. Architectural Quirks & Cloning Notes

### 8.1 Customer detail KPIs are **custom**, not config-driven

- **Customer** uses `kpiSlot={<CustomerDetailKPIs ... />}` — a bespoke component with contract-readiness bar, TD conversion rate, unpaid totals, days-since-contact, etc.
- **Service / Test Drive / Sales / Contracts / Invoices** (Phase 2 clones) use `kpiConfigs={{ [tabId]: KPICardConfig[] }}` — data-agnostic.
- When cloning: if KPIs are simple `{ icon, label, value, trend }`, **use `kpiConfigs`**. Only fall back to `kpiSlot` when you need bespoke logic (bars, warning states, conditional rendering).
- **Possible Phase 3 refactor:** align Customer with config-driven KPIs for consistency.

### 8.2 Customer list uses `useCustomers` (flat), not `useCustomersPaginated`

Currently `CustomersIndex` fetches via `useCustomers` (flat array + client-side pagination on the first 20). `useCustomersPaginated` exists but isn't wired into the index yet — likely reserved for scaling past ~1000 rows.

**When cloning for a module with high row counts (Cars, Sales), prefer `useXxxPaginated`.** Read the mutation helper in `useCustomerMutations` as the template for handling both cache shapes.

### 8.3 Soft-delete only

`deleteCustomer` writes `deleted_at` to the `customers` row. Hard-delete is not exposed in UI (fiscal retention: 10 years per Romanian fiscal code, see GDPR notice at top of `useCustomers.ts`). All queries filter `.is('deleted_at', null)`. Clones should use the same pattern.

### 8.4 CUI lookup is add-mode only (business)

`useCuiLookup` fires only when `customer_type === 'business'` AND `cuiPhase === 'cui'` AND mode is add. Edit mode skips the pre-step entirely. If cloning to a module with similar lookup-before-form flow (e.g., cars VIN lookup), copy this pattern.

### 8.5 Form context split is deliberate

The two-context split (`CustomerFormInstance` stable + `CustomerFormUi` volatile) is **NOT premature optimization** — it's load-bearing. Without the split, every popover toggle re-renders all 30+ form fields. Preserve when cloning.

### 8.6 Section-specific sub-components in form

Form layer 3 deliberately dispatches from `ContactTab` / `DocumenteTab` into many small section files (`PfIdentitySection`, `AddressSection`, etc.) rather than one big component. This lets each section subscribe to only the RHF fields it cares about. Keep this granularity when cloning.

### 8.7 No README inside `src/features/customer-form/` or `src/components/customers/`

This file is the canonical architecture reference. When `CUSTOMER-ARCHITECTURE.md` diverges from reality, **fix the code or fix this file** — don't let them drift.

---

## 9. Cloning Checklist — Template for New Module (e.g., Cars)

Use this as a literal copy-paste checklist when cloning.

### Routes
- [ ] Add routes in `src/App.tsx`: `/masini`, `/masini/nou`, `/masini/:id`, `/masini/:id/editare`
- [ ] Wrap in `Suspense` + `ErrorBoundary` (match Customer's setup)
- [ ] Use Romanian route names

### Shared primitives
- [ ] Create `src/hooks/useCars.ts` with: `useCars`, `useCarsPaginated`, `useCarSearch`, `useCarById`
- [ ] Create `src/hooks/useCarMutations.ts` — **copy `useCustomerMutations` structure exactly**, including `isInfinitePages` guard and dual-cache handling
- [ ] Create `src/hooks/useCarBatchOps.ts` if module needs batch delete/status change
- [ ] Add `queryKeys.cars` to `src/lib/queryKeys.ts`
- [ ] Export types `Car`, `CarInsert`, `CarUpdate`, `CarsFilters` from `useCars.ts`
- [ ] Export constants `CAR_STATUSES`, source/category lists

### List surface
- [ ] Create `src/pages/cars/CarsIndex.tsx` (orchestrator)
- [ ] Create `src/components/cars/CarsKpiCards.tsx` — self-fetches counts via useQuery
- [ ] Create `src/components/cars/CarsFilters.tsx` — same structure as `CustomersFilters`
- [ ] Create `src/components/cars/CarsList.tsx` — wrapper for pagination + mobile/desktop switch
- [ ] Create `src/components/cars/CarsDesktopTable.tsx` — table with colgroup, sticky header, zebra, batch
- [ ] Create `src/components/cars/CarsMobileCards.tsx`
- [ ] Create `src/components/cars/CarsBatchBar.tsx`
- [ ] Create `src/components/cars/CarActionsDropdown.tsx` — **preserve closing block ordering** (Detalii/Editează/Schimbă status/Șterge)
- [ ] Create `src/components/cars/CarStatusBadge.tsx`, `CarTypeBadge.tsx`, `car-status.ts`

### Detail surface
- [ ] Create `src/pages/cars/CarDetailsPage.tsx` — use `DetailPageLayout` + `DetailPageHeader` from `@/components/detail-pages`
- [ ] Define `VALID_TABS` constant + tab content components in `src/components/cars/*Tab.tsx`
- [ ] Create `src/hooks/useCarDetailsStats.ts` — pure computation, no queries
- [ ] Create `src/pages/cars/useCarDetailPageHeader.tsx` — returns `{ sidebarSections, statusOptions, secondaryActions, extraControls, headerIdentity }`
- [ ] Prefer `kpiConfigs` over `kpiSlot` (simple KPIs) — see §8.1
- [ ] Render dialogs as siblings of `DetailPageLayout`

### Form surface
- [ ] Create `src/pages/cars/CarFormPage.tsx`, `CarEditPage.tsx`
- [ ] Create `src/hooks/useCarForm.ts` — orchestrator
- [ ] Create `src/features/car-form/` with 3-layer structure:
  - [ ] `schema.ts` — Zod + types + `superRefine` for conditional validation
  - [ ] `context/CarFormContext.tsx` — **split into Instance + Ui contexts** (don't skip this)
  - [ ] `hooks/` — `useCarFormState`, `useCarFormTabs`, `useCarFormSubmit`, domain-specific lookups
  - [ ] `components/` — tab roots + section files (one section per logical group)
  - [ ] `mappers/` — `carToFormValues.ts`, `formValuesToInsert.ts`, `emptyValues.ts` + unit tests

### UI values
- [ ] Follow `DESIGN-SYSTEM.md` strictly. Do NOT invent new values. Especially §2.1 (list page), §3.2 (action dropdown), §3.6 (bulk selection), §8 (filters), §9 (KPI cards).

### Validation
- [ ] Run `npx tsc --noEmit` — zero errors
- [ ] Run `npx vitest run` — all green
- [ ] Test dual-cache mutations (mutation on a row visible in a paginated cache AND a filtered flat cache should update both)
- [ ] Test select-all on current page only (not all pages)
- [ ] Browser verify on `http://localhost:8080/masini` — zero console errors

---

## 10. Cross-References

- **UI values (Tailwind, spacing, colors):** `DESIGN-SYSTEM.md`
- **Detail-page architecture spec (generic L-frame):** `docs/superpowers/specs/2026-04-04-detail-page-cloning-design.md`
- **Phase 2 clone plan:** `docs/superpowers/plans/2026-04-05-phase2-detail-pages.md`
- **Post-clone implementation reports:** `docs/superpowers/reports/t1-service-report.md` through `t6-invoices-report.md`
- **DB conventions (customer_type values, shadow columns, RLS):** `reference_patterns.md` in memory
- **Project rules (Romanian UI, Biome, Supabase, done criteria):** `CLAUDE.md`

---

**Last updated:** 2026-04-15. Keep in sync with code. When a file listed here is renamed/moved, update this reference **first**, then refactor.
