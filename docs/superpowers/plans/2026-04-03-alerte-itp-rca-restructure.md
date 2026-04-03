# Alerte ITP/RCA Restructure — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild the `/alerte` page to be structurally 1:1 with `/customers` (gold standard), including sold cars with customer join.

**Architecture:** 5 new files (page, 3 components, 1 hook) + 2 modified files (router, query keys, shared hook). Clone CustomersIndex layout exactly: `space-y-5` root → header → KpiCards → Filters → List. Data from `cars` table via `useServerPaginatedQuery` with new `rawOrFilter` support.

**Tech Stack:** React 18, TypeScript, Supabase, TailwindCSS, shadcn/ui, TanStack Query, date-fns

**Spec:** `docs/superpowers/specs/2026-04-03-alerte-itp-rca-restructure-design.md`

---

### Task 1: Add `rawOrFilter` to `useServerPaginatedQuery`

**Files:**
- Modify: `src/hooks/useServerPaginatedQuery.ts`

- [ ] **Step 1: Add `rawOrFilter` to the config interface**

In `src/hooks/useServerPaginatedQuery.ts`, add a new optional field to `ServerPaginatedConfig` at line 60 (before `softDelete`):

```typescript
  /** Raw Supabase `.or()` filter string, applied after standard filters */
  rawOrFilter?: string;
```

- [ ] **Step 2: Add `rawOrFilter` to queryKey**

In the query key construction (line ~164), add `rawOrFilter` so it triggers refetch on change. Update the destructuring at line ~149 to include it:

```typescript
    rawOrFilter,
    softDelete = false,
```

Update the queryKey object at line ~164:

```typescript
    { filters, search: trimmedSearch, sortColumn, sortDirection, pageSize, rawOrFilter },
```

- [ ] **Step 3: Apply `rawOrFilter` in queryFn**

After the server-side filters loop (after line 218, before the search section), add:

```typescript
      // 3b. Apply raw OR filter
      if (rawOrFilter) {
        query = query.or(rawOrFilter);
      }
```

- [ ] **Step 4: Run tsc**

Run: `npx tsc --noEmit`
Expected: zero errors. The new field is optional so no callers break.

---

### Task 2: Add query keys

**Files:**
- Modify: `src/lib/queryKeys.ts`

- [ ] **Step 1: Add alert query keys**

In `src/lib/queryKeys.ts`, add after the `carAlerts` line (line 6):

```typescript
  alerts: ['alerts'] as const,
  alertsKpi: (dealershipId?: string) => ['alerts-kpi', dealershipId] as const,
```

- [ ] **Step 2: Run tsc**

Run: `npx tsc --noEmit`
Expected: zero errors.

---

### Task 3: Create `AlertsIndex` skeleton page + router update

**Files:**
- Create: `src/pages/alerts/AlertsIndex.tsx`
- Modify: `src/App.tsx`

- [ ] **Step 1: Create the skeleton page**

Create `src/pages/alerts/AlertsIndex.tsx`:

```tsx
import { ErrorCard } from '@/components/ui/error-card';

const AlertsIndex = () => {
  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold">Alerte ITP / RCA</h1>
          <p className="text-sm text-muted-foreground">
            Monitorizare documente expirate sau aproape de expirare.
          </p>
        </div>
      </div>

      {/* KPI Cards — Task 5 */}

      {/* Filters — Task 6 */}

      {/* List — Task 7 */}
    </div>
  );
};

export default AlertsIndex;
```

- [ ] **Step 2: Update the router**

In `src/App.tsx`, change the lazy import (line 73):

```typescript
const AlertsIndex = lazy(() => import('./pages/alerts/AlertsIndex'));
```

And update the route (line 252) from:

```tsx
<Route path="/alerte" element={<AlertsPage />} />
```

To:

```tsx
<Route path="/alerte" element={<AlertsIndex />} />
```

Remove the old `AlertsPage` import if it's now unused (line 73). Keep it if other routes reference it.

- [ ] **Step 3: Run tsc**

Run: `npx tsc --noEmit`
Expected: zero errors.

- [ ] **Step 4: Browser verify**

Navigate to `http://localhost:8080/alerte`. Should see the header "Alerte ITP / RCA" with subtitle text. Clean, no errors.

---

### Task 4: Create `useAlertsPaginated` hook

**Files:**
- Create: `src/hooks/useAlertsPaginated.ts`

