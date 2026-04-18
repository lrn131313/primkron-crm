import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { logActivity } from '@/lib/activityLogger';
import { queryKeys } from '@/lib/queryKeys';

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
  notes: string | null;
  customer_feedback: string | null;
  test_drive_checklist: Record<string, boolean> | null;
  contract_id: string | null;
  customer_id: string;
  car_id: string | null;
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

export interface TestDriveFilters {
  statuses?: string[];
  agentIds?: string[];
  accord?: 'all' | 'signed' | 'unsigned';
  dateFrom?: string;
  dateTo?: string;
  search?: string;
  customerId?: string;
}

export interface TestDriveKPIs {
  total: number;
  scheduled: number;
  completed: number;
  cancelled: number;
  no_show: number;
}

// Extended interface for detail page (richer customer + car data)
export interface TestDriveDetail extends Omit<TestDriveWithRelations, 'customer' | 'car'> {
  customer: {
    id: string;
    first_name: string | null;
    last_name: string | null;
    company_name: string | null;
    customer_type: string;
    phone: string;
    email: string;
    city: string;
    county: string | null;
    cnp: string | null;
    cui: string | null;
    representative_cnp: string | null;
    representative_id_series: string | null;
    representative_id_number: string | null;
    lead_status: string | null;
    representative_first_name: string | null;
    representative_last_name: string | null;
  } | null;
  car: {
    id: string;
    make: string;
    model: string;
    year: number;
    stock_number: string;
    vin: string;
    registration_number: string | null;
    engine: string | null;
    horsepower: number | null;
    transmission: string | null;
    fuel_type: string | null;
    mileage: number | null;
    color_exterior: string | null;
    status: string | null;
    list_price: number | null;
    primary_image_url: string | null;
    vehicle_condition: string;
  } | null;
}

export function useTestDriveById(id: string | undefined) {
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;

  return useQuery({
    queryKey: ['test-drive', id, dealershipId],
    queryFn: async () => {
      if (!dealershipId || !id) return null;

      const { data, error } = await supabase
        .from('test_drives')
        .select(`
          id,
          created_at,
          updated_at,
          test_drive_date,
          test_drive_route,
          test_drive_duration,
          test_drive_km_start,
          test_drive_km_end,
          test_drive_interested,
          assigned_agent_id,
          status,
          notes,
          customer_feedback,
          test_drive_checklist,
          contract_id,
          customer_id,
          car_id,
          created_by,
          customer:customers!test_drives_customer_id_fkey(id, first_name, last_name, company_name, customer_type, phone, email, city, county, cnp, cui, representative_cnp, representative_id_series, representative_id_number, lead_status, representative_first_name, representative_last_name),
          car:cars!test_drives_car_id_fkey(id, make, model, year, stock_number, vin, registration_number, engine, horsepower, transmission, fuel_type, mileage, color_exterior, status, list_price, primary_image_url, vehicle_condition),
          agent:profiles!test_drives_assigned_agent_id_profiles_fkey(id, first_name, last_name, full_name)
        `)
        .eq('id', id)
        .eq('dealership_id', dealershipId)
        .single();

      if (error) throw error;
      return data as unknown as TestDriveDetail;
    },
    enabled: !!dealershipId && !!id,
  });
}

