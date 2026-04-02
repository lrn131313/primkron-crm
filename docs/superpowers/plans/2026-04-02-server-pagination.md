# Server-side Pagination + Search — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Replace client-side load-all-then-filter with server-side keyset pagination, filtering, and search across all main list views

**Architecture:** Generic `useServerPaginatedQuery<T>` hook using React Query's `useInfiniteQuery` with keyset cursor pagination. Server-side filters via Supabase query builder. Dual search: pg_trgm for partial text, tsvector for full-text. Composite indexes for filter+sort performance. Applied to 7 tables.

**Tech Stack:** PostgreSQL (pg_trgm, tsvector, GIN indexes), Supabase, React Query useInfiniteQuery, TypeScript

---

## Reference: Current state

Each list hook (`useCustomers`, `useCars`, `useSales`, `useTasks`, `useAllTestDrives`, `useInvoices`, `useServiceOrders`) currently:
1. Loads **all rows** for the dealership in a single `useQuery`
2. Applies search/some filters **client-side** (diacritic-insensitive normalize + `.filter()`)
3. Returns a flat array — no pagination

This works for small dealerships but breaks at ~500+ rows per table.

## Reference: Table analysis

| Table | Hook | Filters (server today) | Client-side search columns | Notes |
|-------|------|----------------------|---------------------------|-------|
| `customers` | `useCustomers` | customer_type, lead_status (in), lead_source (in) | first_name, last_name, company_name, email, phone, cnp, cui, city, county | `deleted_at IS NULL` filter |
| `cars` | `useCars` | status (in), vehicle_condition, make (in), year range, price range, branch_id | make, model, year, color_exterior, fuel_type, body_type, transmission, engine, trim, stock_number, vin | `deleted_at IS NULL`, age range filter client-side |
| `sales` | `useSales` | status (in), agent_id, agent_ids (in), date range, branch_id | customer name, car name, notes | Agent role-scoped. `financialStatus` client-side |
| `test_drives` | `useAllTestDrives` | Already uses RPC `search_test_drives` with server-side pagination | — | Already partially paginated via RPC. Adapt to hook pattern. |
| `tasks` | `useTasks` | status (in), priority (in), assignedTo (!inner join), taskType (in), customerId, carId, agentOnly, dueDate range | title | Complex permission logic per row |
| `invoices` | `useInvoices` | None (loads all) | None (no search today) | Simplest case |
| `service_orders` | `useServiceOrders` | status (in), priority (in), mechanicId, carId, customerId | order_number, customer name, car name, registration_number, service items, client_request | |

---

## Task 1: SQL migration — extensions, indexes, search columns

**Files:**
- Create: `supabase/migrations/20260402200000_server_pagination_indexes.sql`

- [ ] **Step 1: Write migration SQL**

