# Vânzări · Documente · Facturi — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Redesign the Vânzări, Documente, and Facturi tabs on the customer detail page with gradient card UI, contextual KPIs, deal pipeline stages, sidebar regrouping, and lead status automation.

**Architecture:** Three new tab components (SalesTab, DocumentsTab, InvoicesTab) following the gradient card pattern from TasksTab/NotesTab. A new CustomerDetailKPIs component swaps KPI cards based on active tab using a declarative Record config. Sidebar regrouped into 4 collapsible sections. Deal pipeline extended with 4 pre-decision stages. Lead status decoupled from deal stage with forward-only automation.

**Tech Stack:** React 18, Supabase (PostgREST + migrations), TailwindCSS, shadcn/ui, TanStack Query, TypeScript, Biome

**Spec:** `docs/superpowers/specs/2026-03-28-vanzari-documente-facturi-design.md`

---

## File Structure

### New files:
- `src/components/customers/SalesTab.tsx` — Vânzări tab with deal list, gradient card
- `src/components/customers/DocumentsTab.tsx` — Documente tab with grouped docs + upload
- `src/components/customers/InvoicesTab.tsx` — Facturi tab with invoice list, ANAF status
- `src/components/customers/CustomerDetailKPIs.tsx` — Contextual KPI cards per active tab
- `supabase/migrations/2026032810000_extend_sale_stages.sql` — Add new deal stages + lost_reason

### Modified files:
- `src/pages/customers/CustomerDetailsPage.tsx` — Sidebar regrouping, tab swap, KPI swap
- `src/hooks/useSales.ts` — Extend SALE_STATUSES with new stages, add customer-filtered hook
- `src/components/sales/SaleStatusBadge.tsx` — Add new stage badges
- `src/integrations/supabase/types.ts` — Update sale_status enum

### Existing files (reference only, no changes):
- `src/components/customers/TasksTab.tsx` — Pattern reference for gradient card
- `src/components/customers/NotesTab.tsx` — Pattern reference
- `src/hooks/useContracts.ts` — Used by DocumentsTab
- `src/hooks/useInvoices.ts` — Used by InvoicesTab

---

## Phase 1 — Core

### Task 1: Extend deal pipeline stages (DB migration)

**Files:**
- Create: `supabase/migrations/20260328100001_extend_sale_stages.sql`
- Modify: `src/integrations/supabase/types.ts`
- Modify: `src/hooks/useSales.ts`
- Modify: `src/components/sales/SaleStatusBadge.tsx`

- [ ] **Step 1: Write migration file**

```sql
-- Add new pre-decision stages to sale_status enum
-- and add lost_reason fields to sales table

-- Add new enum values (PostgreSQL allows adding to enums)
ALTER TYPE sale_status ADD VALUE IF NOT EXISTS 'prospect' BEFORE 'waiting_payment';
ALTER TYPE sale_status ADD VALUE IF NOT EXISTS 'calificat' BEFORE 'waiting_payment';
ALTER TYPE sale_status ADD VALUE IF NOT EXISTS 'oferta' BEFORE 'waiting_payment';
ALTER TYPE sale_status ADD VALUE IF NOT EXISTS 'negociere' BEFORE 'waiting_payment';

-- Rename existing statuses to match new pipeline
-- waiting_payment -> castigat, but we can't rename enum values in PG
-- Instead, we add new values and keep old ones for backward compat
ALTER TYPE sale_status ADD VALUE IF NOT EXISTS 'castigat' BEFORE 'waiting_payment';
ALTER TYPE sale_status ADD VALUE IF NOT EXISTS 'pregatire_livrare' BEFORE 'waiting_payment';
ALTER TYPE sale_status ADD VALUE IF NOT EXISTS 'livrat' BEFORE 'waiting_payment';
ALTER TYPE sale_status ADD VALUE IF NOT EXISTS 'pierdut' BEFORE 'waiting_payment';

-- Add lost_reason fields
ALTER TABLE sales ADD COLUMN IF NOT EXISTS lost_reason TEXT;
ALTER TABLE sales ADD COLUMN IF NOT EXISTS lost_reason_detail TEXT;

-- Add constraint: lost_reason required when status = pierdut
ALTER TABLE sales ADD CONSTRAINT sales_lost_reason_required
  CHECK (
    status != 'pierdut' OR lost_reason IS NOT NULL
  );

-- Add deal probability column (configurable per stage)
ALTER TABLE sales ADD COLUMN IF NOT EXISTS deal_probability INTEGER DEFAULT 0;

-- Comment explaining the status mapping
COMMENT ON COLUMN sales.status IS 'Deal pipeline stages. Legacy values (waiting_payment, preparation, documents, ready, delivered, cancelled) are still valid but new deals should use: prospect, calificat, oferta, negociere, castigat, pregatire_livrare, livrat, pierdut';
```