- [ ] **Step 1: Create the hook file**

Create `src/hooks/useAlertsPaginated.ts`:

```typescript
import { useMemo } from 'react';
import { useAuth } from '@/hooks/useAuth';
import {
  type ServerFilter,
  type ServerPaginatedResult,
  useServerPaginatedQuery,
} from '@/hooks/useServerPaginatedQuery';
import { queryKeys } from '@/lib/queryKeys';

/* ── Types ── */

export interface AlertsFiltersType {
  search?: string;
  documentType?: 'ITP' | 'RCA';
  carStatus?: 'in_stock' | 'sold';
  severity?: 'expired' | 'critical' | 'warning';
}

export interface AlertCarCustomer {
  id: string;
  first_name: string | null;
  last_name: string | null;
  company_name: string | null;
  customer_type: string | null;
}

export interface AlertCar {
  id: string;
  make: string;
  model: string;
  year: number | null;
  stock_number: string | null;
  vin: string | null;
  itp_expiry_date: string | null;
  rca_expiry_date: string | null;
  status: string;
  customer: AlertCarCustomer | null;
}

/* ── Helpers ── */

function buildDateCutoff(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().split('T')[0];
}

function todayString(): string {
  return new Date().toISOString().split('T')[0];
}

/* ── Hook ── */

export function useAlertsPaginated(filters: AlertsFiltersType): ServerPaginatedResult<AlertCar> {
  const { dealershipId } = useAuth();

  const serverFilters = useMemo(() => {
    const f: ServerFilter[] = [];

    // Car status filter
    if (filters.carStatus === 'sold') {
      f.push({ column: 'status', op: 'eq', value: 'sold' });
    } else if (filters.carStatus === 'in_stock') {
      f.push({ column: 'status', op: 'in', value: ['available', 'reserved', 'in_transit', 'in_compliance'] });
    }

    // Document type: narrow to only cars where that specific doc is expiring
    if (filters.documentType === 'ITP') {
      f.push({ column: 'itp_expiry_date', op: 'lte', value: buildDateCutoff(30) });
    } else if (filters.documentType === 'RCA') {
      f.push({ column: 'rca_expiry_date', op: 'lte', value: buildDateCutoff(30) });
    }

    return f;
  }, [filters.carStatus, filters.documentType]);

  // Build the OR filter for "at least one document expiring"
  const rawOrFilter = useMemo(() => {
    // When a specific document type is selected, the serverFilter already handles it
    // Only need OR when showing "all" document types
    if (filters.documentType) return undefined;

    // Severity changes the cutoff date
    let cutoff: string;
    if (filters.severity === 'expired') {
      cutoff = todayString();
    } else if (filters.severity === 'critical') {
      cutoff = buildDateCutoff(7);
    } else {
      cutoff = buildDateCutoff(30);
    }

    return `itp_expiry_date.lte.${cutoff},rca_expiry_date.lte.${cutoff}`;
  }, [filters.documentType, filters.severity]);

  return useServerPaginatedQuery<AlertCar>({
    table: 'cars',
    select: `
      id, make, model, year, stock_number, vin,
      itp_expiry_date, rca_expiry_date,
      status,
      customer:sold_to(id, first_name, last_name, company_name, customer_type)
    `,
    dealershipId,
    filters: serverFilters,
    rawOrFilter,
    search: filters.search,
    searchColumns: ['make', 'model', 'stock_number', 'vin'],
    sortColumn: 'itp_expiry_date',
    sortDirection: 'asc',
    softDelete: true,
    queryKeyPrefix: queryKeys.alerts,
    queryKeyExtra: [filters],
  });
}
```

- [ ] **Step 2: Run tsc**

Run: `npx tsc --noEmit`
Expected: zero errors. The hook doesn't render anything yet, just needs to compile.

---

### Task 5: Create `AlertsKpiCards`

**Files:**
- Create: `src/components/alerts/AlertsKpiCards.tsx`
- Modify: `src/pages/alerts/AlertsIndex.tsx`

- [ ] **Step 1: Create the KPI cards component**

Create `src/components/alerts/AlertsKpiCards.tsx`:

```tsx
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Car, Clock, ShieldAlert, XCircle } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';
import type { AlertsFiltersType } from '@/hooks/useAlertsPaginated';

interface AlertsKpiCardsProps {
  onKpiClick?: (severity: AlertsFiltersType['severity']) => void;
  activeSeverity?: AlertsFiltersType['severity'];
}

export const AlertsKpiCards = ({ onKpiClick, activeSeverity }: AlertsKpiCardsProps) => {
  const { dealershipId } = useAuth();

  const { data: counts } = useQuery({
    queryKey: queryKeys.alertsKpi(dealershipId),
    staleTime: 5 * 60 * 1000,
    enabled: !!dealershipId,
    queryFn: async () => {
      if (!dealershipId) return { total: 0, expired: 0, critical: 0, warning: 0, sold: 0 };

      const today = new Date().toISOString().split('T')[0];
      const in7 = new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0];
      const in30 = new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0];

      const base = (q: ReturnType<typeof supabase.from>) =>
        q.eq('dealership_id', dealershipId).is('deleted_at', null);

      const orExpiring = (q: ReturnType<typeof supabase.from>, cutoff: string) =>
        base(q).or(`itp_expiry_date.lte.${cutoff},rca_expiry_date.lte.${cutoff}`);

      const [totalRes, expiredRes, criticalRes, warningRes, soldRes] = await Promise.all([
        // Total: any doc ≤30 days
        orExpiring(
          supabase.from('cars').select('*', { count: 'exact', head: true }),
          in30
        ),
        // Expired: any doc ≤ today
        orExpiring(
          supabase.from('cars').select('*', { count: 'exact', head: true }),
          today
        ),
        // Critical: any doc ≤7 days (includes expired)
        orExpiring(
          supabase.from('cars').select('*', { count: 'exact', head: true }),
          in7
        ),
        // Warning: any doc ≤30 days but >7 days — computed from total - critical
        // We re-use total and critical for this, so just pass a dummy
        Promise.resolve({ count: null }),
        // Sold with alerts
        orExpiring(
          supabase.from('cars').select('*', { count: 'exact', head: true }),
          in30
        ).eq('status', 'sold'),
      ]);

      const total = totalRes.count ?? 0;
      const expired = expiredRes.count ?? 0;
      const critical = (criticalRes.count ?? 0) - expired; // critical = ≤7 minus expired
      const warning = total - (criticalRes.count ?? 0); // warning = total minus (expired + critical)

      return {
        total,
        expired,
        critical: Math.max(0, critical),
        warning: Math.max(0, warning),
        sold: soldRes.count ?? 0,
      };
    },
  });

  const { total, expired, critical, warning, sold } = counts ?? {
    total: 0,
    expired: 0,
    critical: 0,
    warning: 0,
    sold: 0,
  };

  const cards: {
    label: string;
    value: number;
    icon: typeof ShieldAlert;
    color: string;
    bg: string;
    severity: AlertsFiltersType['severity'];
  }[] = [
    {
      label: 'Total Alerte',
      value: total,
      icon: ShieldAlert,
      color: 'text-slate-700 dark:text-slate-300',
      bg: 'bg-slate-100 dark:bg-slate-950',
      severity: undefined,
    },
    {
      label: 'Expirate',
      value: expired,
      icon: XCircle,
      color: 'text-red-700 dark:text-red-300',
      bg: 'bg-red-100 dark:bg-red-950',
      severity: 'expired',
    },
    {
      label: 'Critice (≤7 zile)',
      value: critical,
      icon: AlertTriangle,
      color: 'text-orange-700 dark:text-orange-300',
      bg: 'bg-orange-100 dark:bg-orange-950',
      severity: 'critical',
    },
    {
      label: 'Warning (≤30 zile)',
      value: warning,
      icon: Clock,
      color: 'text-yellow-700 dark:text-yellow-300',
      bg: 'bg-yellow-100 dark:bg-yellow-950',
      severity: 'warning',
    },
    {
      label: 'Mașini Vândute',
      value: sold,
      icon: Car,
      color: 'text-green-700 dark:text-green-300',
      bg: 'bg-green-100 dark:bg-green-950',
      severity: undefined,
    },
  ];

  return (
    <div className="grid gap-3 grid-cols-2 md:grid-cols-3 lg:grid-cols-5 [&>*:last-child]:col-span-2 md:[&>*:last-child]:col-span-1">
      {cards.map((card) => (
        <Card
          key={card.label}
          className={onKpiClick ? 'cursor-pointer transition-shadow hover:shadow-md' : ''}
          onClick={() => onKpiClick?.(activeSeverity === card.severity ? undefined : card.severity)}
        >
          <CardContent className="pt-4 pb-4 px-4">
            <div className="flex items-center gap-3">
              <div className={`rounded-md p-2 ${card.bg}`}>
                <card.icon className={`h-5 w-5 ${card.color}`} />
              </div>
              <div>
                <p className="text-base font-bold leading-tight">{card.value}</p>
                <p className="text-xs text-muted-foreground leading-tight">{card.label}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
};
```