```sql
-- ============================================================
-- Server-side Pagination: extensions, indexes, search vectors
-- ============================================================

-- 1. Enable pg_trgm for ILIKE performance
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- ============================================================
-- 2. Generated tsvector columns for full-text search
-- ============================================================

-- Customers: searchable on first_name, last_name, company_name, email, phone
ALTER TABLE customers
  ADD COLUMN IF NOT EXISTS search_vector tsvector
  GENERATED ALWAYS AS (
    to_tsvector('simple',
      coalesce(first_name, '') || ' ' ||
      coalesce(last_name, '') || ' ' ||
      coalesce(company_name, '') || ' ' ||
      coalesce(email, '') || ' ' ||
      coalesce(phone, '')
    )
  ) STORED;

-- Cars: searchable on make, model, vin, registration_number, stock_number
ALTER TABLE cars
  ADD COLUMN IF NOT EXISTS search_vector tsvector
  GENERATED ALWAYS AS (
    to_tsvector('simple',
      coalesce(make, '') || ' ' ||
      coalesce(model, '') || ' ' ||
      coalesce(vin, '') || ' ' ||
      coalesce(registration_number, '') || ' ' ||
      coalesce(stock_number, '')
    )
  ) STORED;

-- ============================================================
-- 3. GIN indexes for full-text search (tsvector)
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_customers_search_vector
  ON customers USING GIN (search_vector);

CREATE INDEX IF NOT EXISTS idx_cars_search_vector
  ON cars USING GIN (search_vector);

-- ============================================================
-- 4. GIN trigram indexes for ILIKE partial matching
-- ============================================================

-- Customers
CREATE INDEX IF NOT EXISTS idx_customers_first_name_trgm
  ON customers USING GIN (first_name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_customers_last_name_trgm
  ON customers USING GIN (last_name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_customers_company_name_trgm
  ON customers USING GIN (company_name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_customers_phone_trgm
  ON customers USING GIN (phone gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_customers_email_trgm
  ON customers USING GIN (email gin_trgm_ops);

-- Cars
CREATE INDEX IF NOT EXISTS idx_cars_make_trgm
  ON cars USING GIN (make gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_cars_model_trgm
  ON cars USING GIN (model gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_cars_vin_trgm
  ON cars USING GIN (vin gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_cars_registration_number_trgm
  ON cars USING GIN (registration_number gin_trgm_ops);

-- Tasks
CREATE INDEX IF NOT EXISTS idx_tasks_title_trgm
  ON tasks USING GIN (title gin_trgm_ops);

-- Invoices
CREATE INDEX IF NOT EXISTS idx_invoices_invoice_number_trgm
  ON invoices USING GIN (invoice_number gin_trgm_ops);

-- Service Orders
CREATE INDEX IF NOT EXISTS idx_service_orders_order_number_trgm
  ON service_orders USING GIN (order_number gin_trgm_ops);

-- ============================================================
-- 5. Composite B-tree indexes for filter+sort (keyset pagination)
--    Pattern: (dealership_id, <filter_col>, updated_at DESC, id DESC)
-- ============================================================

-- Customers: filtered by lead_status, sorted by updated_at DESC
CREATE INDEX IF NOT EXISTS idx_customers_dealership_status_updated
  ON customers (dealership_id, lead_status, updated_at DESC, id DESC)
  WHERE deleted_at IS NULL;

-- Cars: filtered by status, sorted by updated_at DESC
CREATE INDEX IF NOT EXISTS idx_cars_dealership_status_updated
  ON cars (dealership_id, status, updated_at DESC, id DESC)
  WHERE deleted_at IS NULL;

-- Sales: filtered by status, sorted by updated_at DESC
CREATE INDEX IF NOT EXISTS idx_sales_dealership_status_updated
  ON sales (dealership_id, status, updated_at DESC, id DESC);

-- Tasks: filtered by status, sorted by updated_at DESC
CREATE INDEX IF NOT EXISTS idx_tasks_dealership_status_updated
  ON tasks (dealership_id, status, updated_at DESC, id DESC);

-- Invoices: sorted by updated_at DESC (no status filter today)
CREATE INDEX IF NOT EXISTS idx_invoices_dealership_updated
  ON invoices (dealership_id, updated_at DESC, id DESC);

-- Service Orders: filtered by status, sorted by updated_at DESC
CREATE INDEX IF NOT EXISTS idx_service_orders_dealership_status_updated
  ON service_orders (dealership_id, status, updated_at DESC, id DESC);

-- Test Drives: already uses RPC, but add index anyway for future use
CREATE INDEX IF NOT EXISTS idx_test_drives_dealership_status_updated
  ON test_drives (dealership_id, status, updated_at DESC, id DESC);

-- ============================================================
-- 6. Basic dealership_id + updated_at index (for unfiltered sorts)
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_customers_dealership_updated
  ON customers (dealership_id, updated_at DESC, id DESC)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_cars_dealership_updated
  ON cars (dealership_id, updated_at DESC, id DESC)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_sales_dealership_updated
  ON sales (dealership_id, updated_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_tasks_dealership_updated
  ON tasks (dealership_id, updated_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_service_orders_dealership_updated
  ON service_orders (dealership_id, updated_at DESC, id DESC);
```

- [ ] **Step 2: Push migration**

```bash
supabase db push
```

- [ ] **Step 3: Verify indexes exist**

Run in Supabase SQL editor or via `psql`:
```sql
SELECT indexname FROM pg_indexes
WHERE tablename IN ('customers', 'cars', 'sales', 'tasks', 'invoices', 'service_orders', 'test_drives')
  AND indexname LIKE 'idx_%'
ORDER BY tablename, indexname;
```

---

## Task 2: Create generic `useServerPaginatedQuery` hook

**Files:**
- Create: `src/hooks/useServerPaginatedQuery.ts`

- [ ] **Step 1: Implement the hook**