- [ ] **Step 2: Update TypeScript types**

In `src/integrations/supabase/types.ts`, find the `sale_status` type and extend it. Run `npx supabase gen types typescript --project-id rlimecnytanppzmgbtlp > src/integrations/supabase/types.ts` or manually add the new values.

- [ ] **Step 3: Update SALE_STATUSES in useSales.ts**

Add new stages before existing ones in the `SALE_STATUSES` array:

```typescript
export const SALE_STATUSES = [
  // New pre-decision stages
  {
    value: 'prospect',
    label: 'Prospect',
    color: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-950 dark:text-slate-300 dark:border-slate-800',
    probability: 10,
  },
  {
    value: 'calificat',
    label: 'Calificat',
    color: 'bg-indigo-100 text-indigo-700 border-indigo-200 dark:bg-indigo-950 dark:text-indigo-300 dark:border-indigo-800',
    probability: 25,
  },
  {
    value: 'oferta',
    label: 'Ofertă',
    color: 'bg-yellow-100 text-yellow-700 border-yellow-200 dark:bg-yellow-950 dark:text-yellow-300 dark:border-yellow-800',
    probability: 50,
  },
  {
    value: 'negociere',
    label: 'Negociere',
    color: 'bg-orange-100 text-orange-700 border-orange-200 dark:bg-orange-950 dark:text-orange-300 dark:border-orange-800',
    probability: 75,
  },
  {
    value: 'castigat',
    label: 'Câștigat',
    color: 'bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-800',
    probability: 90,
  },
  {
    value: 'pregatire_livrare',
    label: 'Pregătire livrare',
    color: 'bg-teal-100 text-teal-700 border-teal-200 dark:bg-teal-950 dark:text-teal-300 dark:border-teal-800',
    probability: 95,
  },
  {
    value: 'livrat',
    label: 'Livrat',
    color: 'bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800',
    probability: 100,
  },
  {
    value: 'pierdut',
    label: 'Pierdut',
    color: 'bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800',
    probability: 0,
  },
  // Legacy statuses (kept for backward compat with existing data)
  {
    value: 'waiting_payment',
    label: 'Așteptare plată',
    color: 'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800',
    probability: 90,
  },
  {
    value: 'preparation',
    label: 'Pregătire',
    color: 'bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800',
    probability: 95,
  },
  {
    value: 'documents',
    label: 'Documente',
    color: 'bg-purple-100 text-purple-700 border-purple-200 dark:bg-purple-950 dark:text-purple-300 dark:border-purple-800',
    probability: 95,
  },
  {
    value: 'ready',
    label: 'Gata de livrare',
    color: 'bg-cyan-100 text-cyan-700 border-cyan-200 dark:bg-cyan-950 dark:text-cyan-300 dark:border-cyan-800',
    probability: 95,
  },
  {
    value: 'delivered',
    label: 'Livrat',
    color: 'bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800',
    probability: 100,
  },
  {
    value: 'cancelled',
    label: 'Anulat',
    color: 'bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800',
    probability: 0,
  },
] as const;

// Lost reason enum
export const LOST_REASONS = [
  { value: 'pret', label: 'Preț prea mare' },
  { value: 'finantare_refuzata', label: 'Finanțare refuzată' },
  { value: 'concurenta', label: 'A ales concurența' },
  { value: 'amanat', label: 'A amânat achiziția' },
  { value: 'indisponibil', label: 'Vehicul indisponibil' },
  { value: 'alt_motiv', label: 'Alt motiv' },
] as const;
```