- [ ] **Step 2: Wire into AlertsIndex**

Update `src/pages/alerts/AlertsIndex.tsx`:

```tsx
import { useState } from 'react';
import { AlertsKpiCards } from '@/components/alerts/AlertsKpiCards';
import type { AlertsFiltersType } from '@/hooks/useAlertsPaginated';

const AlertsIndex = () => {
  const [filters, setFilters] = useState<AlertsFiltersType>({});

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold">Alerte ITP / RCA</h1>
          <p className="text-sm text-muted-foreground">
            Monitorizare documente expirate sau aproape de expirare.
          </p>
        </div>
      </div>

      {/* KPI Cards */}
      <AlertsKpiCards
        onKpiClick={(severity) => setFilters((prev) => ({ ...prev, severity }))}
        activeSeverity={filters.severity}
      />

      {/* Filters — Task 6 */}

      {/* List — Task 7 */}
    </div>
  );
};

export default AlertsIndex;
```

- [ ] **Step 3: Run tsc**

Run: `npx tsc --noEmit`
Expected: zero errors.

- [ ] **Step 4: Browser verify**

Navigate to `http://localhost:8080/alerte`. Should see 5 KPI cards in a responsive grid: Total, Expirate (red), Critice (orange), Warning (yellow), Mașini Vândute (green). Numbers should reflect actual data.

---

### Task 6: Create `AlertsFilters`

**Files:**
- Create: `src/components/alerts/AlertsFilters.tsx`
- Modify: `src/pages/alerts/AlertsIndex.tsx`

- [ ] **Step 1: Create the filters component**

Create `src/components/alerts/AlertsFilters.tsx`:

```tsx
import { Search, SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import type { AlertsFiltersType } from '@/hooks/useAlertsPaginated';

interface AlertsFiltersProps {
  filters: AlertsFiltersType;
  onFiltersChange: (filters: AlertsFiltersType) => void;
}

export const AlertsFilters = ({ filters, onFiltersChange }: AlertsFiltersProps) => {
  const [searchValue, setSearchValue] = useState(filters.search || '');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  // Debounce search — 300ms, identical to CustomersFilters
  useEffect(() => {
    const timeoutId = setTimeout(() => {
      if (searchValue !== (filters.search ?? '')) {
        onFiltersChange({ ...filters, search: searchValue || undefined });
      }
    }, 300);
    return () => clearTimeout(timeoutId);
  }, [searchValue]);

  const hasActiveFilters =
    !!filters.search || !!filters.documentType || !!filters.carStatus || !!filters.severity;

  const activeFilterCount = [
    !!filters.documentType,
    !!filters.carStatus,
    !!filters.severity,
  ].filter(Boolean).length;

  const resetFilters = () => {
    setSearchValue('');
    onFiltersChange({});
  };

  const handleDocTypeChange = (value: string) => {
    onFiltersChange({
      ...filters,
      documentType: value === 'all' ? undefined : (value as 'ITP' | 'RCA'),
    });
  };

  const handleCarStatusChange = (value: string) => {
    onFiltersChange({
      ...filters,
      carStatus: value === 'all' ? undefined : (value as 'in_stock' | 'sold'),
    });
  };

  return (
    <div className="space-y-2">
      {/* Mobile/Tablet */}
      <div className="lg:hidden space-y-2">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Caută mașină, VIN, nr. stoc, client..."
            value={searchValue}
            onChange={(e) => setSearchValue(e.target.value)}
            className="pl-9 h-8"
          />
        </div>
        <Sheet open={mobileFiltersOpen} onOpenChange={setMobileFiltersOpen} modal={false}>
          <SheetTrigger asChild>
            <Button variant="outline" className="w-full">
              <SlidersHorizontal className="h-4 w-4 mr-2" />
              Filtre
              {activeFilterCount > 0 && (
                <Badge
                  variant="secondary"
                  className="ml-1.5 h-5 w-5 p-0 flex items-center justify-center text-xs rounded-full"
                >
                  {activeFilterCount}
                </Badge>
              )}
            </Button>
          </SheetTrigger>
          <SheetContent side="right" className="w-[320px] sm:w-[380px]">
            <SheetHeader>
              <SheetTitle>Filtre</SheetTitle>
            </SheetHeader>
            <div className="mt-6 space-y-4">
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-muted-foreground">Tip document</p>
                <Select
                  value={filters.documentType ?? 'all'}
                  onValueChange={handleDocTypeChange}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">ITP / RCA</SelectItem>
                    <SelectItem value="ITP">ITP</SelectItem>
                    <SelectItem value="RCA">RCA</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-medium text-muted-foreground">Status mașină</p>
                <Select
                  value={filters.carStatus ?? 'all'}
                  onValueChange={handleCarStatusChange}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Toate</SelectItem>
                    <SelectItem value="in_stock">În stoc</SelectItem>
                    <SelectItem value="sold">Vândută</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {hasActiveFilters && (
                <Button variant="secondary" size="sm" onClick={resetFilters} className="w-full">
                  <X className="h-4 w-4 mr-1" />
                  Resetează toate filtrele
                </Button>
              )}
            </div>
          </SheetContent>
        </Sheet>
      </div>

      {/* Desktop */}
      <div className="hidden lg:flex lg:flex-wrap gap-2 items-center">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            placeholder="Caută mașină, VIN, nr. stoc, client..."
            value={searchValue}
            onChange={(e) => setSearchValue(e.target.value)}
            className="pl-8 h-8 text-sm"
          />
        </div>

        <Select
          value={filters.documentType ?? 'all'}
          onValueChange={handleDocTypeChange}
        >
          <SelectTrigger className="w-[140px] text-sm h-8">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all" className="text-sm">ITP / RCA</SelectItem>
            <SelectItem value="ITP" className="text-sm">ITP</SelectItem>
            <SelectItem value="RCA" className="text-sm">RCA</SelectItem>
          </SelectContent>
        </Select>

        <Select
          value={filters.carStatus ?? 'all'}
          onValueChange={handleCarStatusChange}
        >
          <SelectTrigger className="w-[140px] text-sm h-8">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all" className="text-sm">Toate</SelectItem>
            <SelectItem value="in_stock" className="text-sm">În stoc</SelectItem>
            <SelectItem value="sold" className="text-sm">Vândută</SelectItem>
          </SelectContent>
        </Select>

        {hasActiveFilters && (
          <Button variant="ghost" size="sm" onClick={resetFilters} className="text-sm h-8">
            <X className="h-3 w-3 mr-1" />
            Resetează
          </Button>
        )}
      </div>
    </div>
  );
};
```

- [ ] **Step 2: Wire into AlertsIndex**

Update `src/pages/alerts/AlertsIndex.tsx` — add the import and component:

```tsx
import { useCallback, useState } from 'react';
import { AlertsFilters } from '@/components/alerts/AlertsFilters';
import { AlertsKpiCards } from '@/components/alerts/AlertsKpiCards';
import type { AlertsFiltersType } from '@/hooks/useAlertsPaginated';

const AlertsIndex = () => {
  const [filters, setFilters] = useState<AlertsFiltersType>({});

  const handleFiltersChange = useCallback((newFilters: AlertsFiltersType) => {
    setFilters(newFilters);
  }, []);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold">Alerte ITP / RCA</h1>
          <p className="text-sm text-muted-foreground">
            Monitorizare documente expirate sau aproape de expirare.
          </p>
        </div>
      </div>

      {/* KPI Cards */}
      <AlertsKpiCards
        onKpiClick={(severity) => setFilters((prev) => ({ ...prev, severity }))}
        activeSeverity={filters.severity}
      />

      {/* Filters */}
      <AlertsFilters filters={filters} onFiltersChange={handleFiltersChange} />

      {/* List — Task 7 */}
    </div>
  );
};

export default AlertsIndex;
```

- [ ] **Step 3: Run tsc**

Run: `npx tsc --noEmit`
Expected: zero errors.

- [ ] **Step 4: Browser verify**

Navigate to `http://localhost:8080/alerte`. Should see KPI cards + filter bar with search input, "ITP / RCA" dropdown, and "Toate" dropdown on desktop. On mobile, Sheet-based filters. Reset button appears when filters are active.

---

### Task 7: Create `AlertsList` (desktop table + mobile cards)