export function useAllTestDrives(filters?: TestDriveFilters) {
  const { profile, role } = useAuth();
  const dealershipId = profile?.dealership_id;

  return useQuery({
    placeholderData: keepPreviousData,
    queryKey: ['all-test-drives', dealershipId, filters],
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
      } as Record<string, unknown>);

      if (error) throw error;

      // Reshape flat RPC rows into nested TestDriveWithRelations
      return ((data || []) as Record<string, unknown>[]).map(
        (row): TestDriveWithRelations => ({
          id: row.id,
          created_at: row.created_at,
          updated_at: row.updated_at,
          test_drive_date: row.test_drive_date,
          test_drive_route: row.test_drive_route,
          test_drive_duration: row.test_drive_duration,
          test_drive_km_start: row.test_drive_km_start,
          test_drive_km_end: row.test_drive_km_end,
          test_drive_interested: row.test_drive_interested,
          assigned_agent_id: row.assigned_agent_id,
          status: row.status,
          notes: row.notes,
          customer_feedback: (row.customer_feedback as string | null) ?? null,
          test_drive_checklist:
            (row.test_drive_checklist as Record<string, boolean> | null) ?? null,
          contract_id: (row.contract_id as string | null) ?? null,
          customer_id: row.customer_id,
          car_id: row.car_id,
          customer: row.customer_id
            ? {
                id: row.customer_id,
                first_name: row.customer_first_name,
                last_name: row.customer_last_name,
                company_name: row.customer_company_name,
                customer_type: row.customer_type,
                phone: row.customer_phone,
                email: row.customer_email,
              }
            : null,
          car: row.car_id
            ? {
                id: row.car_id,
                make: row.car_make,
                model: row.car_model,
                year: row.car_year,
                stock_number: row.car_stock_number,
              }
            : null,
          agent: row.assigned_agent_id
            ? {
                id: row.assigned_agent_id,
                first_name: row.agent_first_name,
                last_name: row.agent_last_name,
                full_name: row.agent_full_name,
              }
            : null,
          permissions: computeTestDrivePermissions(
            row.assigned_agent_id as string | null,
            (row.created_by as string | null) ?? null,
            profile?.id || '',
            role || ''
          ),
        })
      );
    },
    enabled: !!dealershipId,
  });
}

// ============================================================================
// SERVER-PAGINATED HOOK (offset-based via existing RPC)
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
    queryKey: ['all-test-drives', 'paginated', dealershipId, filters],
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
      } as Record<string, unknown>);

      if (error) throw error;

      const rawRows = (data || []) as Record<string, unknown>[];
      const hasMore = rawRows.length > TD_PAGE_SIZE;
      const pageRows = hasMore ? rawRows.slice(0, TD_PAGE_SIZE) : rawRows;

      const rows = pageRows.map(
        (row): TestDriveWithRelations => ({
          id: row.id,
          created_at: row.created_at,
          updated_at: row.updated_at,
          test_drive_date: row.test_drive_date,
          test_drive_route: row.test_drive_route,
          test_drive_duration: row.test_drive_duration,
          test_drive_km_start: row.test_drive_km_start,
          test_drive_km_end: row.test_drive_km_end,
          test_drive_interested: row.test_drive_interested,
          assigned_agent_id: row.assigned_agent_id,
          status: row.status,
          notes: row.notes,
          customer_feedback: (row.customer_feedback as string | null) ?? null,
          test_drive_checklist:
            (row.test_drive_checklist as Record<string, boolean> | null) ?? null,
          contract_id: (row.contract_id as string | null) ?? null,
          customer_id: row.customer_id,
          car_id: row.car_id,
          customer: row.customer_id
            ? {
                id: row.customer_id,
                first_name: row.customer_first_name,
                last_name: row.customer_last_name,
                company_name: row.customer_company_name,
                customer_type: row.customer_type,
                phone: row.customer_phone,
                email: row.customer_email,
              }
            : null,
          car: row.car_id
            ? {
                id: row.car_id,
                make: row.car_make,
                model: row.car_model,
                year: row.car_year,
                stock_number: row.car_stock_number,
              }
            : null,
          agent: row.assigned_agent_id
            ? {
                id: row.assigned_agent_id,
                first_name: row.agent_first_name,
                last_name: row.agent_last_name,
                full_name: row.agent_full_name,
              }
            : null,
          permissions: computeTestDrivePermissions(
            row.assigned_agent_id as string | null,
            (row.created_by as string | null) ?? null,
            profile?.id || '',
            role || ''
          ),
        })
      );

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

export function useTestDriveKPIs() {
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;

  return useQuery({
    queryKey: ['test-drive-kpis', dealershipId],
    queryFn: async (): Promise<TestDriveKPIs> => {
      if (!dealershipId) return { total: 0, scheduled: 0, completed: 0, cancelled: 0, no_show: 0 };

      const { data, error } = await supabase.rpc('get_test_drive_kpis', {
        p_dealership_id: dealershipId,
      });

      if (error) throw error;

      const row = Array.isArray(data) ? data[0] : data;
      return {
        total: Number(row?.total ?? 0),
        scheduled: Number(row?.scheduled ?? 0),
        completed: Number(row?.completed ?? 0),
        cancelled: Number(row?.cancelled ?? 0),
        no_show: Number(row?.no_show ?? 0),
      };
    },
    enabled: !!dealershipId,
  });
}

