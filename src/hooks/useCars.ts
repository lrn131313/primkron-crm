import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useCurrentBranch } from '@/components/layout/BranchSelector';
import type { DeleteBlocker } from '@/components/shared/DeleteBlockersList';
import { useAuth } from '@/hooks/useAuth';
import {
  type ServerFilter,
  type ServerPaginatedResult,
  useServerPaginatedQuery,
} from '@/hooks/useServerPaginatedQuery';
import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';
import { SALES_CONTRACT_TYPES } from '@/lib/documentTypeGroups';
import { queryKeys } from '@/lib/queryKeys';
import { normalize } from '@/lib/utils';

export async function checkIncidentServiceOrder(carId: string): Promise<string | null> {
  const { data } = await supabase
    .from('test_drive_incidents')
    .select('service_order_id')
    .eq('car_id', carId)
    .not('service_order_id', 'is', null)
    .limit(1);

  if (!data?.[0]?.service_order_id) return null;

  const { data: so } = await supabase
    .from('service_orders')
    .select('id, status')
    .eq('id', data[0].service_order_id)
    .in('status', ['scheduled', 'in_service'])
    .maybeSingle();

  return so?.id || null;
}

export async function checkSoldContracts(carId: string, dealershipId: string): Promise<number> {
  const { count } = await supabase
    .from('contracts')
    .select('id', { count: 'exact', head: true })
    .eq('car_id', carId)
    .eq('dealership_id', dealershipId)
    .eq('status', 'signed')
    .in('document_type', SALES_CONTRACT_TYPES);
  return count ?? 0;
}

export async function revertSoldCascade(carId: string, dealershipId: string) {
  const { data, error } = await supabase.rpc('revert_sold_car_cascade', {
    p_car_id: carId,
    p_dealership_id: dealershipId,
  });
  if (error) throw error;
  return data;
}

// ── Delete impact preview (powers DeleteCarDialog) ─────────────────────────
export interface CarDeleteImpact {
  // CASCADE — deleted with the car
  documents: number;
  notes: number;
  images: number;
  reservations: number;
  past_reservations: number;
  price_history: number;
  shares: number;
  // SET NULL — kept, link removed
  contracts_unlinked: number;
  tasks_unlinked: number;
  test_drives_unlinked: number;
  pipeline_unlinked: number;
  trade_in_unlinked: number;
  incidents_unlinked: number;
  activity_entries: number;
  // RESTRICT — block deletion
  blocking_sales: number;
  blocking_service_orders: number;
  can_delete: boolean;
}

export function useCarDeleteImpact(carId: string | null) {
  return useQuery({
    queryKey: ['car-delete-impact', carId],
    enabled: !!carId,
    staleTime: 0,
    gcTime: 0,
    queryFn: async (): Promise<CarDeleteImpact> => {
      if (!carId) throw new Error('carId required');
      const { data, error } = await supabase.rpc('get_car_delete_impact', {
        p_car_id: carId,
      });
      if (error) throw error;
      return data as unknown as CarDeleteImpact;
    },
  });
}

export function useCarDeleteBlockers(carId: string | null) {
  return useQuery({
    queryKey: ['car-delete-blockers', carId],
    enabled: !!carId,
    staleTime: 0,
    gcTime: 0,
    queryFn: async (): Promise<DeleteBlocker[]> => {
      if (!carId) throw new Error('carId required');
      const { data, error } = await supabase.rpc('get_car_delete_blockers', {
        p_car_id: carId,
      });
      if (error) throw error;
      return (data ?? []) as unknown as DeleteBlocker[];
    },
  });
}

export type CarRow = Database['public']['Tables']['cars']['Row'];
export type Car = CarRow & {
  reserved_customer?: {
    id: string;
    first_name: string | null;
    last_name: string | null;
    company_name: string | null;
    customer_type: string;
    phone: string | null;
  } | null;
};
export type CarInsert = Database['public']['Tables']['cars']['Insert'];
export type CarUpdate = Database['public']['Tables']['cars']['Update'];