**Files:**
- Create: `src/components/alerts/AlertsList.tsx`
- Modify: `src/pages/alerts/AlertsIndex.tsx`

- [ ] **Step 1: Create the list component**

Create `src/components/alerts/AlertsList.tsx`:

```tsx
import { format, isValid, parseISO } from 'date-fns';
import { ro } from 'date-fns/locale';
import {
  Car,
  CheckCircle2,
  Eye,
  MoreHorizontal,
  Pencil,
  Search,
  User,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { ItpRcaAlerts } from '@/components/cars/ItpRcaBadge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import type { AlertCar } from '@/hooks/useAlertsPaginated';
import { cn } from '@/lib/utils';

const CAR_STATUS_LABELS: Record<string, { label: string; className: string }> = {
  available: {
    label: 'Disponibil',
    className: 'bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800',
  },
  reserved: {
    label: 'Rezervat',
    className: 'bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800',
  },
  sold: {
    label: 'Vândut',
    className: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  },
  in_transit: {
    label: 'Pe drum',
    className: 'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800',
  },
  in_compliance: {
    label: 'Conformizare',
    className: 'bg-purple-100 text-purple-700 border-purple-200 dark:bg-purple-950 dark:text-purple-300 dark:border-purple-800',
  },
};

function safeFormatDate(date: string | null): string {
  if (!date) return '—';
  const parsed = parseISO(date);
  if (!isValid(parsed)) return '—';
  return format(parsed, 'd MMM yyyy', { locale: ro });
}

function getCustomerName(customer: AlertCar['customer']): string {
  if (!customer) return '—';
  if (customer.customer_type === 'business') {
    return customer.company_name || '—';
  }
  return `${customer.first_name || ''} ${customer.last_name || ''}`.trim() || '—';
}

interface AlertsListProps {
  cars: AlertCar[];
  isLoading: boolean;
  hasActiveFilters: boolean;
  totalCount: number | null;
  hasMore: boolean;
  loadMore: () => void;
  isFetchingNextPage: boolean;
}

export const AlertsList = ({
  cars,
  isLoading,
  hasActiveFilters,
  totalCount,
  hasMore,
  loadMore,
  isFetchingNextPage,
}: AlertsListProps) => {
  const navigate = useNavigate();

  if (isLoading) {
    return (
      <div className="space-y-2">
        {[1, 2, 3, 4, 5].map((i) => (
          <Skeleton key={i} className="h-[52px] w-full rounded-md" />
        ))}
      </div>
    );
  }

  if (cars.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        {hasActiveFilters ? (
          <>
            <div className="rounded-full bg-muted p-4">
              <Search className="h-12 w-12 text-muted-foreground" />
            </div>
            <h3 className="mt-4 text-lg font-semibold">
              Nu există rezultate pentru filtrele curente.
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Încearcă să modifici sau să resetezi filtrele.
            </p>
          </>
        ) : (
          <>
            <div className="rounded-full bg-muted p-4">
              <CheckCircle2 className="h-12 w-12 text-green-500" />
            </div>
            <h3 className="mt-4 text-lg font-semibold">Toate documentele sunt în regulă</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Nu există alerte ITP/RCA active.
            </p>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 flex-1 min-h-0">
      {/* Mobile: Card view */}
      <div className="grid gap-3 lg:hidden">
        {cars.map((car) => {
          const statusInfo = CAR_STATUS_LABELS[car.status] ?? CAR_STATUS_LABELS.available;
          const customerName = getCustomerName(car.customer);

          return (
            <Card key={car.id} className="p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1 min-w-0 space-y-2">
                  <div className="font-medium truncate">
                    {car.make} {car.model} {car.year ?? ''}
                  </div>
                  {car.vin && (
                    <p className="text-xs text-muted-foreground truncate">VIN: {car.vin}</p>
                  )}
                  <div className="flex flex-wrap gap-1">
                    <ItpRcaAlerts
                      itpExpiryDate={car.itp_expiry_date}
                      rcaExpiryDate={car.rca_expiry_date}
                      compact
                    />
                  </div>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span>ITP: {safeFormatDate(car.itp_expiry_date)}</span>
                    <span>·</span>
                    <span>RCA: {safeFormatDate(car.rca_expiry_date)}</span>
                  </div>
                  {customerName !== '—' && (
                    <button
                      type="button"
                      className="text-xs text-primary hover:underline"
                      onClick={() => car.customer && navigate(`/customers/${car.customer.id}`)}
                    >
                      {customerName}
                    </button>
                  )}
                  <Badge
                    variant="outline"
                    className={cn('rounded-md text-xs', statusInfo.className)}
                  >
                    {statusInfo.label}
                  </Badge>
                </div>
                <div className="flex flex-col gap-1 shrink-0">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    onClick={() => navigate(`/cars?carId=${car.id}`)}
                    title="Vezi mașina"
                  >
                    <Eye className="h-4 w-4 text-muted-foreground" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    onClick={() => navigate(`/cars/${car.id}/edit?tab=details`)}
                    title="Editează ITP/RCA"
                  >
                    <Pencil className="h-4 w-4 text-muted-foreground" />
                  </Button>
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Desktop: Table view */}
      <div className="hidden lg:block rounded-md border overflow-auto flex-1 min-h-[50vh] bg-white dark:bg-background">
        <Table className="table-fixed w-full">
          <colgroup>
            <col style={{ width: '25%' }} />
            <col style={{ width: '15%' }} />
            <col style={{ width: '13%' }} />
            <col style={{ width: '13%' }} />
            <col style={{ width: '17%' }} />
            <col style={{ width: '9%' }} />
            <col style={{ width: '8%' }} />
          </colgroup>
          <TableHeader className="sticky top-0 z-10">
            <TableRow className="bg-muted/40 dark:bg-muted/40 [&>th]:py-1.5 [&>th]:text-[12.5px]">
              <TableHead className="text-xs uppercase tracking-wider">Mașină</TableHead>
              <TableHead className="text-xs uppercase tracking-wider">ITP/RCA</TableHead>
              <TableHead className="text-xs uppercase tracking-wider">ITP Expiră</TableHead>
              <TableHead className="text-xs uppercase tracking-wider">RCA Expiră</TableHead>
              <TableHead className="text-xs uppercase tracking-wider">Client</TableHead>
              <TableHead className="text-xs uppercase tracking-wider">Status</TableHead>
              <TableHead className="text-xs uppercase tracking-wider">Acțiuni</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {cars.map((car) => {
              const statusInfo = CAR_STATUS_LABELS[car.status] ?? CAR_STATUS_LABELS.available;
              const customerName = getCustomerName(car.customer);

              return (
                <TableRow key={car.id}>
                  <TableCell className="py-2">
                    <div className="font-medium text-sm truncate">
                      {car.make} {car.model} {car.year ?? ''}
                    </div>
                    {car.vin && (
                      <div className="text-xs text-muted-foreground truncate">
                        VIN: {car.vin}
                      </div>
                    )}
                    {car.stock_number && (
                      <div className="text-xs text-muted-foreground truncate">
                        Nr. stoc: {car.stock_number}
                      </div>
                    )}
                  </TableCell>
                  <TableCell>
                    <ItpRcaAlerts
                      itpExpiryDate={car.itp_expiry_date}
                      rcaExpiryDate={car.rca_expiry_date}
                      inline
                      hideOk
                    />
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {safeFormatDate(car.itp_expiry_date)}
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {safeFormatDate(car.rca_expiry_date)}
                  </TableCell>
                  <TableCell>
                    {car.customer ? (
                      <button
                        type="button"
                        className="text-sm text-primary hover:underline truncate block max-w-full text-left"
                        onClick={() => navigate(`/customers/${car.customer!.id}`)}
                      >
                        {customerName}
                      </button>
                    ) : (
                      <span className="text-sm text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant="outline"
                      className={cn('rounded-md text-xs', statusInfo.className)}
                    >
                      {statusInfo.label}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-8 w-8">
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => navigate(`/cars?carId=${car.id}`)}>
                          <Car className="h-4 w-4 mr-2" />
                          Vezi mașina
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={() => navigate(`/cars/${car.id}/edit?tab=details`)}
                        >
                          <Pencil className="h-4 w-4 mr-2" />
                          Editează ITP/RCA
                        </DropdownMenuItem>
                        {car.customer && (
                          <DropdownMenuItem
                            onClick={() => navigate(`/customers/${car.customer!.id}`)}
                          >
                            <User className="h-4 w-4 mr-2" />
                            Vezi client
                          </DropdownMenuItem>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {/* Load More + Count */}
      <div className="flex flex-col items-center gap-2 px-2">
        {hasMore && (
          <Button variant="outline" size="sm" onClick={loadMore} disabled={isFetchingNextPage}>
            {isFetchingNextPage ? 'Se încarcă...' : 'Încarcă mai multe'}
          </Button>
        )}
        {totalCount !== null && (
          <p className="text-sm text-muted-foreground">
            {cars.length} din {totalCount} mașini cu alerte
          </p>
        )}
      </div>
    </div>
  );
};
```