export interface TestDriveUpdateInput {
  id: string;
  test_drive_date?: string | null;
  test_drive_route?: string | null;
  test_drive_duration?: number | null;
  test_drive_km_start?: number | null;
  test_drive_km_end?: number | null;
  test_drive_interested?: boolean | null;
  notes?: string | null;
  status?: string;
  car_id?: string | null;
  assigned_agent_id?: string | null;
}

export interface TestDriveCreateInput {
  customer_id: string;
  car_id?: string | null;
  assigned_agent_id?: string | null;
  test_drive_date?: string | null;
  test_drive_route?: string | null;
  test_drive_duration?: number | null;
  test_drive_km_start?: number | null;
  test_drive_km_end?: number | null;
  notes?: string | null;
  customer_feedback?: string | null;
  status?: string;
  test_drive_interested?: boolean | null;
}

export function useCreateTestDrive() {
  const queryClient = useQueryClient();
  const { profile } = useAuth();

  return useMutation({
    mutationFn: async (input: TestDriveCreateInput) => {
      if (!profile?.dealership_id) throw new Error('Dealership ID is required');
      if (!input.car_id) throw new Error('Car ID is required');

      const { data, error } = await supabase.rpc('schedule_test_drive', {
        p_customer_id: input.customer_id,
        p_car_id: input.car_id,
        p_test_drive_date: input.test_drive_date || new Date().toISOString(),
        p_notes: input.notes || null,
      });
      if (error) throw error;

      const result = data as { id: string; status: string };

      // Insert notes via RPC (notes and feedback are separate from scheduling)
      if (profile?.id) {
        try {
          if (input.notes?.trim()) {
            await supabase.rpc('add_test_drive_note', {
              p_test_drive_id: result.id,
              p_content: input.notes.trim(),
              p_note_type: 'note',
            });
          }
          if (input.customer_feedback?.trim()) {
            await supabase.rpc('add_test_drive_note', {
              p_test_drive_id: result.id,
              p_content: input.customer_feedback.trim(),
              p_note_type: 'feedback',
            });
          }
        } catch (e) {
          console.error('Failed to insert test drive notes:', e);
          toast.warning('Test drive creat, dar notele nu au putut fi salvate');
        }
      }

      return { ...result, customer_id: input.customer_id, car_id: input.car_id };
    },
    onSuccess: async (data) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.testDrives });
      queryClient.invalidateQueries({ queryKey: queryKeys.allTestDrives });
      queryClient.invalidateQueries({ queryKey: ['test-drive-kpis'] });
      queryClient.invalidateQueries({ queryKey: ['test-drives-by-car'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.calendarEvents });
      queryClient.invalidateQueries({ queryKey: ['upcoming-test-drives'] });
      if (data?.car_id) {
        queryClient.invalidateQueries({ queryKey: ['active-test-drive-for-car', data.car_id] });
      }
      toast.success('Test drive programat cu succes');
      // Activity logged by RPC — just invalidate caches
      if (data?.customer_id) {
        queryClient.invalidateQueries({
          queryKey: queryKeys.customerActivityLog(data.customer_id),
        });
      }
      if (data?.car_id) {
        queryClient.invalidateQueries({ queryKey: queryKeys.carActivityLog(data.car_id) });
      }
      queryClient.invalidateQueries({ queryKey: ['test-drive-activity'] });
      if (data?.id) {
        queryClient.invalidateQueries({ queryKey: ['test-drive-notes', data.id] });
      }
    },
    onError: (error: Error) => {
      toast.error(`Eroare: ${error.message}`);
    },
  });
}

