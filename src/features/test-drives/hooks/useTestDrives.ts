import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { startOfDay } from 'date-fns';
import { useCallback, useMemo } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';

// ============================================================================
// Types
// ============================================================================

export interface TestDriveWithRelations {
  id: string;
  created_at: string;
  updated_at: string;
  test_drive_date: string | null;
  test_drive_route: string | null;
  test_drive_duration: number | null;
  test_drive_km_start: number | null;
  test_drive_km_end: number | null;
  test_drive_interested: boolean | null;
  assigned_agent_id: string | null;
  status: string | null;
  test_drive_checklist: Record<string, boolean> | null;
  customer_id: string;
  car_id: string | null;
  /**
   * Numărul acordului VIU emis pentru programare.
   *
   * Trei valori, trei înţelesuri DIFERITE — şi asta contează:
   *   `'TD-2026-0007'` → are acord, ăsta e
   *   `null`           → am întrebat şi n-are
   *   `undefined`      → drumul ăsta nu întreabă (lista de pe fişa mașinii)
   *
   * Fără al treilea, „nu ştiu" s-ar citi ca „n-are" — clasa măsurată de mai
   * multe ori aici: un răspuns lipsă purtat mai departe ca răspuns negativ.
   *
   * 🟥 Coloana venea din `search_test_drives` de la bun început, dar goală pe
   * fiecare rând (`''::TEXT`) şi neînregistrată de mapper — o coloană moartă.
   * De pe 22 aug 2026 poartă numărul adevărat, fiindcă legătura
   * `contracts.test_drive_id` există. Filtrul „Acord" din listă se sprijină pe
   * ACELAŞI calcul, deci ce filtrezi e şi ce vezi.
   */
  acordNumar?: string | null;
  customer: {
    id: string;
    first_name: string | null;
    last_name: string | null;
    company_name: string | null;
    customer_type: string;
    phone: string;
    email: string;
  } | null;
  car: {
    id: string;
    make: string;
    model: string;
    year: number;
    stock_number: string;
  } | null;
  agent: {
    id: string;
    first_name: string | null;
    last_name: string | null;
    full_name: string;
  } | null;
  permissions: TestDrivePermissions;
}

export interface TestDrivePermissions {
  canEdit: boolean;
  canComplete: boolean;
  canDelete: boolean;
  isViewOnly: boolean;
}

export interface TestDriveFilters {
  statuses?: string[];
  agentIds?: string[];
  accord?: 'all' | 'signed' | 'unsigned';
  dateFrom?: string;
  dateTo?: string;
  search?: string;
  customerId?: string;
}

// Shape returned by `useUpcomingTestDrives` — a lighter projection than the
// full `TestDriveWithRelations` used by the main list/paginated queries.
export interface UpcomingTestDrive {
  id: string;
  test_drive_date: string | null;
  test_drive_route: string | null;
  status: string | null;
  customer: {
    first_name: string | null;
    last_name: string | null;
    company_name: string | null;
    customer_type: string;
    phone: string;
  } | null;
  car: {
    make: string;
    model: string;
    year: number;
    stock_number: string;
  } | null;
}

// ============================================================================
// Permission matrix
// ============================================================================

/**
 * Permission matrix for test drives:
 * | Who                        | Edit | Complete | Delete |
 * |----------------------------|------|----------|--------|
 * | Owner/admin                | YES  | YES      | YES    |
 * | Agent (assigned)           | YES  | YES      | YES    |
 * | Agent (not assigned)       | NO   | NO       | NO     |
 */
export function computeTestDrivePermissions(
  assignedAgentId: string | null,
  createdBy: string | null,
  profileId: string,
  role: string
): TestDrivePermissions {
  if (role === 'owner' || role === 'saas_admin') {
    return { canEdit: true, canComplete: true, canDelete: true, isViewOnly: false };
  }
  if (assignedAgentId === profileId || createdBy === profileId) {
    return { canEdit: true, canComplete: true, canDelete: true, isViewOnly: false };
  }
  return { canEdit: false, canComplete: false, canDelete: false, isViewOnly: true };
}