- [ ] **Step 2: Wire into AlertsIndex — final version**

Update `src/pages/alerts/AlertsIndex.tsx` to the final version:

```tsx
import { useCallback, useState } from 'react';
import { AlertsFilters } from '@/components/alerts/AlertsFilters';
import { AlertsKpiCards } from '@/components/alerts/AlertsKpiCards';
import { AlertsList } from '@/components/alerts/AlertsList';
import { ErrorCard } from '@/components/ui/error-card';
import { type AlertsFiltersType, useAlertsPaginated } from '@/hooks/useAlertsPaginated';

const AlertsIndex = () => {
  const [filters, setFilters] = useState<AlertsFiltersType>({});

  const handleFiltersChange = useCallback((newFilters: AlertsFiltersType) => {
    setFilters(newFilters);
  }, []);

  const { data: cars, isLoading, error, totalCount, hasMore, loadMore, isFetchingNextPage } =
    useAlertsPaginated(filters);

  const hasActiveFilters =
    !!filters.search || !!filters.documentType || !!filters.carStatus || !!filters.severity;

  if (error) {
    return (
      <ErrorCard
        message="Nu s-au putut încărca alertele."
        onRetry={() => window.location.reload()}
      />
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold">Alerte ITP / RCA</h1>
          <p className="text-sm text-muted-foreground">
            Monitorizare documente expirate sau aproape de expirare.
          </p>
        </div>
      </div>

      {/* KPI Cards */}
      <AlertsKpiCards
        onKpiClick={(severity) => setFilters((prev) => ({ ...prev, severity }))}
        activeSeverity={filters.severity}
      />

      {/* Filters */}
      <AlertsFilters filters={filters} onFiltersChange={handleFiltersChange} />

      {/* List */}
      <AlertsList
        cars={cars}
        isLoading={isLoading}
        hasActiveFilters={hasActiveFilters}
        totalCount={totalCount}
        hasMore={hasMore}
        loadMore={loadMore}
        isFetchingNextPage={isFetchingNextPage}
      />
    </div>
  );
};

export default AlertsIndex;
```