export function useUpdateTestDrive() {
  const queryClient = useQueryClient();
  const { profile } = useAuth();

  return useMutation({
    mutationFn: async ({ id, ...updates }: TestDriveUpdateInput) => {
      if (!profile?.dealership_id) throw new Error('Dealership ID is required');
      const { data, error } = await supabase
        .from('test_drives')
        .update({ ...updates, updated_at: new Date().toISOString() } as Record<string, unknown>)
        .eq('id', id)
        .eq('dealership_id', profile.dealership_id)
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onMutate: async ({ id, ...updates }) => {
      // Cancel outgoing refetches so they don't overwrite optimistic update
      await queryClient.cancelQueries({ queryKey: ['test-drive', id, profile?.dealership_id] });

      // Snapshot previous value
      const previous = queryClient.getQueryData(['test-drive', id, profile?.dealership_id]);

      // Optimistically update the cache
      queryClient.setQueryData(
        ['test-drive', id, profile?.dealership_id],
        (old: Record<string, unknown> | undefined) => {
          if (!old) return old;
          return { ...old, ...updates, updated_at: new Date().toISOString() };
        }
      );

      return { previous, id };
    },
    onError: (_err, _vars, context) => {
      // Rollback on error
      if (context?.previous) {
        queryClient.setQueryData(
          ['test-drive', context.id, profile?.dealership_id],
          context.previous
        );
      }
      toast.error('Eroare la actualizarea test drive-ului');
    },
    onSuccess: async (data) => {
      const td = data as { id?: string; customer_id?: string; car_id?: string } | null;
      toast.success('Test drive actualizat');
      if (profile) {
        await logActivity({
          actionType: 'test_drive_updated',
          entityType: 'test_drive',
          entityId: td?.id,
          customerId: td?.customer_id || undefined,
          carId: td?.car_id || undefined,
          description: 'Test drive actualizat',
        });
      }
    },
    onSettled: (data) => {
      const td = data as { customer_id?: string; car_id?: string } | null;
      queryClient.invalidateQueries({ queryKey: ['test-drive'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.allTestDrives });
      queryClient.invalidateQueries({ queryKey: ['upcoming-test-drives'] });
      queryClient.invalidateQueries({ queryKey: ['test-drive-kpis'] });
      queryClient.invalidateQueries({ queryKey: ['test-drives-by-car'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.contracts });
      queryClient.invalidateQueries({ queryKey: queryKeys.calendarEvents });
      queryClient.invalidateQueries({ queryKey: ['test-drive-activity'] });
      if (td?.customer_id) {
        queryClient.invalidateQueries({
          queryKey: queryKeys.customerActivityLog(td.customer_id),
        });
      }
      if (td?.car_id) {
        queryClient.invalidateQueries({ queryKey: queryKeys.carActivityLog(td.car_id) });
      }
    },
  });
}

export function useUpdateTestDriveStatus() {
  const queryClient = useQueryClient();
  const { profile } = useAuth();

  return useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      if (!profile?.dealership_id) throw new Error('Dealership ID is required');

      let usedRpc = false;

      switch (status) {
        case 'cancelled': {
          const { data: cancelData, error: cancelErr } = await supabase.rpc('cancel_test_drive', {
            p_test_drive_id: id,
            p_reason: null,
          });
          if (cancelErr) throw cancelErr;
          usedRpc = true;
          break;
        }

        case 'no_show': {
          const { data: _noShowData, error: noShowErr } = await supabase.rpc('no_show_test_drive', {
            p_test_drive_id: id,
          });
          if (noShowErr) throw noShowErr;
          usedRpc = true;
          break;
        }

        case 'in_progress':
        case 'completed': {
          // check_in/complete RPCs require km_start/km_end params not available here.
          // Fall back to direct update (proper RPC calls happen via detail page UI).
          const { data: directData, error: directErr } = await supabase
            .from('test_drives')
            .update({ status, updated_at: new Date().toISOString() })
            .eq('id', id)
            .eq('dealership_id', profile.dealership_id)
            .select('id, customer_id, car_id')
            .single();
          if (directErr) throw directErr;
          if (!directData) throw new Error('Test drive-ul nu a fost găsit');
          return { ...directData, _usedRpc: false };
        }

        default:
          throw new Error(`Unknown status: ${status}`);
      }

      // For RPC calls, refetch to get customer_id/car_id for cache invalidation
      const { data: td, error: fetchErr } = await supabase
        .from('test_drives')
        .select('id, customer_id, car_id')
        .eq('id', id)
        .single();
      if (fetchErr) throw fetchErr;
      return { ...td, _usedRpc: usedRpc };
    },
    onSuccess: async (data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['test-drive'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.allTestDrives });
      queryClient.invalidateQueries({ queryKey: ['upcoming-test-drives'] });
      queryClient.invalidateQueries({ queryKey: ['test-drive-kpis'] });
      queryClient.invalidateQueries({ queryKey: ['test-drives-by-car'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.contracts });
      queryClient.invalidateQueries({ queryKey: queryKeys.calendarEvents });
      toast.success('Status actualizat cu succes');
      // Only log activity client-side for direct write cases (RPC logs internally)
      if (!data?._usedRpc && profile) {
        const statusLabels: Record<string, string> = {
          scheduled: 'Programat',
          completed: 'Finalizat',
          cancelled: 'Anulat',
          no_show: 'Neprezentat',
        };
        const label = statusLabels[variables.status] || variables.status;
        await logActivity({
          actionType: 'test_drive_status_changed',
          entityType: 'test_drive',
          entityId: variables.id,
          customerId: data?.customer_id || undefined,
          description: `Test drive status: ${label}`,
          metadata: { new_status: variables.status },
        });
      }
      queryClient.invalidateQueries({ queryKey: ['test-drive-activity'] });
      if (data?.customer_id) {
        queryClient.invalidateQueries({
          queryKey: queryKeys.customerActivityLog(data.customer_id),
        });
      }
      if (data?.car_id) {
        queryClient.invalidateQueries({ queryKey: queryKeys.carActivityLog(data.car_id) });
        queryClient.invalidateQueries({ queryKey: ['active-test-drive-for-car', data.car_id] });
      }
    },
    onError: () => {
      toast.error('Eroare la actualizarea statusului');
    },
  });
}