```typescript
import {
  useInfiniteQuery,
  type InfiniteData,
  type QueryKey,
} from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';
import { supabase } from '@/integrations/supabase/client';

// ============================================================================
// TYPES
// ============================================================================

/** Opaque cursor for keyset pagination */
export interface PaginationCursor {
  /** Value of the sort column (e.g. updated_at) */
  sortValue: string;
  /** Row id for tie-breaking */
  id: string;
}

/** A single filter to apply via Supabase query builder */
export interface ServerFilter {
  column: string;
  op: 'eq' | 'neq' | 'in' | 'is' | 'gte' | 'lte' | 'gt' | 'lt';
  value: unknown;
}

/** Configuration for the paginated query */
export interface ServerPaginatedConfig<T> {
  /** Supabase table name */
  table: string;
  /** Select string (same as .select()) */
  select: string;
  /** Dealership ID — query is disabled without it */
  dealershipId: string | undefined;
  /** Array of filters to apply server-side */
  filters?: ServerFilter[];
  /** Search query string (user input) */
  search?: string;
  /** Columns to ILIKE search against (for short queries / partial match) */
  searchColumns?: string[];
  /** Generated tsvector column name for FTS (for longer queries) */
  searchVectorColumn?: string;
  /** Column to sort by. Default: 'updated_at' */
  sortColumn?: string;
  /** Sort direction. Default: 'desc' */
  sortDirection?: 'asc' | 'desc';
  /** Rows per page. Default: 25 */
  pageSize?: number;
  /** Enable/disable the query. Default: true */
  enabled?: boolean;
  /** React Query key prefix (e.g. ['customers']) */
  queryKeyPrefix: QueryKey;
  /** Additional query key segments (e.g. branchId, role) */
  queryKeyExtra?: unknown[];
  /**
   * Optional post-fetch transform applied to each page of raw Supabase rows.
   * Use for reshaping joined data, computing permissions, etc.
   */
  transform?: (rows: Record<string, unknown>[]) => T[];
  /** Soft-delete filter: if true, adds `.is('deleted_at', null)` */
  softDelete?: boolean;
  /** staleTime for React Query (ms). Default: 5 * 60 * 1000 */
  staleTime?: number;
}

/** Shape of a single fetched page */
interface PageData<T> {
  rows: T[];
  hasMore: boolean;
  cursor: PaginationCursor | null;
  /** Total count (only fetched on first page) */
  totalCount: number | null;
}

/** Return type of the hook */
export interface ServerPaginatedResult<T> {
  /** Flattened array of all loaded rows across all pages */
  data: T[];
  /** True during initial load */
  isLoading: boolean;
  /** True while fetching the next page */
  isFetchingNextPage: boolean;
  /** True if more pages are available */
  hasMore: boolean;
  /** Call to load the next page */
  loadMore: () => void;
  /** Refetch all pages */
  refetch: () => void;
  /** Total row count (exact, from first page). null until first page loads. */
  totalCount: number | null;
  /** Query error */
  error: Error | null;
}

// ============================================================================
// HELPERS
// ============================================================================

/**
 * Decide search strategy:
 * - Empty/whitespace → no search
 * - <= 3 chars OR no spaces → ILIKE (trigram)
 * - 4+ chars with spaces → FTS (tsvector)
 */
function getSearchStrategy(query: string | undefined): 'none' | 'ilike' | 'fts' {
  if (!query?.trim()) return 'none';
  const trimmed = query.trim();
  if (trimmed.length <= 3 || !trimmed.includes(' ')) return 'ilike';
  return 'fts';
}

/**
 * Build the keyset cursor condition for Supabase `.or()`.
 *
 * For DESC: rows where (sortCol < cursorValue) OR (sortCol = cursorValue AND id < cursorId)
 * For ASC:  rows where (sortCol > cursorValue) OR (sortCol = cursorValue AND id > cursorId)
 */
function buildCursorFilter(
  sortColumn: string,
  cursor: PaginationCursor,
  direction: 'asc' | 'desc'
): string {
  const cmp = direction === 'desc' ? 'lt' : 'gt';
  return `${sortColumn}.${cmp}.${cursor.sortValue},and(${sortColumn}.eq.${cursor.sortValue},id.${cmp}.${cursor.id})`;
}

// ============================================================================
// HOOK
// ============================================================================

export function useServerPaginatedQuery<T = Record<string, unknown>>(
  config: ServerPaginatedConfig<T>
): ServerPaginatedResult<T> {
  const {
    table,
    select,
    dealershipId,
    filters = [],
    search,
    searchColumns = [],
    searchVectorColumn,
    sortColumn = 'updated_at',
    sortDirection = 'desc',
    pageSize = 25,
    enabled = true,
    queryKeyPrefix,
    queryKeyExtra = [],
    transform,
    softDelete = false,
    staleTime = 5 * 60 * 1000,
  } = config;

  const searchStrategy = getSearchStrategy(search);
  const trimmedSearch = search?.trim() || '';

  // Query key includes all parameters that affect the result set.
  // When any of these change, React Query resets the infinite query (cursor resets).
  const queryKey = [
    ...queryKeyPrefix,
    'paginated',
    dealershipId,
    ...queryKeyExtra,
    { filters, search: trimmedSearch, sortColumn, sortDirection, pageSize },
  ];

  const infiniteQuery = useInfiniteQuery<PageData<T>, Error>({
    queryKey,
    staleTime,

    queryFn: async ({ pageParam }) => {
      const cursor = pageParam as PaginationCursor | null;
      const isFirstPage = cursor === null;

      // 1. Build base query
      // Request count only on first page (exact count is expensive)
      let query = supabase
        .from(table)
        .select(select, isFirstPage ? { count: 'exact', head: false } : { count: undefined as never, head: false })
        .eq('dealership_id', dealershipId!);

      // 2. Soft-delete filter
      if (softDelete) {
        query = query.is('deleted_at', null);
      }

      // 3. Apply server-side filters
      for (const f of filters) {
        switch (f.op) {
          case 'eq':
            query = query.eq(f.column, f.value);
            break;
          case 'neq':
            query = query.neq(f.column, f.value);
            break;
          case 'in':
            query = query.in(f.column, f.value as unknown[]);
            break;
          case 'is':
            query = query.is(f.column, f.value as null);
            break;
          case 'gte':
            query = query.gte(f.column, f.value as string | number);
            break;
          case 'lte':
            query = query.lte(f.column, f.value as string | number);
            break;
          case 'gt':
            query = query.gt(f.column, f.value as string | number);
            break;
          case 'lt':
            query = query.lt(f.column, f.value as string | number);
            break;
        }
      }

      // 4. Apply search
      if (searchStrategy === 'ilike' && searchColumns.length > 0) {
        // Build OR condition: col1.ilike.%term%,col2.ilike.%term%,...
        const orClauses = searchColumns
          .map((col) => `${col}.ilike.%${trimmedSearch}%`)
          .join(',');
        query = query.or(orClauses);
      } else if (searchStrategy === 'fts' && searchVectorColumn) {
        // Convert search to tsquery: split by space, join with &
        const tsQuery = trimmedSearch
          .split(/\s+/)
          .filter((w) => w.length > 0)
          .join(' & ');
        query = query.textSearch(searchVectorColumn, tsQuery);
      }

      // 5. Apply cursor (keyset pagination)
      if (cursor) {
        query = query.or(buildCursorFilter(sortColumn, cursor, sortDirection));
      }

      // 6. Apply sort
      const ascending = sortDirection === 'asc';
      query = query
        .order(sortColumn, { ascending, nullsFirst: false })
        .order('id', { ascending });

      // 7. Fetch pageSize + 1 to detect hasMore
      query = query.limit(pageSize + 1);

      const { data: rawData, error, count } = await query;

      if (error) throw error;

      const rawRows = (rawData || []) as Record<string, unknown>[];
      const hasMore = rawRows.length > pageSize;

      // Strip the extra row used for hasMore detection
      const pageRows = hasMore ? rawRows.slice(0, pageSize) : rawRows;

      // Transform rows if needed
      const rows: T[] = transform
        ? transform(pageRows)
        : (pageRows as unknown as T[]);

      // Build cursor from the last row of this page
      const lastRow = pageRows[pageRows.length - 1];
      const nextCursor: PaginationCursor | null = lastRow
        ? {
            sortValue: String(lastRow[sortColumn as keyof typeof lastRow] ?? ''),
            id: String(lastRow['id' as keyof typeof lastRow] ?? ''),
          }
        : null;

      return {
        rows,
        hasMore,
        cursor: nextCursor,
        totalCount: isFirstPage ? (count ?? null) : null,
      };
    },

    initialPageParam: null as PaginationCursor | null,

    getNextPageParam: (lastPage): PaginationCursor | null => {
      if (!lastPage.hasMore || !lastPage.cursor) return null;
      return lastPage.cursor;
    },

    enabled: enabled && !!dealershipId,
  });

  // Flatten all pages into a single array
  const data = useMemo(() => {
    if (!infiniteQuery.data?.pages) return [];
    return infiniteQuery.data.pages.flatMap((page) => page.rows);
  }, [infiniteQuery.data]);

  // Total count from the first page (persists across page fetches)
  const totalCount = useMemo(() => {
    const firstPage = infiniteQuery.data?.pages?.[0];
    return firstPage?.totalCount ?? null;
  }, [infiniteQuery.data]);

  const hasMore = useMemo(() => {
    const pages = infiniteQuery.data?.pages;
    if (!pages || pages.length === 0) return false;
    return pages[pages.length - 1].hasMore;
  }, [infiniteQuery.data]);

  const loadMore = useCallback(() => {
    if (infiniteQuery.hasNextPage && !infiniteQuery.isFetchingNextPage) {
      infiniteQuery.fetchNextPage();
    }
  }, [infiniteQuery]);

  const refetch = useCallback(() => {
    infiniteQuery.refetch();
  }, [infiniteQuery]);

  return {
    data,
    isLoading: infiniteQuery.isLoading,
    isFetchingNextPage: infiniteQuery.isFetchingNextPage,
    hasMore,
    loadMore,
    refetch,
    totalCount,
    error: infiniteQuery.error,
  };
}
```