- [ ] **Step 3: Run tsc**

Run: `npx tsc --noEmit`
Expected: zero errors.

- [ ] **Step 4: Browser verify**

Navigate to `http://localhost:8080/alerte`. Full page should render:
- Header
- 5 KPI cards with real numbers
- Filter bar (search, document type, car status)
- Table with 7 columns: Mașină (with VIN), ITP/RCA badges, ITP Expiră, RCA Expiră, Client, Status, Acțiuni
- Mobile: card view below `lg:` breakpoint
- Empty state if no alerts
- "Încarcă mai multe" button if >25 results

---

### Task 8: Cleanup old page

**Files:**
- Delete: `src/pages/cars/AlertsPage.tsx`
- Modify: `src/App.tsx` (verify old import removed)

- [ ] **Step 1: Verify dashboard widget dependency**

Check that `AlertsItpRcaCard.tsx` imports from `useCarAlerts`, NOT from `AlertsPage`:

Run: `grep -r "AlertsPage\|from.*AlertsPage" src/`
Expected: only `App.tsx` should reference it. If anything else does, DO NOT delete.

- [ ] **Step 2: Delete the old page**

Delete `src/pages/cars/AlertsPage.tsx`.

- [ ] **Step 3: Verify App.tsx import is clean**

Ensure `src/App.tsx` has only the new import:

```typescript
const AlertsIndex = lazy(() => import('./pages/alerts/AlertsIndex'));
```

And the route uses `AlertsIndex`:

```tsx
<Route path="/alerte" element={<AlertsIndex />} />
```

No references to `AlertsPage` should remain.

- [ ] **Step 4: Run tsc**

Run: `npx tsc --noEmit`
Expected: zero errors.

- [ ] **Step 5: Browser verify**

Navigate to `http://localhost:8080/alerte`. Everything works as before. Navigate to dashboard — `AlertsItpRcaCard` widget still works (uses `useCarAlerts` which is untouched).