export function useUpdateTestDriveKmEnd() {
  const queryClient = useQueryClient();
  const { profile } = useAuth();

  return useMutation({
    mutationFn: async ({ id, km_end }: { id: string; km_end: number }) => {
      if (!profile?.dealership_id) throw new Error('Dealership ID is required');
      const { data, error } = await supabase
        .from('test_drives')
        .update({ test_drive_km_end: km_end, updated_at: new Date().toISOString() } as Record<
          string,
          unknown
        >)
        .eq('id', id)
        .eq('dealership_id', profile.dealership_id)
        .select('id, customer_id, car_id')
        .single();

      if (error) throw error;
      if (!data) throw new Error('Test drive-ul nu a fost găsit');
      return data;
    },
    onSuccess: async (data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['test-drive'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.allTestDrives });
      queryClient.invalidateQueries({ queryKey: ['test-drive-kpis'] });
      queryClient.invalidateQueries({ queryKey: ['test-drives-by-car'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.calendarEvents });
      toast.success('KM final salvat cu succes');
      if (profile) {
        await logActivity({
          actionType: 'test_drive_km_end_updated',
          entityType: 'test_drive',
          entityId: variables.id,
          customerId: data?.customer_id || undefined,
          description: `KM final completat: ${variables.km_end.toLocaleString('ro-RO')} km`,
          metadata: { km_end: variables.km_end },
        });
        queryClient.invalidateQueries({ queryKey: ['test-drive-activity'] });
        if (data?.customer_id) {
          queryClient.invalidateQueries({
            queryKey: queryKeys.customerActivityLog(data.customer_id),
          });
        }
        if (data?.car_id) {
          queryClient.invalidateQueries({ queryKey: queryKeys.carActivityLog(data.car_id) });
        }
      }
    },
    onError: () => {
      toast.error('Eroare la salvarea KM final');
    },
  });
}

