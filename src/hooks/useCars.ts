import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { toast } from 'sonner';
import { useCurrentBranch } from '@/components/layout/BranchSelector';
import { useAuth } from '@/hooks/useAuth';
import {
  type ServerFilter,
  type ServerPaginatedResult,
  useServerPaginatedQuery,
} from '@/hooks/useServerPaginatedQuery';
import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';
import { logActivity } from '@/lib/activityLogger';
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
    .is('deleted_at', null)
    .in('status', ['scheduled', 'in_service'])
    .single();

  return so?.id || null;
}

export async function checkSoldContracts(carId: string, dealershipId: string): Promise<number> {
  const { count } = await supabase
    .from('contracts')
    .select('id', { count: 'exact', head: true })
    .eq('car_id', carId)
    .eq('dealership_id', dealershipId)
    .eq('status', 'signed')
    .in('document_type', ['cvcs', 'cvc_cadru']);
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

const CAR_STATUS_LABELS: Record<string, string> = {
  available: 'Disponibil',
  reserved: 'Rezervat',
  sold: 'Vândut',
  in_transit: 'Pe drum',
  in_compliance: 'Conformizare',
};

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
}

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
    queryFn: async () => {
      const { data, error } = await supabase
        .from('cars')
        .select(
          '*, reserved_customer:customers!cars_sold_to_fkey(id, first_name, last_name, company_name, customer_type, phone)'
        )
        .eq('id', id!)
        .eq('dealership_id', dealershipId!)
        .is('deleted_at', null)
        .single();

      if (error) throw error;
      return data as Car;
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

export const useCarMutations = () => {
  const { profile } = useAuth();
  const branchId = useCurrentBranch();
  const queryClient = useQueryClient();
  const dealershipId = profile?.dealership_id;

  const addCarMutation = useMutation({
    mutationFn: async (car: Omit<CarInsert, 'dealership_id' | 'added_by'>) => {
      if (!dealershipId || !profile?.id) {
        throw new Error('Utilizator neautentificat');
      }

      // Strip total_cost — it's a GENERATED column in PostgreSQL
      const { total_cost: _tc, ...carData } = car as Record<string, unknown>;
      const insertData = {
        ...carData,
        dealership_id: dealershipId,
        added_by: profile.id,
        // Auto-set branch from current selection (null if "all branches")
        branch_id: branchId || null,
      };

      const { data, error } = await supabase
        .from('cars')
        .insert(insertData as CarInsert)
        .select()
        .single();

      if (error) {
        console.error('Supabase error:', error);
        throw {
          code: error.code,
          message: error.message,
          details: error.details,
          hint: error.hint,
        };
      }
      return data;
    },
    onSuccess: async (data) => {
      queryClient.invalidateQueries({ queryKey: [...queryKeys.cars, dealershipId] });
      if (profile && data) {
        await logActivity({
          actionType: 'car_created',
          entityType: 'cars',
          entityId: data.id,
          carId: data.id,
          description: `Mașină adăugată: ${data.make} ${data.model}`,
        });
        // Notes are managed via detail page NotesTab (car_notes table)
      }
    },
    onError: (error) => {
      toast.error(error.message || 'Eroare la operația pe mașină.');
    },
  });

  const updateCarMutation = useMutation({
    mutationFn: async ({
      id,
      ...updates
    }: CarUpdate & { id: string; updated_at?: string | null }) => {
      if (!dealershipId) throw new Error('Dealership invalid');

      // Fetch previous status for reservation change detection + updated_at for optimistic locking
      const { data: prevCar } = await supabase
        .from('cars')
        .select('status, make, model, sold_to, updated_at')
        .eq('id', id)
        .single();

      // Strip total_cost (GENERATED column) and updated_at (used for locking, not for update payload)
      const {
        total_cost: _tc,
        updated_at: passedUpdatedAt,
        ...safeUpdates
      } = updates as Record<string, unknown>;

      // Use caller-provided updated_at (from when data was loaded) or fall back to freshly fetched value
      // Warning: falling back to fresh value weakens optimistic locking (conflict never detected)
      if (!passedUpdatedAt) {
        console.warn('updateCar called without updated_at — optimistic locking weakened');
      }
      const lockUpdatedAt = (passedUpdatedAt as string | null) || prevCar?.updated_at;

      let query = supabase
        .from('cars')
        .update(safeUpdates)
        .eq('id', id)
        .eq('dealership_id', dealershipId);

      // Optimistic locking: only update if row hasn't changed since it was loaded
      if (lockUpdatedAt) {
        query = query.eq('updated_at', lockUpdatedAt);
      }

      const { data, error } = await query.select().single();

      if (error) {
        // PGRST116 = no rows returned by .single() → row was modified by another user
        if (error.code === 'PGRST116') {
          throw new Error('Mașina a fost modificată de altcineva. Te rugăm să reîncarci pagina.');
        }
        throw error;
      }
      return { car: data, prevStatus: prevCar?.status, prevSoldTo: prevCar?.sold_to };
    },
    onSuccess: async (result) => {
      queryClient.invalidateQueries({ queryKey: [...queryKeys.cars, dealershipId] });
      queryClient.invalidateQueries({ queryKey: ['car'] });
      if (!result?.car || !profile) return;
      const { car, prevStatus } = result;
      const customerId = car.sold_to || result.prevSoldTo;

      // Log status changes (including reservations)
      if (prevStatus && car.status !== prevStatus) {
        if (car.status === 'reserved') {
          // Build description: include customer name when reserving for a specific client
          let reserveDescription = `Mașină rezervată: ${car.make} ${car.model}`;
          if (customerId) {
            try {
              const { data: customer } = await supabase
                .from('customers')
                .select('first_name, last_name, company_name, customer_type')
                .eq('id', customerId)
                .single();
              if (customer) {
                const customerName =
                  customer.customer_type === 'business'
                    ? customer.company_name || 'Firmă'
                    : `${customer.first_name || ''} ${customer.last_name || ''}`.trim() || 'Client';
                reserveDescription = `Rezervare ${car.make} ${car.model} pentru ${customerName}`;
              }
            } catch {
              // Fallback to generic description if customer fetch fails
            }
          }
          await logActivity({
            actionType: 'car_reserved',
            entityType: 'cars',
            entityId: car.id,
            carId: car.id,
            customerId: customerId || undefined,
            description: reserveDescription,
          });
          if (customerId) {
            queryClient.invalidateQueries({ queryKey: queryKeys.customerActivityLog(customerId) });
          }
        } else if (car.status === 'available' && prevStatus === 'reserved' && customerId) {
          // Build description: include customer name when cancelling a client reservation
          let cancelDescription = `Rezervare anulată: ${car.make} ${car.model}`;
          try {
            const { data: customer } = await supabase
              .from('customers')
              .select('first_name, last_name, company_name, customer_type')
              .eq('id', customerId)
              .single();
            if (customer) {
              const customerName =
                customer.customer_type === 'business'
                  ? customer.company_name || 'Firmă'
                  : `${customer.first_name || ''} ${customer.last_name || ''}`.trim() || 'Client';
              cancelDescription = `Rezervare anulată: ${car.make} ${car.model} (${customerName})`;
            }
          } catch {
            // Fallback to generic description if customer fetch fails
          }
          await logActivity({
            actionType: 'car_reservation_cancelled',
            entityType: 'cars',
            entityId: car.id,
            carId: car.id,
            customerId,
            description: cancelDescription,
          });
          queryClient.invalidateQueries({ queryKey: queryKeys.customerActivityLog(customerId) });
        } else {
          await logActivity({
            actionType: 'car_status_changed',
            entityType: 'cars',
            entityId: car.id,
            carId: car.id,
            customerId: customerId || undefined,
            description: `Status: ${CAR_STATUS_LABELS[prevStatus] || prevStatus} → ${CAR_STATUS_LABELS[car.status] || car.status}`,
            metadata: { old_status: prevStatus, new_status: car.status },
          });
          if (customerId) {
            queryClient.invalidateQueries({ queryKey: queryKeys.customerActivityLog(customerId) });
          }
        }
      } else {
        // Log general car update (no status change)
        await logActivity({
          actionType: 'car_updated',
          entityType: 'cars',
          entityId: car.id,
          carId: car.id,
          customerId: customerId || undefined,
          description: `Mașină actualizată: ${car.make} ${car.model}`,
        });
        if (customerId) {
          queryClient.invalidateQueries({ queryKey: queryKeys.customerActivityLog(customerId) });
        }
      }
      // Invalidate car activity log AFTER all logActivity calls complete
      queryClient.invalidateQueries({ queryKey: queryKeys.carActivityLog(car.id) });
    },
    onError: (error) => {
      toast.error(error.message || 'Eroare la operația pe mașină.');
    },
  });

  const deleteCarMutation = useMutation({
    mutationFn: async (carId: string) => {
      if (!dealershipId) throw new Error('Dealership invalid');

      const { error } = await supabase
        .from('cars')
        .update({ deleted_at: new Date().toISOString() })
        .eq('id', carId)
        .eq('dealership_id', dealershipId);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [...queryKeys.cars, dealershipId] });
      queryClient.invalidateQueries({ queryKey: ['car'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.pipeline });
      queryClient.invalidateQueries({ queryKey: queryKeys.contracts });
      queryClient.invalidateQueries({ queryKey: queryKeys.calendarEvents });
      queryClient.invalidateQueries({ queryKey: queryKeys.carReservations });
    },
    onError: (error) => {
      toast.error(error.message || 'Eroare la operația pe mașină.');
    },
  });

  return {
    addCar: addCarMutation.mutateAsync,
    updateCar: updateCarMutation.mutateAsync,
    deleteCar: deleteCarMutation.mutateAsync,
    isAdding: addCarMutation.isPending,
    isUpdating: updateCarMutation.isPending,
    isDeleting: deleteCarMutation.isPending,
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
    queryFn: async () => {
      if (!dealershipId) return [];

      let query = supabase
        .from('cars')
        .select(
          '*, reserved_customer:customers!cars_sold_to_fkey(id, first_name, last_name, company_name, customer_type, phone)'
        )
        .eq('dealership_id', dealershipId)
        .is('deleted_at', null)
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

  const mutations = useCarMutations();

  return {
    cars: carsQuery.data || [],
    isLoading: carsQuery.isLoading,
    error: carsQuery.error,
    refetch: carsQuery.refetch,
    ...mutations,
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
    queryFn: async () => {
      if (!dealershipId) return [] as Car[];

      const selectCols = withReserved
        ? 'id, make, model, year, vin, stock_number, status, list_price, sold_to, reserved_customer:customers!cars_sold_to_fkey(id, first_name, last_name, company_name, customer_type, phone)'
        : 'id, make, model, year, vin, stock_number, status, list_price, sold_to';

      let query = supabase
        .from('cars')
        .select(selectCols)
        .eq('dealership_id', dealershipId)
        .is('deleted_at', null)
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
      return (data ?? []) as Car[];
    },
  });
};

// ============================================================================
// SERVER-PAGINATED HOOK (keyset pagination, server-side search & filters)
// ============================================================================

export interface UseCarsPaginatedResult extends ServerPaginatedResult<Car> {
  /** Mutations from the original hook */
  updateCar: ReturnType<typeof useCarMutations>['updateCar'];
  deleteCar: ReturnType<typeof useCarMutations>['deleteCar'];
  isUpdating: boolean;
  isDeleting: boolean;
}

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
  ]);

  const paginated = useServerPaginatedQuery<Car>({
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

  const mutations = useCarMutations();

  return {
    ...paginated,
    updateCar: mutations.updateCar,
    deleteCar: mutations.deleteCar,
    isUpdating: mutations.isUpdating,
    isDeleting: mutations.isDeleting,
  };
};