- [ ] **Step 2: Verify TypeScript compiles**

```bash
npx tsc --noEmit
```

- [ ] **Step 3: Write unit test for helpers**

Create `src/hooks/__tests__/useServerPaginatedQuery.test.ts`:

```typescript
import { describe, expect, it } from 'vitest';

// Test the pure helper functions (extracted or tested indirectly)
// Focus: cursor filter string generation, search strategy selection

describe('Server Pagination helpers', () => {
  describe('search strategy', () => {
    it('returns "none" for empty string', () => {
      // Test via hook behavior or extract getSearchStrategy
    });
    it('returns "ilike" for short query without spaces', () => {
      // "abc" → ilike
    });
    it('returns "fts" for 4+ char query with spaces', () => {
      // "john doe" → fts
    });
  });

  describe('cursor filter', () => {
    it('generates correct DESC filter', () => {
      // buildCursorFilter('updated_at', { sortValue: '2026-01-01', id: 'abc' }, 'desc')
      // → 'updated_at.lt.2026-01-01,and(updated_at.eq.2026-01-01,id.lt.abc)'
    });
    it('generates correct ASC filter', () => {
      // buildCursorFilter('updated_at', { sortValue: '2026-01-01', id: 'abc' }, 'asc')
      // → 'updated_at.gt.2026-01-01,and(updated_at.eq.2026-01-01,id.gt.abc)'
    });
  });
});
```