export interface CarsFilters {
  search?: string;
  status?: string[];
  condition?: string;
  make?: string[];
  yearFrom?: number;
  yearTo?: number;
  priceMin?: number;
  priceMax?: number;
  ageRange?: string[];
  /**
   * Cine a introdus rândul (`added_by`). Patronul taie orice listă pe agent.
   *
   * 🟥 Eticheta din interfaţă e „Introdusă de", nu „Agent" — şi asta e voit.
   * O maşină din curte nu e „a" nimănui; e a dealershipului. Cine a tastat-o
   * spune mai puţin decât „cine răspunde de ea", dar e singurul om pe care îl
   * ştie masa asta. O etichetă care promite mai mult decât e ar fi o minciună
   * mică pe care omul o descoperă abia când numărul nu-i iese.
   */
  agentIds?: string[];
}

/**
 * „E vreun filtru pus?" — citit din OBIECT, nu dintr-o listă ţinută minte.
 *
 * Lista goală scria „Nu există maşini în inventar. Adaugă prima maşină" chiar
 * şi când dealerul avea 48 şi doar filtrase pe un coleg fără maşini. E a treia
 * oară în aceeaşi zi când găsesc mesajul ăsta: la facturi, la service, aici.
 *
 * Comparaţie: cauţi în magazie doar cutiile roşii, nu găseşti niciuna, iar
 * magazia îţi spune „eşti nou, n-ai marfă".
 *
 * Perechile ei: `areFiltreActive` (facturi), `areFiltreServiceActive`.
 */
export const areFiltreMasiniActive = (filters: CarsFilters): boolean =>
  Object.values(filters).some((valoare) =>
    Array.isArray(valoare) ? valoare.length > 0 : valoare !== undefined && valoare !== ''
  );

export const AGE_RANGE_DAYS: Record<string, { min: number; max: number }> = {
  '0-30': { min: 0, max: 30 },
  '31-60': { min: 31, max: 60 },
  '61-90': { min: 61, max: 90 },
  '91-120': { min: 91, max: 120 },
  '120+': { min: 121, max: Infinity },
};

export const useCarById = (id?: string) => {
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;

  const carQuery = useQuery({
    queryKey: queryKeys.car(id!),
    queryFn: async ({ signal }) => {
      const { data, error } = await supabase
        .from('cars')
        .select(
          '*, reserved_customer:customers!cars_sold_to_fkey(id, first_name, last_name, company_name, customer_type, phone)'
        )
        .eq('id', id!)
        .eq('dealership_id', dealershipId!)
        .is('deleted_at', null)
        .abortSignal(signal)
        .maybeSingle();

      if (error) throw error;
      // maybeSingle returns null when no row matches (deleted/RLS/wrong tenant)
      // — consumer treats null as "not found" and shows the empty state.
      return data as Car | null;
    },
    enabled: !!id && !!dealershipId,
  });

  return {
    car: carQuery.data ?? null,
    isLoading: carQuery.isLoading,
    error: carQuery.error,
    isError: carQuery.isError,
  };
};