- [ ] **Step 4: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: zero errors

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/20260328100001_extend_sale_stages.sql src/hooks/useSales.ts src/integrations/supabase/types.ts src/components/sales/SaleStatusBadge.tsx
git commit -m "feat: extend deal pipeline with pre-decision stages + lost reason"
```

---

### Task 2: Create CustomerDetailKPIs component

**Files:**
- Create: `src/components/customers/CustomerDetailKPIs.tsx`
- Modify: `src/pages/customers/CustomerDetailsPage.tsx` (replace inline KPI cards)

- [ ] **Step 1: Create CustomerDetailKPIs.tsx**

```typescript
import type { LucideIcon } from 'lucide-react';
import {
  ClipboardList,
  CreditCard,
  Phone,
  TrendingUp,
  Receipt,
  CheckCircle,
  Clock,
  AlertTriangle,
  Target,
  BarChart3,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';

interface KpiCardConfig {
  label: string;
  icon: LucideIcon;
  iconColor: string;
  iconBg: string;
  value: string | number;
  onClick?: () => void;
}

interface CustomerDetailKPIsProps {
  activeTab: string;
  // Default KPI data
  daysSinceContact: number | null;
  openTasksCount: number;
  activeDealsCount: number;
  totalUnpaid: number;
  // Sales KPI data
  pipelineValue?: number;
  wonDealsCount?: number;
  conversionRate?: number;
  // Tasks KPI data
  inProgressCount?: number;
  completedCount?: number;
  overdueCount?: number;
  // Facturi KPI data
  totalInvoiced?: number;
  totalPaid?: number;
  totalOutstanding?: number;
  anafPending?: number;
  // Callbacks
  changeTab: (tab: string) => void;
  filterSales?: (filter: string) => void;
  filterTasks?: (filter: string) => void;
  filterInvoices?: (filter: string) => void;
}

function formatCurrency(value: number): string {
  return new Intl.NumberFormat('ro-RO', {
    style: 'currency',
    currency: 'RON',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value);
}

function formatDays(days: number | null): string {
  if (days === null) return '—';
  if (days === 0) return 'Azi';
  return `${days} zile`;
}

function formatPercent(value: number | undefined): string {
  if (value === undefined) return '—';
  return `${Math.round(value)}%`;
}

export function CustomerDetailKPIs(props: CustomerDetailKPIsProps) {
  const {
    activeTab,
    daysSinceContact,
    openTasksCount,
    activeDealsCount,
    totalUnpaid,
    pipelineValue = 0,
    wonDealsCount = 0,
    conversionRate,
    inProgressCount = 0,
    completedCount = 0,
    overdueCount = 0,
    totalInvoiced = 0,
    totalPaid = 0,
    totalOutstanding = 0,
    anafPending = 0,
    changeTab,
    filterSales,
    filterTasks,
    filterInvoices,
  } = props;

  const configs: Record<string, KpiCardConfig[]> = {
    default: [
      {
        label: 'Ultimul Contact',
        icon: Phone,
        iconColor: 'text-blue-600',
        iconBg: 'bg-blue-100 dark:bg-blue-950',
        value: formatDays(daysSinceContact),
        onClick: () => changeTab('communication'),
      },
      {
        label: 'Sarcini Deschise',
        icon: ClipboardList,
        iconColor: 'text-rose-600',
        iconBg: 'bg-rose-100 dark:bg-rose-950',
        value: openTasksCount,
        onClick: () => changeTab('tasks'),
      },
      {
        label: 'Deal-uri Active',
        icon: TrendingUp,
        iconColor: 'text-emerald-600',
        iconBg: 'bg-emerald-100 dark:bg-emerald-950',
        value: activeDealsCount,
        onClick: () => changeTab('sales'),
      },
      {
        label: 'Restant',
        icon: CreditCard,
        iconColor: 'text-amber-600',
        iconBg: 'bg-amber-100 dark:bg-amber-950',
        value: totalUnpaid > 0 ? formatCurrency(totalUnpaid) : '—',
        onClick: () => changeTab('facturi'),
      },
    ],
    sales: [
      {
        label: 'Pipeline activ',
        icon: TrendingUp,
        iconColor: 'text-blue-600',
        iconBg: 'bg-blue-100 dark:bg-blue-950',
        value: formatCurrency(pipelineValue),
        onClick: () => filterSales?.('active'),
      },
      {
        label: 'Deal-uri active',
        icon: Target,
        iconColor: 'text-emerald-600',
        iconBg: 'bg-emerald-100 dark:bg-emerald-950',
        value: activeDealsCount,
        onClick: () => filterSales?.('active'),
      },
      {
        label: 'Câștigate',
        icon: CheckCircle,
        iconColor: 'text-green-600',
        iconBg: 'bg-green-100 dark:bg-green-950',
        value: wonDealsCount,
        onClick: () => filterSales?.('won'),
      },
      {
        label: 'Conversie',
        icon: BarChart3,
        iconColor: 'text-purple-600',
        iconBg: 'bg-purple-100 dark:bg-purple-950',
        value: formatPercent(conversionRate),
      },
    ],
    tasks: [
      {
        label: 'Deschise',
        icon: Clock,
        iconColor: 'text-blue-600',
        iconBg: 'bg-blue-100 dark:bg-blue-950',
        value: openTasksCount,
        onClick: () => filterTasks?.('open'),
      },
      {
        label: 'În progres',
        icon: TrendingUp,
        iconColor: 'text-amber-600',
        iconBg: 'bg-amber-100 dark:bg-amber-950',
        value: inProgressCount,
        onClick: () => filterTasks?.('in_progress'),
      },
      {
        label: 'Finalizate',
        icon: CheckCircle,
        iconColor: 'text-green-600',
        iconBg: 'bg-green-100 dark:bg-green-950',
        value: completedCount,
        onClick: () => filterTasks?.('completed'),
      },
      {
        label: 'Expirate',
        icon: AlertTriangle,
        iconColor: 'text-red-600',
        iconBg: 'bg-red-100 dark:bg-red-950',
        value: overdueCount,
        onClick: () => filterTasks?.('overdue'),
      },
    ],
    facturi: [
      {
        label: 'Total facturat',
        icon: Receipt,
        iconColor: 'text-blue-600',
        iconBg: 'bg-blue-100 dark:bg-blue-950',
        value: formatCurrency(totalInvoiced),
      },
      {
        label: 'Plătit',
        icon: CheckCircle,
        iconColor: 'text-green-600',
        iconBg: 'bg-green-100 dark:bg-green-950',
        value: formatCurrency(totalPaid),
        onClick: () => filterInvoices?.('paid'),
      },
      {
        label: 'Restant',
        icon: AlertTriangle,
        iconColor: 'text-red-600',
        iconBg: 'bg-red-100 dark:bg-red-950',
        value: totalOutstanding > 0 ? formatCurrency(totalOutstanding) : '—',
        onClick: () => filterInvoices?.('unpaid'),
      },
      {
        label: 'ANAF pending',
        icon: Clock,
        iconColor: 'text-amber-600',
        iconBg: 'bg-amber-100 dark:bg-amber-950',
        value: anafPending,
        onClick: () => filterInvoices?.('anaf_pending'),
      },
    ],
  };

  const kpis = configs[activeTab] ?? configs.default;

  return (
    <div className="grid gap-3 grid-cols-2 sm:grid-cols-4 px-4 pt-5 mb-5">
      {kpis.map((kpi) => (
        <Card
          key={kpi.label}
          className={kpi.onClick ? 'cursor-pointer hover:shadow-md transition-shadow' : ''}
          onClick={kpi.onClick}
        >
          <CardContent className="pt-4 pb-4 px-4">
            <div className="flex items-center gap-3">
              <div className={`rounded-md p-2 ${kpi.iconBg}`}>
                <kpi.icon className={`h-5 w-5 ${kpi.iconColor}`} />
              </div>
              <div>
                <p className="text-base font-bold leading-tight tabular-nums">
                  {kpi.value}
                </p>
                <p className="text-xs text-muted-foreground leading-tight">
                  {kpi.label}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
```

- [ ] **Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`

- [ ] **Step 3: Commit**

```bash
git add src/components/customers/CustomerDetailKPIs.tsx
git commit -m "feat: add CustomerDetailKPIs component with contextual config per tab"
```

---

### Task 3: Regroup sidebar into 4 collapsible sections

**Files:**
- Modify: `src/pages/customers/CustomerDetailsPage.tsx`

- [ ] **Step 1: Reorganize sidebar nav items into 4 sections**

Replace the current sidebar nav section in `CustomerDetailsPage.tsx` with the new 4-section layout. The sidebar already has collapsible sections with localStorage persistence via `NAV_STORAGE_KEY` and `toggleSection()`. Reorganize the tab items into these groups:

```typescript
const SIDEBAR_SECTIONS = [
  {
    key: 'general',
    label: 'General',
    tabs: [
      { id: 'info', label: 'Info', icon: User },
      { id: 'notes', label: 'Note', icon: MessageSquare, countKey: 'notes' },
      { id: 'activity', label: 'Activitate', icon: Activity },
    ],
  },
  {
    key: 'vanzari',
    label: 'Vânzări',
    tabs: [
      { id: 'sales', label: 'Vânzări', icon: TrendingUp, countKey: 'sales' },
      { id: 'contracts', label: 'Documente', icon: FileText, countKey: 'contracts' },
      { id: 'facturi', label: 'Facturi', icon: Receipt, countKey: 'invoices' },
    ],
  },
  {
    key: 'interactiuni',
    label: 'Interacțiuni',
    tabs: [
      { id: 'communication', label: 'Comunicare', icon: Phone, countKey: 'communication' },
      { id: 'tasks', label: 'Sarcini', icon: ClipboardList, countKey: 'tasks' },
      { id: 'testdrives', label: 'Test Drive', icon: Car, countKey: 'testdrives' },
    ],
  },
  {
    key: 'inventar',
    label: 'Inventar',
    tabs: [
      { id: 'masini', label: 'Mașini', icon: CarFront, countKey: 'cars' },
      { id: 'reserved', label: 'Rezervări', icon: Lock, countKey: 'reservations' },
    ],
  },
] as const;
```

Render using the existing collapsible section pattern (already in the codebase): `toggleSection()`, `collapsedSections`, `grid-rows-[0fr]` / `grid-rows-[1fr]`.

Remove `service` tab from sidebar (not linked to customer per spec).

- [ ] **Step 2: Update validTabs array**

Remove `'service'` from the `validTabs` array. Keep all other tab values.

- [ ] **Step 3: Replace inline KPI cards with CustomerDetailKPIs**

Replace the inline KPI `<Card>` blocks (lines ~1031-1119) with:

```typescript
<CustomerDetailKPIs
  activeTab={activeTab}
  daysSinceContact={daysSinceContact}
  openTasksCount={openTasks.length}
  activeDealsCount={customerSales.filter(s => !['delivered', 'cancelled', 'livrat', 'pierdut'].includes(s.status)).length}
  totalUnpaid={totalUnpaid}
  pipelineValue={customerSales
    .filter(s => !['delivered', 'cancelled', 'livrat', 'pierdut'].includes(s.status))
    .reduce((sum, s) => sum + (s.sale_price || 0), 0)}
  wonDealsCount={customerSales.filter(s => ['delivered', 'livrat', 'castigat', 'waiting_payment', 'preparation', 'documents', 'ready'].includes(s.status)).length}
  conversionRate={customerSales.length > 0
    ? (customerSales.filter(s => ['delivered', 'livrat'].includes(s.status)).length / customerSales.length) * 100
    : undefined}
  totalInvoiced={customerInvoices.reduce((sum, inv) => sum + (inv.total_with_vat || 0), 0)}
  totalPaid={customerInvoices.filter(i => i.anaf_status === 'accepted').reduce((sum, inv) => sum + (inv.total_with_vat || 0), 0)}
  totalOutstanding={totalUnpaid}
  anafPending={customerInvoices.filter(i => ['draft', 'xml_generated', 'sent'].includes(i.anaf_status || '')).length}
  changeTab={changeTab}
/>
```

- [ ] **Step 4: Verify TypeScript compiles and test in browser**

Run: `npx tsc --noEmit`
Open browser: verify sidebar sections collapse/expand, KPIs swap per tab.

- [ ] **Step 5: Commit**

```bash
git add src/pages/customers/CustomerDetailsPage.tsx
git commit -m "refactor: regroup sidebar into 4 collapsible sections + contextual KPIs"
```

---

### Task 4: Create SalesTab component

**Files:**
- Create: `src/components/customers/SalesTab.tsx`
- Modify: `src/pages/customers/CustomerDetailsPage.tsx` (swap inline sales content)

- [ ] **Step 1: Create SalesTab.tsx**

Follow the gradient card pattern from TasksTab. Component receives `customerId` and `enabled` props. Uses `useSales({ customerId })` to fetch deals. Renders:
- Gradient card wrapper
- Header: TrendingUp icon + "Vânzări" + counter badge + "+ Deal nou" button
- Deal list entries: car info, VIN, agent, stage badge, financial badge, price
- Lost deals at opacity-60
- Click navigates to `/sales/{id}`
- "+ Deal nou" navigates to `/sales/new?customerId={id}`

Key patterns to follow from TasksTab:
- `rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5`
- Header: `flex items-center justify-between mb-4`
- Title: `text-sm font-semibold flex items-center gap-2`
- Counter: `min-w-[18px] h-[18px] flex items-center justify-center rounded-full bg-primary text-primary-foreground text-[11px] font-medium px-1.5`
- Button: `variant="outline" size="xs"`
- Entry: `border border-border/60 hover:border-border hover:shadow-sm transition-all rounded-md p-3 cursor-pointer`

- [ ] **Step 2: Wire into CustomerDetailsPage.tsx**

Replace the inline sales tab content (TabsContent value="sales") with `<SalesTab customerId={customer.id} enabled={activeTab === 'sales'} />`.

- [ ] **Step 3: Verify in browser**

Navigate to customer detail → Vânzări tab. Verify gradient card, deal entries, navigation.

- [ ] **Step 4: Commit**

```bash
git add src/components/customers/SalesTab.tsx src/pages/customers/CustomerDetailsPage.tsx
git commit -m "feat: add SalesTab with gradient card, deal pipeline, stage badges"
```

---

### Task 5: Create DocumentsTab component

**Files:**
- Create: `src/components/customers/DocumentsTab.tsx`
- Modify: `src/pages/customers/CustomerDetailsPage.tsx`

- [ ] **Step 1: Create DocumentsTab.tsx**

Gradient card with grouped documents. Groups:
- Per sale: "Vânzare #127 — Dacia Duster 2025" (collapsible)
- "Alte documente" (collapsible, with upload zone)

Uses `useContracts({ customerId })` for CRM documents grouped by `sale_id`.
Uses a new query for `customer_documents` table (uploaded files) — initially empty until table is created in Phase 2. For now, show the upload zone UI but disable functionality with a "Coming soon" note, OR wire to Supabase Storage directly.

Key features:
- Collapsible groups with ChevronDown icon
- Per-document actions on hover: view (Eye), download (Download), edit (Pencil)
- Upload zone: dashed border, "Trage fișiere aici sau click pentru upload"
- "+ Adaugă document" button → navigates to `/documente/generator?customerId={id}`

- [ ] **Step 2: Wire into CustomerDetailsPage.tsx**

Replace `<CustomerContractsSection>` in the contracts TabsContent with `<DocumentsTab customerId={customer.id} enabled={activeTab === 'contracts'} />`.

- [ ] **Step 3: Verify in browser**

- [ ] **Step 4: Commit**

```bash
git add src/components/customers/DocumentsTab.tsx src/pages/customers/CustomerDetailsPage.tsx
git commit -m "feat: add DocumentsTab with grouped docs per sale + upload zone"
```

---

### Task 6: Create InvoicesTab component

**Files:**
- Create: `src/components/customers/InvoicesTab.tsx`
- Modify: `src/pages/customers/CustomerDetailsPage.tsx`

- [ ] **Step 1: Create InvoicesTab.tsx**

Gradient card with invoice list. Each invoice shows:
- Number (monospace font)
- Type (proformă/avans/finală/storno)
- Car name + "Vânzare #127" link
- Date
- Payment status badge
- ANAF e-Factura status badge
- Amount (bold)
- Click → `/facturi/{id}`

Button "+ Emite factură" → navigates to invoice creation page with `customerId` preset.

Uses `useInvoicesByCustomer(customerId)` (existing hook pattern from CustomerDetailsPage).

- [ ] **Step 2: Wire into CustomerDetailsPage.tsx**

Replace the inline facturi TabsContent with `<InvoicesTab customerId={customer.id} invoices={customerInvoices} enabled={activeTab === 'facturi'} />`.

- [ ] **Step 3: Verify in browser**

- [ ] **Step 4: Commit**

```bash
git add src/components/customers/InvoicesTab.tsx src/pages/customers/CustomerDetailsPage.tsx
git commit -m "feat: add InvoicesTab with gradient card, ANAF status, sale links"
```

---

### Task 7: Lead status forward-only automation (frontend)

**Files:**
- Modify: `src/hooks/useCommunicationLogs.ts` — auto-advance lead on first communication
- Modify: `src/hooks/useSales.ts` — auto-advance lead on deal creation

- [ ] **Step 1: Add lead status advancement logic**

Create a utility function (can live in a shared file or inline):

```typescript
// Lead status priority order (higher index = more advanced)
const LEAD_STATUS_ORDER = ['new', 'contacted', 'interested', 'client', 'loyal_client'];

function shouldAdvanceLead(currentStatus: string, targetStatus: string): boolean {
  const currentIdx = LEAD_STATUS_ORDER.indexOf(currentStatus);
  const targetIdx = LEAD_STATUS_ORDER.indexOf(targetStatus);
  // Only advance, never go backward. Unknown statuses don't advance.
  return targetIdx > currentIdx && currentIdx >= 0 && targetIdx >= 0;
}
```

- [ ] **Step 2: In useCommunicationLogs addLog onSuccess**

After successfully adding a communication log, check if customer lead_status is `new` and advance to `contacted`:

```typescript
onSuccess: () => {
  // ... existing logic
  // Auto-advance lead status: new → contacted
  if (customerLeadStatus === 'new') {
    supabase
      .from('customers')
      .update({ lead_status: 'contacted' })
      .eq('id', customerId)
      .then(() => {
        queryClient.invalidateQueries({ queryKey: ['customer', customerId] });
      });
  }
}
```

- [ ] **Step 3: In useSales create deal onSuccess**

After successfully creating a deal, advance lead to `interested` if currently below:

```typescript
// Auto-advance lead status: new/contacted → interested
if (['new', 'contacted'].includes(customerLeadStatus)) {
  supabase
    .from('customers')
    .update({ lead_status: 'interested' })
    .eq('id', customerId);
}
```

- [ ] **Step 4: Verify TypeScript compiles**

Run: `npx tsc --noEmit`

- [ ] **Step 5: Commit**

```bash
git add src/hooks/useCommunicationLogs.ts src/hooks/useSales.ts
git commit -m "feat: lead status forward-only automation on communication + deal creation"
```

---

### Task 8: Final integration + cleanup

**Files:**
- Modify: `src/pages/customers/CustomerDetailsPage.tsx` — final cleanup
- Run: formatting, type-check, browser verification

- [ ] **Step 1: Remove unused imports and dead code**

Remove old inline sales/contracts/facturi tab content that was replaced by new components. Remove unused imports (CustomerContractsSection if fully replaced, etc.).

- [ ] **Step 2: Format with Biome**

Run: `npx @biomejs/biome format --write src/components/customers/ src/pages/customers/CustomerDetailsPage.tsx`

- [ ] **Step 3: TypeScript check**

Run: `npx tsc --noEmit`
Expected: zero errors

- [ ] **Step 4: Browser verification**

Open http://localhost:8080, navigate to a customer detail page. Verify:
- Sidebar shows 4 collapsible sections
- KPIs swap when switching tabs (sales, facturi, tasks show contextual KPIs)
- Vânzări tab shows gradient card with deal list
- Documente tab shows grouped documents with upload zone
- Facturi tab shows gradient card with invoice list and ANAF badges
- All navigation works (click deal → /sales/:id, click invoice → /facturi/:id)
- No console errors

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "refactor: cleanup CustomerDetailsPage after tab extraction"
```

---

## Phase 2 — Should Add (separate tasks, implement after Phase 1)

### Task 9: deal_stage_history table
- Create migration for `deal_stage_history` table
- Add DB trigger to populate on sales.status change
- Display stage timeline on SaleDetailPage

### Task 10: Invoice numbering series
- Create `invoice_series` table with atomic increment
- Assign number only at finalization (not draft creation)
- PostgreSQL sequence or `SELECT FOR UPDATE`

### Task 11: Credit notes (storno)
- Add `storno` invoice type
- Add `original_invoice_id` FK
- Negative amounts with red badge

### Task 12: Document versioning
- Add `version` and `previous_version_id` to contracts table
- UI for version history on document detail page

### Task 13: customer_documents table + file upload
- Create table for uploaded files (non-contract)
- Supabase Storage integration
- Wire drag & drop upload in DocumentsTab

### Task 14: Admin override with audit trail
- Allow owner/manager to manually change lead status / deal stage
- Log override with reason in activity log

### Task 15: Tab notification badges
- Calculate pending counts per tab (unsigned docs, overdue invoices)
- Show red badges on sidebar tab icons

### Task 16: Backend automations (DB triggers / Edge Functions)
- Move lead status automation to DB triggers
- Auto-generate draft contracts + invoices on deal stage changes
- Idempotent generation keyed by (deal_id, stage, document_type)
- Car status management (reserved/available/sold)

---

## Phase 3 — V2 Deferred (plan separately when needed)

- Ofertă as separate entity
- Trade-in UI
- Deal items/lines
- Configurable pipeline per dealership
- Competitor tracking
- GDPR retention automation
- Materialized views for KPIs
- Email/webhook to accounting
- NPS post-delivery
- Deal expected close date + forecasting
- Automation toggle per dealership