> **Note:** Export `getSearchStrategy` and `buildCursorFilter` as named exports for testing. Mark with `/** @internal */` JSDoc.

---

## Task 3: Migrate Customers list

**Files:**
- Modify: `src/hooks/useCustomers.ts`
- Modify: `src/pages/customers/CustomersIndex.tsx`
- Modify: `src/components/customers/CustomersKpiCards.tsx` (if it derives KPIs from passed `customers` array)
- Modify: `src/components/customers/CustomersList.tsx` (add "Load more" trigger)

### Step-by-step

- [ ] **Step 1: Add `useCustomersPaginated` to `useCustomers.ts`**

Keep the existing `useCustomers` hook **unchanged** (for detail pages, forms, etc. that pass `customerId`). Add a new export:

```typescript
import { useServerPaginatedQuery, type ServerFilter } from '@/hooks/useServerPaginatedQuery';

export function useCustomersPaginated(filters: CustomersFilters = {}) {
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;

  // Build server-side filters array
  const serverFilters = useMemo(() => {
    const result: ServerFilter[] = [];

    if (filters.customerType) {
      result.push({ column: 'customer_type', op: 'eq', value: filters.customerType });
    }
    if (filters.leadStatus && filters.leadStatus.length > 0) {
      result.push({ column: 'lead_status', op: 'in', value: filters.leadStatus });
    }
    if (filters.leadSource && filters.leadSource.length > 0) {
      result.push({ column: 'lead_source', op: 'in', value: filters.leadSource });
    }

    return result;
  }, [filters.customerType, filters.leadStatus, filters.leadSource]);

  const paginated = useServerPaginatedQuery<Customer>({
    table: 'customers',
    select: '*, active_deal:sales_pipeline(id, stage, deal_name)',
    dealershipId,
    filters: serverFilters,
    search: filters.search,
    searchColumns: ['first_name', 'last_name', 'company_name', 'email', 'phone'],
    searchVectorColumn: 'search_vector',
    sortColumn: 'updated_at',
    sortDirection: 'desc',
    pageSize: 25,
    queryKeyPrefix: queryKeys.customers,
    softDelete: true,
  });

  return paginated;
}
```

- [ ] **Step 2: Add separate KPI count queries**

KPI cards need exact counts by status. These are cheap `count: 'exact', head: true` queries — no row data fetched.

```typescript
export function useCustomerKpiCounts() {
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;

  const kpiQuery = useQuery({
    queryKey: [...queryKeys.customers, 'kpi-counts', dealershipId],
    staleTime: 60_000, // 1 minute — KPIs don't need to be real-time
    queryFn: async () => {
      if (!dealershipId) return { total: 0, byStatus: {} as Record<string, number> };

      // Fetch total
      const { count: total } = await supabase
        .from('customers')
        .select('id', { count: 'exact', head: true })
        .eq('dealership_id', dealershipId)
        .is('deleted_at', null);

      // Fetch counts per status in parallel
      const statuses = CUSTOMER_STATUSES.map((s) => s.value);
      const statusCounts = await Promise.all(
        statuses.map(async (status) => {
          const { count } = await supabase
            .from('customers')
            .select('id', { count: 'exact', head: true })
            .eq('dealership_id', dealershipId)
            .eq('lead_status', status)
            .is('deleted_at', null);
          return [status, count ?? 0] as const;
        })
      );

      return {
        total: total ?? 0,
        byStatus: Object.fromEntries(statusCounts) as Record<string, number>,
      };
    },
    enabled: !!dealershipId,
  });

  return kpiQuery;
}
```