export const useCars = (filters: CarsFilters = {}) => {
  const { profile } = useAuth();
  const branchId = useCurrentBranch();
  const dealershipId = profile?.dealership_id;

  const carsQuery = useQuery({
    placeholderData: keepPreviousData,
    queryKey: [...queryKeys.cars, dealershipId, branchId, filters],
    staleTime: 5 * 60 * 1000,
    queryFn: async ({ signal }) => {
      if (!dealershipId) return [];

      let query = supabase
        .from('cars')
        .select(
          '*, reserved_customer:customers!cars_sold_to_fkey(id, first_name, last_name, company_name, customer_type, phone)'
        )
        .eq('dealership_id', dealershipId)
        .is('deleted_at', null)
        .abortSignal(signal)
        .order('updated_at', { ascending: false, nullsFirst: false });

      // Branch filtering (opt-in: only when a specific branch is selected)
      if (branchId) {
        query = query.eq('branch_id', branchId);
      }

      // Apply status filter
      if (filters.status && filters.status.length > 0) {
        query = query.in('status', filters.status);
      }

      // Apply condition filter
      if (filters.condition) {
        query = query.eq('vehicle_condition', filters.condition);
      }

      // Apply make filter
      if (filters.make && filters.make.length > 0) {
        query = query.in('make', filters.make);
      }

      // Apply year filters
      if (filters.yearFrom) {
        query = query.gte('year', filters.yearFrom);
      }
      if (filters.yearTo) {
        query = query.lte('year', filters.yearTo);
      }

      // Apply price filters (list_price = preț vânzare)
      if (filters.priceMin) {
        query = query.gte('list_price', filters.priceMin);
      }
      if (filters.priceMax) {
        query = query.lte('list_price', filters.priceMax);
      }

      // Search filtering is done client-side to support diacritic-insensitive matching

      const { data, error } = await query;

      if (error) throw error;

      let result = data as Car[];

      // NOTE: ageRange filtering is done client-side in CarsIndex.tsx (useMemo)
      // because it depends on calculated days, not DB fields

      // Apply search filter client-side (diacritic-insensitive, multi-token)
      // e.g. "kia verde" → tokens ["kia", "verde"] → match make=Kia AND color_exterior=Verde
      if (filters.search?.trim()) {
        const normalize = (s: string) =>
          s
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase();
        const tokens = normalize(filters.search.trim())
          .split(/\s+/)
          .filter((t) => t.length >= 2);

        if (tokens.length > 0) {
          result = result.filter((car) => {
            const searchStr = normalize(
              [
                car.make,
                car.model,
                car.year,
                car.color_exterior,
                car.fuel_type,
                car.body_type,
                car.transmission,
                car.engine,
                car.trim,
                car.stock_number,
                car.vin,
              ]
                .filter(Boolean)
                .join(' ')
            );
            return tokens.every((token) => searchStr.includes(token));
          });
        }
      }

      return result;
    },
    enabled: !!dealershipId,
  });

  return {
    cars: carsQuery.data || [],
    isLoading: carsQuery.isLoading,
    error: carsQuery.error,
    refetch: carsQuery.refetch,
  };
};

// ============================================================================
// COMBOBOX SEARCH HOOK (server-side search, limit 30, for dropdown pickers)
// ============================================================================

/**
 * Lightweight search hook for comboboxes — fetches at most 30 matching cars.
 *
 * Use this instead of `useCars()` for combobox / dropdown pickers that need
 * to search through inventory without loading the entire table into memory.
 *
 * @param term - Search term (caller should debounce for best UX, e.g. 300ms)
 * @param options.enabled - Gate the query (e.g. only fetch when popover is open)
 * @param options.statuses - Optional status filter (e.g. ['available'])
 * @param options.withReservedCustomer - Join `reserved_customer` relation (needed
 *   by pickers like ReserveCarDialog that display who currently holds a reservation)
 * @param options.soldTo - Filter to only cars whose `sold_to` matches this customer id
 *   (used by cancel-reservation pickers)
 */