// ============================================================================
// Row mapper (RPC row → TestDriveWithRelations)
// ============================================================================

function mapRpcRowToTestDrive(
  row: Record<string, unknown>,
  profileId: string,
  role: string
): TestDriveWithRelations {
  return {
    id: row.id as string,
    created_at: row.created_at as string,
    updated_at: row.updated_at as string,
    test_drive_date: row.test_drive_date as string | null,
    test_drive_route: row.test_drive_route as string | null,
    test_drive_duration: row.test_drive_duration as number | null,
    test_drive_km_start: row.test_drive_km_start as number | null,
    test_drive_km_end: row.test_drive_km_end as number | null,
    test_drive_interested: row.test_drive_interested as boolean | null,
    assigned_agent_id: row.assigned_agent_id as string | null,
    status: row.status as string | null,
    test_drive_checklist: (row.test_drive_checklist as Record<string, boolean> | null) ?? null,
    customer_id: row.customer_id as string,
    car_id: row.car_id as string | null,
    // `''` din bază înseamnă „n-are acord" — se traduce în `null` aici, ca
    // ecranul să nu aibă de ales între „gol" şi „lipsă".
    acordNumar: (row.contract_number as string) || null,
    customer: row.customer_id
      ? {
          id: row.customer_id as string,
          first_name: row.customer_first_name as string | null,
          last_name: row.customer_last_name as string | null,
          company_name: row.customer_company_name as string | null,
          customer_type: row.customer_type as string,
          phone: row.customer_phone as string,
          email: row.customer_email as string,
        }
      : null,
    car: row.car_id
      ? {
          id: row.car_id as string,
          make: row.car_make as string,
          model: row.car_model as string,
          year: row.car_year as number,
          stock_number: row.car_stock_number as string,
        }
      : null,
    agent: row.assigned_agent_id
      ? {
          id: row.assigned_agent_id as string,
          first_name: row.agent_first_name as string | null,
          last_name: row.agent_last_name as string | null,
          full_name: row.agent_full_name as string,
        }
      : null,
    permissions: computeTestDrivePermissions(
      (row.assigned_agent_id as string | null) ?? null,
      (row.created_by as string | null) ?? null,
      profileId,
      role
    ),
  };
}

// ============================================================================
// Flat list query (RPC-backed, up to 500 rows)
// ============================================================================

export function useAllTestDrives(filters?: TestDriveFilters) {
  const { profile, role } = useAuth();
  const dealershipId = profile?.dealership_id;

  return useQuery({
    placeholderData: keepPreviousData,
    queryKey: [...queryKeys.allTestDrives, dealershipId, filters],
    queryFn: async () => {
      if (!dealershipId) return [];

      const { data, error } = await supabase.rpc('search_test_drives', {
        p_dealership_id: dealershipId,
        p_search: filters?.search || null,
        p_statuses: filters?.statuses?.length ? filters.statuses : null,
        p_agent_ids: filters?.agentIds?.length ? filters.agentIds : null,
        p_accord: filters?.accord || 'all',
        p_date_from: filters?.dateFrom || null,
        p_date_to: filters?.dateTo || null,
        p_customer_id: filters?.customerId || null,
        p_limit: 500,
        p_offset: 0,
      });

      if (error) throw error;

      return ((data || []) as Record<string, unknown>[]).map((row) =>
        mapRpcRowToTestDrive(row, profile?.id || '', role || '')
      );
    },
    enabled: !!dealershipId,
  });
}

// ============================================================================
// Server-paginated list (offset-based, cursor-derived from rows.length)
// ============================================================================

const TD_PAGE_SIZE = 25;

interface TdPage {
  rows: TestDriveWithRelations[];
  hasMore: boolean;
  offset: number;
  totalCount: number | null;
}