- [ ] **Step 3: Update `CustomersIndex.tsx`**

Replace:
```typescript
const { customers, isLoading, ... } = useCustomers(filters);
```

With:
```typescript
const { data: customers, isLoading, isFetchingNextPage, hasMore, loadMore, totalCount, error } =
  useCustomersPaginated(filters);
const { data: kpiData } = useCustomerKpiCounts();
```

Pass `kpiData` to `CustomersKpiCards` instead of the full `customers` array.

Keep mutations from a separate `useCustomerMutations()` call (or keep using `useCustomers` for mutations only).

- [ ] **Step 4: Update `CustomersKpiCards.tsx`**

Change props from `{ customers: Customer[] }` to accept `{ total: number; byStatus: Record<string, number> }` (the KPI counts shape). Remove any client-side `.filter()` counting.

- [ ] **Step 5: Add "Load more" to `CustomersList.tsx`**

At the bottom of the list, add:

```tsx
{hasMore && (
  <div className="flex justify-center py-4">
    <Button
      variant="outline"
      size="sm"
      onClick={loadMore}
      disabled={isFetchingNextPage}
    >
      {isFetchingNextPage ? 'Se încarcă...' : 'Încarcă mai mulți'}
    </Button>
  </div>
)}
```

Pass `hasMore`, `loadMore`, and `isFetchingNextPage` as props from the index page.

- [ ] **Step 6: Remove client-side search/filter logic**

In `useCustomers.ts` the original `customersQuery` had:
- Client-side search with `normalize()` → **remove** (server handles it now)
- The server-side filters were already there → **keep as-is in the old hook** for backward compat

In `CustomersIndex.tsx`:
- Remove any client-side `.filter()` on the customers array
- The `filters` state still drives the hook — no change needed there

- [ ] **Step 7: Verify in browser**

1. Navigate to `/customers`
2. Verify list loads with 25 items
3. Click "Incarca mai multi" — next 25 appear
4. Type in search — results filter server-side
5. Apply status/source filters — results update
6. KPI cards show correct counts
7. Check browser console — zero errors

- [ ] **Step 8: Run tsc**

```bash
npx tsc --noEmit
```

---

## Task 4: Migrate Cars list

**Same pattern as Task 3.** Apply to `src/hooks/useCars.ts` and `src/pages/cars/CarsIndex.tsx`.

**Files:**
- Modify: `src/hooks/useCars.ts`
- Modify: `src/pages/cars/CarsIndex.tsx`
- Modify: `src/components/cars/CarsKpiCards.tsx` (or equivalent)
- Modify: `src/components/cars/CarsList.tsx` (or equivalent)

- [ ] **Step 1: Add `useCarsPaginated` to `useCars.ts`**

Key differences from Customers:
- Filters: `status` (in), `vehicle_condition` (eq), `make` (in), `yearFrom` (gte on `year`), `yearTo` (lte on `year`), `priceMin` (gte on `list_price`), `priceMax` (lte on `list_price`), `branch_id` (eq, from `useCurrentBranch`)
- Search columns: `['make', 'model', 'vin', 'registration_number', 'stock_number']`
- Search vector: `'search_vector'`
- Select: `'*, reserved_customer:customers!cars_sold_to_fkey(id, first_name, last_name, company_name, customer_type)'`
- Soft delete: `true`

```typescript
export function useCarsPaginated(filters: CarsFilters = {}) {
  const { profile } = useAuth();
  const branchId = useCurrentBranch();
  const dealershipId = profile?.dealership_id;

  const serverFilters = useMemo(() => {
    const result: ServerFilter[] = [];

    if (branchId) result.push({ column: 'branch_id', op: 'eq', value: branchId });
    if (filters.status?.length) result.push({ column: 'status', op: 'in', value: filters.status });
    if (filters.condition) result.push({ column: 'vehicle_condition', op: 'eq', value: filters.condition });
    if (filters.make?.length) result.push({ column: 'make', op: 'in', value: filters.make });
    if (filters.yearFrom) result.push({ column: 'year', op: 'gte', value: filters.yearFrom });
    if (filters.yearTo) result.push({ column: 'year', op: 'lte', value: filters.yearTo });
    if (filters.priceMin) result.push({ column: 'list_price', op: 'gte', value: filters.priceMin });
    if (filters.priceMax) result.push({ column: 'list_price', op: 'lte', value: filters.priceMax });

    return result;
  }, [branchId, filters.status, filters.condition, filters.make,
      filters.yearFrom, filters.yearTo, filters.priceMin, filters.priceMax]);

  return useServerPaginatedQuery<Car>({
    table: 'cars',
    select: '*, reserved_customer:customers!cars_sold_to_fkey(id, first_name, last_name, company_name, customer_type)',
    dealershipId,
    filters: serverFilters,
    search: filters.search,
    searchColumns: ['make', 'model', 'vin', 'registration_number', 'stock_number'],
    searchVectorColumn: 'search_vector',
    queryKeyPrefix: queryKeys.cars,
    queryKeyExtra: [branchId],
    softDelete: true,
  });
}
```