export function useUpdateTestDriveInterested() {
  const queryClient = useQueryClient();
  const { profile } = useAuth();

  return useMutation({
    mutationFn: async ({ id, interested }: { id: string; interested: boolean }) => {
      if (!profile?.dealership_id) throw new Error('Dealership ID is required');
      const { data, error } = await supabase
        .from('test_drives')
        .update({
          test_drive_interested: interested,
          updated_at: new Date().toISOString(),
        } as Record<string, unknown>)
        .eq('id', id)
        .eq('dealership_id', profile.dealership_id)
        .select('id, customer_id, car_id')
        .single();

      if (error) throw error;
      if (!data) throw new Error('Test drive-ul nu a fost găsit');
      return data;
    },
    onMutate: async ({ id, interested }) => {
      // Cancel outgoing refetches so they don't overwrite optimistic update
      await queryClient.cancelQueries({ queryKey: ['test-drive', id, profile?.dealership_id] });

      // Snapshot previous value
      const previous = queryClient.getQueryData(['test-drive', id, profile?.dealership_id]);

      // Optimistically update the cache
      queryClient.setQueryData(
        ['test-drive', id, profile?.dealership_id],
        (old: Record<string, unknown> | undefined) => {
          if (!old) return old;
          return {
            ...old,
            test_drive_interested: interested,
            updated_at: new Date().toISOString(),
          };
        }
      );

      return { previous, id };
    },
    onError: (_err, _vars, context) => {
      // Rollback on error
      if (context?.previous) {
        queryClient.setQueryData(
          ['test-drive', context.id, profile?.dealership_id],
          context.previous
        );
      }
      toast.error('Eroare la actualizare');
    },
    onSuccess: async (data, variables) => {
      toast.success('Interes actualizat');
      if (profile) {
        await logActivity({
          actionType: 'test_drive_interested_toggled',
          entityType: 'test_drive',
          entityId: variables.id,
          customerId: data?.customer_id || undefined,
          description: variables.interested ? 'Marcat ca interesat' : 'Marcat ca neinteresat',
          metadata: { interested: variables.interested },
        });
        queryClient.invalidateQueries({ queryKey: ['test-drive-activity'] });
        if (data?.customer_id) {
          queryClient.invalidateQueries({
            queryKey: queryKeys.customerActivityLog(data.customer_id),
          });
        }
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['test-drive'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.allTestDrives });
      queryClient.invalidateQueries({ queryKey: ['test-drive-kpis'] });
      queryClient.invalidateQueries({ queryKey: ['test-drives-by-car'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.calendarEvents });
    },
  });
}

// --- Error code mapping (server → Romanian) ---

const TD_ERROR_MESSAGES: Record<string, string> = {
  TD_ACTIVE_CAR_CONFLICT: 'Mașina selectată are deja un test drive activ.',
  TD_CAR_REQUIRED: 'Selectați o mașină pentru a programa test drive-ul.',
  TD_FORBIDDEN: 'Nu aveți permisiunea necesară.',
  TD_NOT_FOUND: 'Test drive-ul nu a fost găsit.',
  TD_CAR_SOLD: 'Nu se poate programa test drive pentru o mașină vândută.',
  // RPC error messages
  'Test drive not found or access denied': 'Test drive-ul nu a fost găsit.',
  'Invalid status transition': 'Tranziția de status nu este permisă.',
  'Car is currently in use': 'Mașina este în uz la un alt test drive.',
  'Customer not found or access denied': 'Clientul nu a fost găsit.',
  'Can only reschedule a scheduled': 'Se poate reprograma doar un test drive programat.',
};

function mapTestDriveError(error: unknown): string {
  const msg = error instanceof Error ? error.message : String(error);
  // Check for RPC error codes embedded in the message
  for (const [code, label] of Object.entries(TD_ERROR_MESSAGES)) {
    if (msg.includes(code)) return label;
  }
  return 'Eroare la programarea test drive-ului';
}

// --- Pre-check: active TD for a given car ---

export interface ActiveTestDriveInfo {
  id: string;
  customer_id: string;
  customer_first_name: string | null;
  customer_last_name: string | null;
  customer_company_name: string | null;
  customer_type: string | null;
  car_id: string;
  assigned_agent_id: string | null;
  agent_full_name: string | null;
  test_drive_date: string | null;
  status: string;
}

export function useActiveTestDriveForCar(carId: string | undefined) {
  const { profile } = useAuth();

  return useQuery({
    queryKey: ['active-test-drive-for-car', carId, profile?.dealership_id],
    queryFn: async () => {
      if (!profile?.dealership_id || !carId) return null;
      const { data, error } = await supabase.rpc('get_active_test_drive_for_car', {
        p_dealership_id: profile.dealership_id,
        p_car_id: carId,
      });
      if (error) throw error;
      return (data && data.length > 0 ? data[0] : null) as ActiveTestDriveInfo | null;
    },
    enabled: !!profile?.dealership_id && !!carId,
  });
}

// --- Create or Replace test drive via RPC ---

interface CreateOrReplaceInput {
  customer_id: string;
  car_id: string;
  assigned_agent_id?: string;
  test_drive_date?: string;
  test_drive_route?: string;
  test_drive_duration?: number;
  test_drive_km_start?: number;
  notes?: string;
  customer_feedback?: string;
  force_replace?: boolean;
}

export function useCreateOrReplaceTestDrive() {
  const queryClient = useQueryClient();
  const { profile } = useAuth();

  return useMutation({
    mutationFn: async (input: CreateOrReplaceInput) => {
      if (!profile?.dealership_id) throw new Error('Dealership ID is required');
      const { data, error } = await supabase.rpc('create_or_replace_test_drive', {
        p_dealership_id: profile.dealership_id,
        p_customer_id: input.customer_id,
        p_car_id: input.car_id,
        p_assigned_agent_id: input.assigned_agent_id || null,
        p_test_drive_date: input.test_drive_date || null,
        p_test_drive_route: input.test_drive_route || null,
        p_test_drive_duration: input.test_drive_duration ?? null,
        p_test_drive_km_start: input.test_drive_km_start ?? null,
        p_notes: input.notes || null,
        p_force_replace: input.force_replace || false,
        p_customer_feedback: input.customer_feedback || null,
      });
      if (error) throw error;
      return data as { id: string; replaced_id: string | null; status: string };
    },
    onSuccess: async (data, input) => {
      // Invalidate all relevant caches
      queryClient.invalidateQueries({ queryKey: queryKeys.testDrives });
      queryClient.invalidateQueries({ queryKey: queryKeys.allTestDrives });
      queryClient.invalidateQueries({ queryKey: ['test-drive-kpis'] });
      queryClient.invalidateQueries({ queryKey: ['test-drives-by-car'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.calendarEvents });
      queryClient.invalidateQueries({ queryKey: ['upcoming-test-drives'] });
      queryClient.invalidateQueries({ queryKey: ['active-test-drive-for-car', input.car_id] });
      queryClient.invalidateQueries({ queryKey: ['test-drives-by-car', input.car_id] });

      if (data.replaced_id) {
        toast.success('Test drive înlocuit cu succes');
      } else {
        toast.success('Test drive programat cu succes');
      }

      // Activity is logged by the RPC itself, just invalidate activity caches
      if (input.customer_id) {
        queryClient.invalidateQueries({
          queryKey: queryKeys.customerActivityLog(input.customer_id),
        });
      }
      queryClient.invalidateQueries({ queryKey: queryKeys.carActivityLog(input.car_id) });
      queryClient.invalidateQueries({ queryKey: ['test-drive-activity'] });

      // Notes are now inserted atomically by the RPC — just invalidate cache
      if (input.notes?.trim() || input.customer_feedback?.trim()) {
        queryClient.invalidateQueries({ queryKey: ['test-drive-notes', data.id] });
      }
    },
    onError: (error: Error) => {
      const message = mapTestDriveError(error);
      // Don't show toast for conflict — frontend handles it with dialog
      if (!error.message.includes('TD_ACTIVE_CAR_CONFLICT')) {
        toast.error(message);
      }
    },
  });
}

export function useDeleteTestDrive() {
  const queryClient = useQueryClient();
  const { profile } = useAuth();

  return useMutation({
    mutationFn: async (id: string) => {
      if (!profile?.dealership_id) throw new Error('Nu se poate șterge test drive-ul');
      const { data, error } = await supabase
        .from('test_drives')
        .delete()
        .eq('id', id)
        .eq('dealership_id', profile.dealership_id)
        .select('id, customer_id, car_id')
        .single();

      if (error) throw error;
      if (!data) throw new Error('Nu se poate șterge test drive-ul');
      return data;
    },
    onSuccess: async (data, id) => {
      queryClient.invalidateQueries({ queryKey: ['test-drive'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.allTestDrives });
      queryClient.invalidateQueries({ queryKey: ['upcoming-test-drives'] });
      queryClient.invalidateQueries({ queryKey: ['test-drive-kpis'] });
      queryClient.invalidateQueries({ queryKey: ['test-drives-by-car'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.contracts });
      queryClient.invalidateQueries({ queryKey: queryKeys.calendarEvents });
      toast.success('Test drive șters');
      if (profile) {
        await logActivity({
          actionType: 'test_drive_deleted',
          entityType: 'test_drive',
          entityId: id,
          customerId: data?.customer_id || undefined,
          description: 'Test drive șters',
        });
        if (data?.customer_id) {
          queryClient.invalidateQueries({
            queryKey: queryKeys.customerActivityLog(data.customer_id),
          });
        }
        if (data?.car_id) {
          queryClient.invalidateQueries({ queryKey: queryKeys.carActivityLog(data.car_id) });
          queryClient.invalidateQueries({ queryKey: ['active-test-drive-for-car', data.car_id] });
        }
      }
    },
    onError: () => {
      toast.error('Eroare la ștergerea test drive-ului');
    },
  });
}