export const useCarSearch = (
  term: string,
  options: {
    enabled?: boolean;
    statuses?: string[];
    withReservedCustomer?: boolean;
    soldTo?: string;
  } = {}
) => {
  const { profile } = useAuth();
  const branchId = useCurrentBranch();
  const dealershipId = profile?.dealership_id;
  const trimmed = term.trim();
  const statusKey = options.statuses?.join(',') ?? '';
  const withReserved = options.withReservedCustomer ?? false;
  const soldToKey = options.soldTo ?? '';

  return useQuery({
    placeholderData: keepPreviousData,
    queryKey: [
      ...queryKeys.cars,
      'search',
      dealershipId,
      branchId,
      statusKey,
      trimmed,
      withReserved,
      soldToKey,
    ],
    staleTime: 60 * 1000,
    enabled: (options.enabled ?? true) && !!dealershipId,
    queryFn: async ({ signal }) => {
      if (!dealershipId) return [] as Car[];

      const selectCols = withReserved
        ? 'id, make, model, year, vin, stock_number, status, list_price, sold_to, reserved_customer:customers!cars_sold_to_fkey(id, first_name, last_name, company_name, customer_type, phone)'
        : 'id, make, model, year, vin, stock_number, status, list_price, sold_to';

      let query = supabase
        .from('cars')
        .select(selectCols)
        .eq('dealership_id', dealershipId)
        .is('deleted_at', null)
        .abortSignal(signal)
        .order('updated_at', { ascending: false, nullsFirst: false })
        .limit(30);

      if (branchId) {
        query = query.eq('branch_id', branchId);
      }

      if (options.statuses && options.statuses.length > 0) {
        query = query.in('status', options.statuses);
      }

      if (options.soldTo) {
        query = query.eq('sold_to', options.soldTo);
      }

      if (trimmed) {
        // Diacritic-insensitive search on make/model via the Phase 8 generated
        // columns `make_search` / `model_search` (both are lower+unaccent-ed on
        // the server). The client-side `normalize()` helper must match the
        // server's `lower(immutable_unaccent(x))` — enforced by
        // `normalize-contract.test.ts`.
        //
        // vin + stock_number are left on the original columns because they are
        // alphanumeric only and never contain diacritics; keeping the raw term
        // avoids unnecessary normalization and matches the DB content exactly.
        const normalized = normalize(trimmed);
        const escapedNormalized = normalized.replace(/[%_,]/g, '\\$&');
        const escapedRaw = trimmed.replace(/[%_,]/g, '\\$&');
        const patNormalized = `%${escapedNormalized}%`;
        const patRaw = `%${escapedRaw}%`;
        query = query.or(
          [
            `make_search.ilike.${patNormalized}`,
            `model_search.ilike.${patNormalized}`,
            `vin.ilike.${patRaw}`,
            `stock_number.ilike.${patRaw}`,
          ].join(',')
        );
      }

      const { data, error } = await query;
      if (error) throw error;
      return (data ?? []) as unknown as Car[];
    },
  });
};

// ============================================================================
// SERVER-PAGINATED HOOK (keyset pagination, server-side search & filters)
// ============================================================================

export type UseCarsPaginatedResult = ServerPaginatedResult<Car>;

export const useCarsPaginated = (filters: CarsFilters = {}): UseCarsPaginatedResult => {
  const { profile } = useAuth();
  const branchId = useCurrentBranch();
  const dealershipId = profile?.dealership_id;

  // Build server-side filters from the filters object
  const serverFilters = useMemo<ServerFilter[]>(() => {
    const result: ServerFilter[] = [];

    if (branchId) {
      result.push({ column: 'branch_id', op: 'eq', value: branchId });
    }
    if (filters.status && filters.status.length > 0) {
      result.push({ column: 'status', op: 'in', value: filters.status });
    }
    if (filters.condition) {
      result.push({ column: 'vehicle_condition', op: 'eq', value: filters.condition });
    }
    if (filters.make && filters.make.length > 0) {
      result.push({ column: 'make', op: 'in', value: filters.make });
    }
    if (filters.yearFrom) {
      result.push({ column: 'year', op: 'gte', value: filters.yearFrom });
    }
    if (filters.yearTo) {
      result.push({ column: 'year', op: 'lte', value: filters.yearTo });
    }
    if (filters.priceMin) {
      result.push({ column: 'list_price', op: 'gte', value: filters.priceMin });
    }
    if (filters.priceMax) {
      result.push({ column: 'list_price', op: 'lte', value: filters.priceMax });
    }
    if (filters.agentIds && filters.agentIds.length > 0) {
      result.push({ column: 'added_by', op: 'in', value: filters.agentIds });
    }

    return result;
  }, [
    branchId,
    filters.status,
    filters.condition,
    filters.make,
    filters.yearFrom,
    filters.yearTo,
    filters.priceMin,
    filters.priceMax,
    filters.agentIds,
  ]);

  return useServerPaginatedQuery<Car>({
    table: 'cars',
    select:
      '*, reserved_customer:customers!cars_sold_to_fkey(id, first_name, last_name, company_name, customer_type, phone)',
    dealershipId,
    filters: serverFilters,
    search: filters.search,
    searchColumns: ['make', 'model', 'vin', 'stock_number'],
    searchVectorColumn: 'search_vector',
    sortColumn: 'updated_at',
    sortDirection: 'desc',
    pageSize: 25,
    softDelete: true,
    queryKeyPrefix: queryKeys.cars,
    queryKeyExtra: [branchId],
  });
};