export interface UseAllTestDrivesPaginatedResult {
  data: TestDriveWithRelations[];
  isLoading: boolean;
  isFetchingNextPage: boolean;
  hasMore: boolean;
  loadMore: () => void;
  refetch: () => void;
  totalCount: number | null;
  error: Error | null;
}

export function useAllTestDrivesPaginated(
  filters?: TestDriveFilters
): UseAllTestDrivesPaginatedResult {
  const { profile, role } = useAuth();
  const dealershipId = profile?.dealership_id;

  const infiniteQuery = useInfiniteQuery<TdPage, Error>({
    queryKey: queryKeys.allTestDrivesPaginated(dealershipId, filters),
    staleTime: 5 * 60 * 1000,

    queryFn: async ({ pageParam }) => {
      const offset = (pageParam as number) ?? 0;
      const isFirstPage = offset === 0;

      if (!dealershipId) {
        return { rows: [], hasMore: false, offset: 0, totalCount: 0 };
      }

      // Fetch one extra to detect hasMore
      const { data, error } = await supabase.rpc('search_test_drives', {
        p_dealership_id: dealershipId,
        p_search: filters?.search || null,
        p_statuses: filters?.statuses?.length ? filters.statuses : null,
        p_agent_ids: filters?.agentIds?.length ? filters.agentIds : null,
        p_accord: filters?.accord || 'all',
        p_date_from: filters?.dateFrom || null,
        p_date_to: filters?.dateTo || null,
        p_customer_id: filters?.customerId || null,
        p_limit: TD_PAGE_SIZE + 1,
        p_offset: offset,
      });

      if (error) throw error;

      const rawRows = (data || []) as Record<string, unknown>[];
      const hasMore = rawRows.length > TD_PAGE_SIZE;
      const pageRows = hasMore ? rawRows.slice(0, TD_PAGE_SIZE) : rawRows;

      const rows = pageRows.map((row) => mapRpcRowToTestDrive(row, profile?.id || '', role || ''));

      // For total count on first page, do a separate count query
      let totalCount: number | null = null;
      if (isFirstPage) {
        // Approximate: use current page info. The RPC doesn't return count natively.
        // If we got less than a full page, total = offset + rows.length
        if (!hasMore) {
          totalCount = offset + rows.length;
        }
        // Otherwise we don't know the exact total — leave as null
      }

      return { rows, hasMore, offset: offset + rows.length, totalCount };
    },

    initialPageParam: 0,

    getNextPageParam: (lastPage): number | null => {
      if (!lastPage.hasMore) return null;
      return lastPage.offset;
    },

    enabled: !!dealershipId,
  });

  const data = useMemo(() => {
    if (!infiniteQuery.data?.pages) return [];
    return infiniteQuery.data.pages.flatMap((page) => page.rows);
  }, [infiniteQuery.data]);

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

// ============================================================================
// Upcoming test drives (dashboard widget, lighter projection)
// ============================================================================

const EXCLUDED_UPCOMING_STATUSES = ['cancelled', 'no_show'] as const;
const EXCLUDED_UPCOMING_STATUSES_FILTER = `(${EXCLUDED_UPCOMING_STATUSES.map((s) => `"${s}"`).join(',')})`;

export function useUpcomingTestDrives() {
  const { dealershipId } = useAuth();

  return useQuery({
    queryKey: queryKeys.upcomingTestDrives(dealershipId),
    queryFn: async () => {
      if (!dealershipId) return [];

      const todayStart = startOfDay(new Date()).toISOString();

      const { data, error } = await supabase
        .from('test_drives')
        .select(`
          id,
          test_drive_date,
          test_drive_route,
          status,
          customer:customers!test_drives_customer_id_fkey(first_name, last_name, company_name, customer_type, phone),
          car:cars!test_drives_car_id_fkey(make, model, year, stock_number)
        `)
        .eq('dealership_id', dealershipId)
        .gte('test_drive_date', todayStart)
        .not('status', 'in', EXCLUDED_UPCOMING_STATUSES_FILTER)
        .order('test_drive_date', { ascending: true })
        .limit(15);

      if (error) throw error;
      // Supabase's nested-FK join inference treats `customer`/`car` as union
      // shapes; runtime gives a single object. Double-cast is the accepted
      // workaround pending a typed-query helper across the codebase.
      return (data ?? []) as unknown as UpcomingTestDrive[];
    },
    enabled: !!dealershipId,
  });
}

// ============================================================================
// Test drives by car (car detail page)
// ============================================================================

export function useTestDrivesByCar(carId: string | undefined) {
  const { profile, role } = useAuth();
  const dealershipId = profile?.dealership_id;

  return useQuery({
    queryKey: queryKeys.testDrivesByCar(carId, dealershipId),
    queryFn: async () => {
      if (!carId || !dealershipId) return [];

      const { data, error } = await supabase
        .from('test_drives')
        .select(`
          id,
          created_at,
          updated_at,
          created_by,
          test_drive_date,
          test_drive_route,
          test_drive_duration,
          test_drive_km_start,
          test_drive_km_end,
          test_drive_interested,
          assigned_agent_id,
          status,
          test_drive_checklist,
          customer_id,
          car_id,
          customer:customers!test_drives_customer_id_fkey(id, first_name, last_name, company_name, customer_type, phone, email),
          car:cars!test_drives_car_id_fkey(id, make, model, year, stock_number),
          agent:profiles!test_drives_assigned_agent_id_profiles_fkey(id, first_name, last_name, full_name)
        `)
        .eq('dealership_id', dealershipId)
        .eq('car_id', carId)
        .order('test_drive_date', { ascending: false });

      if (error) throw error;

      return ((data || []) as Record<string, unknown>[]).map(
        (row): TestDriveWithRelations => mapSelectRowToTestDrive(row, profile?.id || '', role || '')
      );
    },
    enabled: !!carId && !!dealershipId,
  });
}

// ============================================================================
// Typed mapper for plain `select()` rows with nested join objects.
// Distinct from `mapRpcRowToTestDrive` which expects flat RPC columns
// (customer_first_name, car_make, ...) instead of nested `customer:{...}`.
// ============================================================================

function mapSelectRowToTestDrive(
  row: Record<string, unknown>,
  profileId: string,
  role: string
): TestDriveWithRelations {
  const customer = row.customer as
    | {
        id: string;
        first_name: string | null;
        last_name: string | null;
        company_name: string | null;
        customer_type: string;
        phone: string;
        email: string;
      }
    | null
    | undefined;
  const car = row.car as
    | { id: string; make: string; model: string; year: number; stock_number: string }
    | null
    | undefined;
  const agent = row.agent as
    | { id: string; first_name: string | null; last_name: string | null; full_name: string }
    | null
    | undefined;

  return {
    id: row.id as string,
    created_at: row.created_at as string,
    updated_at: row.updated_at as string,
    test_drive_date: row.test_drive_date as string | null,
    test_drive_route: row.test_drive_route as string | null,
    test_drive_duration: row.test_drive_duration as number | null,
    test_drive_km_start: row.test_drive_km_start as number | null,
    test_drive_km_end: row.test_drive_km_end as number | null,
    test_drive_interested: row.test_drive_interested as boolean | null,
    assigned_agent_id: (row.assigned_agent_id as string | null) ?? null,
    status: row.status as string | null,
    test_drive_checklist: (row.test_drive_checklist as Record<string, boolean> | null) ?? null,
    customer_id: row.customer_id as string,
    car_id: (row.car_id as string | null) ?? null,
    customer: customer ?? null,
    car: car ?? null,
    agent: agent ?? null,
    permissions: computeTestDrivePermissions(
      (row.assigned_agent_id as string | null) ?? null,
      (row.created_by as string | null) ?? null,
      profileId,
      role
    ),
  };
}