- [ ] **Step 2: Add `useCarKpiCounts` (same pattern as customers)**

- [ ] **Step 3: Update `CarsIndex.tsx` — swap to paginated hook, add load more**

- [ ] **Step 4: Handle `ageRange` filter**

The `ageRange` filter (`0-30`, `31-60`, etc.) is based on `created_at` and is currently client-side. Convert to server-side:

```typescript
// Convert ageRange to date filters
if (filters.ageRange?.length) {
  const now = Date.now();
  const ranges = filters.ageRange.map((r) => AGE_RANGE_DAYS[r]).filter(Boolean);
  const minDays = Math.min(...ranges.map((r) => r.min));
  const maxDays = Math.max(...ranges.map((r) => r.max));

  const maxDate = new Date(now - minDays * 86_400_000).toISOString();
  result.push({ column: 'created_at', op: 'lte', value: maxDate });

  if (maxDays !== Infinity) {
    const minDate = new Date(now - maxDays * 86_400_000).toISOString();
    result.push({ column: 'created_at', op: 'gte', value: minDate });
  }
}
```

> **Note:** This is an approximation — multiple non-contiguous ranges (e.g., `0-30` + `91-120`) can't be expressed as a single range. For multiple disjoint ranges, keep the filtering client-side on the loaded pages, or use an RPC. For v1, accept the approximation or keep ageRange client-side only.

- [ ] **Step 5: Verify in browser + tsc**

---

## Task 5: Migrate remaining 5 lists

Apply the same pattern established in Tasks 3-4. Each sub-step creates a `use<Entity>Paginated` function and updates the index page.

**Priority order** (by complexity, simplest first):

### 5a. Invoices

- [ ] **Migrate `useInvoices`**

**Files:** `src/hooks/useInvoices.ts`, invoices index page

- No existing filters or search — simplest migration
- Filters to add: `anaf_status` (in), `invoice_type` (in)
- Search columns: `['invoice_number']` (ILIKE only, no FTS vector)
- No `searchVectorColumn`
- Sort: `updated_at DESC` (currently sorts by `issue_date`, change to `updated_at` for consistency, or keep `issue_date` and adjust the sort column)

### 5b. Service Orders

- [ ] **Migrate `useServiceOrders`**

**Files:** `src/hooks/useServiceOrders.ts`, `src/pages/service/ServiceIndex.tsx`

- Filters: `status` (in), `priority` (in), `mechanicId` (eq), `carId` (eq), `customerId` (eq)
- Search columns: `['order_number']` (ILIKE only)
- No FTS vector (search on related entity names requires joins — defer to client-side for customer/car name search)
- Client-side search on customer name, car name, registration_number, service items, client_request → **keep as post-filter on loaded pages** for v1

### 5c. Sales

- [ ] **Migrate `useSales`**

**Files:** `src/hooks/useSales.ts`, `src/pages/sales/SalesIndex.tsx`

- Filters: `status` (in), `agent_id` (eq, role-scoped), `agent_ids` (in), `dateFrom` (gte on created_at), `dateTo` (lte on created_at), `branch_id` (eq)
- No search columns / no FTS (search is on joined customer/car names — keep client-side on loaded pages)
- `financialStatus` filter → keep client-side (derived from `substatus` JSON field)

### 5d. Tasks

- [ ] **Migrate `useTasks`**

**Files:** `src/hooks/useTasks.ts`, `src/pages/tasks/TasksIndex.tsx`

- **Complex case:** has `!inner` join for assignee filtering, permission computation per row
- Filters: `status` (in, with `expandTaskStatusesForQuery`), `priority` (in), `taskType` (in), `customerId` (eq), `carId` (eq), `agentOnly` (is null on two columns), `dueDateFrom`/`dueDateTo`, assignee via `!inner` join
- Search columns: `['title']` (ILIKE only)
- No FTS vector
- **Critical:** The `!inner` join pattern and permission enrichment make this harder to fit into the generic hook. Two options:
  - (A) Use `transform` callback to compute permissions after fetch
  - (B) Keep the custom `useTasks` query but add manual cursor pagination

Recommend **(A)**: pass a `transform` that runs `computeTaskPermissions` on each row, and handle the `!inner` join via a raw filter that the generic hook passes through. The `!inner` join is a Supabase select modifier, not a `.eq()` filter — so the generic hook's `select` param must include it conditionally.

