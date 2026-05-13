import { keepPreviousData, type QueryKey, useInfiniteQuery } from '@tanstack/react-query';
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
  /** Raw Supabase `.or()` filter string, applied after standard filters */
  rawOrFilter?: string;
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
 *
 * @internal Exported for testing only
 */
export function getSearchStrategy(query: string | undefined): 'none' | 'ilike' | 'fts' {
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
 *
 * @internal Exported for testing only
 */
export function buildCursorFilter(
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
    rawOrFilter,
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
    { filters, search: trimmedSearch, sortColumn, sortDirection, pageSize, rawOrFilter },
  ];

  const infiniteQuery = useInfiniteQuery<PageData<T>, Error>({
    queryKey,
    staleTime,
    // Keep showing old rows + isLoading=false while a filter change refetches —
    // otherwise consumers like InvoicesPage flash a top-level skeleton between
    // every checkbox toggle in the filter popovers.
    placeholderData: keepPreviousData,

    queryFn: async ({ pageParam }) => {
      const cursor = pageParam as PaginationCursor | null;
      const isFirstPage = cursor === null;

      // 1. Build base query
      // Request count only on first page (exact count is expensive).
      // `table` is a generic string; cast on the helper to avoid the
      // generated union exploding TS2589 deep-instantiation.
      // biome-ignore lint/suspicious/noExplicitAny: Supabase's dynamic table typing requires any here
      const dynFrom = (supabase.from as unknown as (t: string) => any).bind(supabase);
      // biome-ignore lint/suspicious/noExplicitAny: see above
      let query: any = isFirstPage
        ? dynFrom(table)
            .select(select, { count: 'exact', head: false })
            .eq('dealership_id', dealershipId!)
        : dynFrom(table).select(select).eq('dealership_id', dealershipId!);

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

      // 3b. Apply raw OR filter
      if (rawOrFilter) {
        query = query.or(rawOrFilter);
      }

      // 4. Apply search
      if (searchStrategy === 'ilike' && searchColumns.length > 0) {
        // Build OR condition: col1.ilike.%term%,col2.ilike.%term%,...
        const orClauses = searchColumns.map((col) => `${col}.ilike.%${trimmedSearch}%`).join(',');
        query = query.or(orClauses);
      } else if (searchStrategy === 'fts' && searchVectorColumn) {
        // Convert search to tsquery: split by space, join with &
        const tsQuery = trimmedSearch
          .split(/\s+/)
          .filter((w: string) => w.length > 0)
          .join(' & ');
        query = query.textSearch(searchVectorColumn, tsQuery);
      }

      // 5. Apply cursor (keyset pagination)
      if (cursor) {
        query = query.or(buildCursorFilter(sortColumn, cursor, sortDirection));
      }

      // 6. Apply sort
      const ascending = sortDirection === 'asc';
      query = query.order(sortColumn, { ascending, nullsFirst: false }).order('id', { ascending });

      // 7. Fetch pageSize + 1 to detect hasMore
      query = query.limit(pageSize + 1);

      const { data: rawData, error, count } = await query;

      if (error) throw error;

      const rawRows = (rawData || []) as Record<string, unknown>[];
      const hasMore = rawRows.length > pageSize;

      // Strip the extra row used for hasMore detection
      const pageRows = hasMore ? rawRows.slice(0, pageSize) : rawRows;

      // Transform rows if needed
      const rows: T[] = transform ? transform(pageRows) : (pageRows as unknown as T[]);

      // Build cursor from the last row of this page
      const lastRow = pageRows[pageRows.length - 1];
      const nextCursor: PaginationCursor | null = lastRow
        ? {
            sortValue: String(lastRow[sortColumn] ?? ''),
            id: String(lastRow['id'] ?? ''),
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
