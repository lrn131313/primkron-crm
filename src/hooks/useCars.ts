import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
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

/**
 * Filtrele de acte expirate din Stoc.
 *
 * 🟥 Se aplică pe SERVER, prin coloanele calculate `itp_stare` / `rca_stare`
 * ale mesei `cars` (migrarea `un_singur_loc_stie_ce_inseamna_expirat`).
 *
 * Înainte se aplicau în browser, peste maşinile deja aduse — adică peste
 * primele 25 din 48. Probat: bifai „ITP expirat" şi scria „Nicio maşină nu
 * corespunde filtrelor", deşi erau 3; cele 3 stăteau în paginile neîncărcate.
 * Ca şi cum ai cere „arată-mi facturile neplătite" şi omul s-ar uita doar în
 * primul sertar.
 */
export type CarAlertFilter = 'itp_expired' | 'itp_30' | 'rca_expired' | 'rca_30';

/** Traducerea în limba serverului. O singură hartă. */
const ALERTA_LA_COLOANA: Record<CarAlertFilter, string> = {
  itp_expired: 'itp_stare.eq.expirat',
  itp_30: 'itp_stare.eq.expira_curand',
  rca_expired: 'rca_stare.eq.expirat',
  rca_30: 'rca_stare.eq.expira_curand',
};

/**
 * Bifele de acte → şirul pe care îl înţelege serverul. Bifele se adună cu SAU.
 *
 * ⚠️ Valorile din dreapta (`expirat`, `expira_curand`) sunt exact cele întoarse
 * de funcţia `public.starea_documentului` din bază. O literă greşită aici n-ar
 * da nicio eroare — lista ar ieşi pur şi simplu goală, iar omul ar crede că
 * n-are nicio maşină cu actele expirate. De-aia e probată.
 */
export function orDeAlerteMasini(alerte: CarAlertFilter[] | undefined): string | undefined {
  if (!alerte || alerte.length === 0) return undefined;
  return alerte.map((a) => ALERTA_LA_COLOANA[a]).join(',');
}

export interface CarsFilters {
  search?: string;
  status?: string[];
  condition?: string;
  make?: string[];
  yearFrom?: number;
  yearTo?: number;
  priceMin?: number;
  priceMax?: number;
  /** „În stoc de" — grupele de vechime. Se taie pe SERVER, prin `vechime_grupa`. */
  ageRange?: GrupaVechime[];
  /** Acte expirate / pe terminate. Bifele se adună cu SAU, ca înainte. */
  alerts?: CarAlertFilter[];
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
 * Lista goală scria „Nu există maşini în stoc. Adaugă prima maşină" chiar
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

/**
 * Grupele de vechime în stoc.
 *
 * 🟥 Numerele NU mai sunt aici. Hotarele stau într-un singur loc — funcţia
 * `public.vechime_grupa(cars)` din bază — iar browserul trimite doar numele
 * grupei. Înainte erau scrise în trei locuri (filtrul, eticheta din bara de
 * filtre, graficul de pe tabloul de bord) şi deja nu se mai potriveau:
 * filtrul scria „120+ zile" pentru o grupă care începe de fapt la 121.
 */
export const GRUPE_VECHIME = ['0-30', '31-60', '61-90', '91-120', '121+'] as const;
export type GrupaVechime = (typeof GRUPE_VECHIME)[number];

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
  const dealershipId = profile?.dealership_id;

  const carsQuery = useQuery({
    placeholderData: keepPreviousData,
    queryKey: [...queryKeys.cars, dealershipId, filters],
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
  const dealershipId = profile?.dealership_id;

  // Build server-side filters from the filters object
  const serverFilters = useMemo<ServerFilter[]>(() => {
    const result: ServerFilter[] = [];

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
    /* `vechime_grupa` e o coloană calculată: baza o socoteşte pe ora României,
       la fiecare cerere. Browserul trimite doar numele grupelor bifate, deci
       filtrul nu se poate învechi peste noapte. */
    if (filters.ageRange && filters.ageRange.length > 0) {
      result.push({ column: 'vechime_grupa', op: 'in', value: filters.ageRange });
    }

    return result;
  }, [
    filters.status,
    filters.condition,
    filters.make,
    filters.yearFrom,
    filters.yearTo,
    filters.priceMin,
    filters.priceMax,
    filters.agentIds,
    filters.ageRange,
  ]);

  /**
   * Bifele de acte se adună cu SAU, într-un singur `.or()`.
   *
   * ⚠️ Nicio dată nu se socoteşte aici. Şirul depinde DOAR de ce a bifat omul,
   * deci nu poate rămâne vechi: ziua o pune serverul, la fiecare cerere. (Pe
   * ecranul de alerte, hotarul se calcula la deschiderea paginii şi intra în
   * cheia de cache — o filă lăsată trei zile întreba cu hotarul de-atunci.)
   */
  const rawOrFilter = useMemo(() => orDeAlerteMasini(filters.alerts), [filters.alerts]);

  return useServerPaginatedQuery<Car>({
    table: 'cars',
    rawOrFilter,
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
  });
};