```typescript
// In useTasksPaginated:
const selectStr = needsInnerJoin
  ? '*, task_assignees(user_id, profile:profiles(id, full_name, avatar_url)), my_assignment:task_assignees!inner(user_id), ...'
  : '*, task_assignees(user_id, profile:profiles(id, full_name, avatar_url)), ...';

// Pass as `select` to useServerPaginatedQuery
// Add filter: query.eq('my_assignment.user_id', profileId) via serverFilters
```

> **Note:** The `my_assignment.user_id` filter targets a joined table, not the main table. The generic hook's `ServerFilter` applies filters on the main table. For joined-table filters, either:
> 1. Extend `ServerFilter` to support dot-notation columns (recommended)
> 2. Or handle this case specially in `useTasksPaginated` by wrapping the generic hook

- [ ] **Step: Extend `ServerFilter` for dot-notation**

In the generic hook, when `f.column` contains a `.`, it targets a joined table. The Supabase JS client handles this transparently: `.eq('my_assignment.user_id', value)` works. No special handling needed in the filter application loop — it already works.

### 5e. Test Drives

- [ ] **Migrate `useAllTestDrives`**

**Files:** `src/hooks/useAllTestDrives.ts`, `src/pages/test-drives/TestDrivesIndex.tsx`

- **Already uses an RPC** (`search_test_drives`) with `p_limit`/`p_offset`. This is **offset-based** pagination, not keyset.
- Options:
  - (A) Rewrite the RPC to use keyset pagination and integrate with the generic hook
  - (B) Keep the existing RPC but add cursor support
  - (C) Replace the RPC with direct Supabase query builder (like other tables) and use the generic hook

Recommend **(C)** for consistency. The RPC was created because of complex joins — but the Supabase query builder can handle the same joins. Rewrite to match the pattern used for Sales (which also has customer/car/agent joins).

> If the RPC has server-side search logic that's hard to replicate (e.g., unaccent), keep the RPC but modify it to accept cursor params instead of offset.

---

## Task 6: Finalize — tsc + format + tests

- [ ] **Step 1: Run TypeScript check**

```bash
npx tsc --noEmit
```

- [ ] **Step 2: Run Biome format**

```bash
npx @biomejs/biome format --write src/hooks/useServerPaginatedQuery.ts src/hooks/useCustomers.ts src/hooks/useCars.ts src/hooks/useSales.ts src/hooks/useTasks.ts src/hooks/useInvoices.ts src/hooks/useServiceOrders.ts src/hooks/useAllTestDrives.ts
```

- [ ] **Step 3: Run existing tests**

```bash
npx vitest run
```

Fix any broken tests from the refactor. Tests that mock `useCustomers` / `useCars` etc. may need updates to match the new return shape (`data` instead of `customers`/`cars`).

- [ ] **Step 4: Manual smoke test**

Visit each list page and verify:
1. Initial load shows 25 rows
2. "Load more" fetches next page
3. Filters work (status, type, etc.)
4. Search works (short query = partial match, long query = FTS)
5. KPI cards show correct counts
6. No console errors

- [ ] **Step 5: Commit**

```bash
npx @biomejs/biome format --write .
git add -A
git commit -m "feat: server-side pagination + search for all list views"
```

---

## Edge cases & gotchas

1. **Diacritic-insensitive search:** The current client-side search normalizes diacritics (`NFD` + strip combining marks). `ILIKE` in PostgreSQL does NOT handle diacritics. Options:
   - Install `unaccent` extension and use `CREATE INDEX ... USING GIN (unaccent(col) gin_trgm_ops)` — requires immutable wrapper function
   - Accept that server-side search won't match `ă`→`a` etc. for ILIKE, but FTS with `'simple'` dictionary handles word boundaries
   - **Recommendation:** For v1, accept this limitation. Romanian users typically type exact diacritics on mobile keyboards. Add `unaccent` support as a follow-up.

2. **`count: 'exact'` performance:** Exact count on large tables can be slow. The hook only requests it on the first page. KPI counts are separate queries with `head: true` (no row data), which is efficient.

3. **Mutations and cache invalidation:** After add/update/delete mutations, the infinite query cache must be invalidated. The existing mutation hooks already call `queryClient.invalidateQueries({ queryKey: queryKeys.customers })` — since the paginated query key starts with the same prefix, React Query will invalidate it automatically.

4. **`select` with joins and `count: 'exact'`:** Supabase returns the count of the **main table** rows, not joined rows. This is correct for our use case.

5. **Cursor values with special characters:** If `updated_at` contains characters that conflict with PostgREST syntax (unlikely for ISO timestamps), the cursor filter string could break. ISO timestamps are safe.

6. **Concurrent filter + page load:** If the user changes a filter while a page is loading, React Query cancels the in-flight request and starts fresh (because the queryKey changed). This is the correct behavior.
