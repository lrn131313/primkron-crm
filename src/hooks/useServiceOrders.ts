import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import {
  type ServerFilter,
  type ServerPaginatedResult,
  useServerPaginatedQuery,
} from '@/hooks/useServerPaginatedQuery';
import { useServiceMutations } from '@/hooks/useServiceMutations';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';
import { useAuth } from './useAuth';

// ============================================================================
// TYPES
// ============================================================================

export interface ServiceOrder {
  id: string;
  dealership_id: string;
  order_number: string;
  car_id: string;
  mechanic_id: string | null;
  mechanic_text: string | null;
  created_by: string;
  status: ServiceOrderStatus;
  priority: ServicePriority;
  reception_date: string;
  estimated_completion: string | null;
  completed_at: string | null;
  km_at_reception: number | null;
  labor_total: number;
  parts_total: number;
  total_amount: number;
  client_request: string | null;
  currency: 'RON' | 'EUR';
  exchange_rate: number | null;
  warranty_until: string | null;
  created_at: string;
  updated_at: string;
}

export interface ServiceItem {
  id: string;
  service_order_id: string;
  description: string;
  item_type: ServiceItemType;
  quantity: number;
  unit_price: number;
  total_price: number;
  sort_order: number;
  created_at: string;
}

export interface ServicePart {
  id: string;
  service_order_id: string;
  part_name: string;
  part_number: string | null;
  quantity: number;
  unit_price: number;
  total_price: number;
  supplier: string | null;
  sort_order: number;
  created_at: string;
}

export interface ServiceOrderWithRelations extends ServiceOrder {
  car: {
    id: string;
    make: string;
    model: string;
    year: number | null;
    vin: string;
    registration_number: string | null;
    horsepower: number | null;
    engine: string | null;
    transmission: string | null;
    fuel_type: string | null;
    stock_number: string | null;
    mileage: number | null;
    list_price: number | null;
    status: string;
    vehicle_condition: string | null;
    primary_image_url: string | null;
    warranty_date: string | null;
    warranty_km: number | null;
  } | null;
  mechanic: {
    id: string;
    full_name: string;
    avatar_url: string | null;
  } | null;
  creator: {
    id: string;
    full_name: string;
  } | null;
  service_items: ServiceItem[];
  service_parts: ServicePart[];
}

export type ServiceOrderStatus = 'scheduled' | 'in_service' | 'completed' | 'cancelled';
export type ServicePriority = 'low' | 'normal' | 'high';
export type ServiceItemType = 'labor' | 'diagnostic' | 'inspection' | 'other';

export interface ServiceOrderInsert {
  car_id: string;
  mechanic_id?: string | null;
  mechanic_text?: string | null;
  status?: ServiceOrderStatus;
  priority?: ServicePriority;
  reception_date?: string;
  estimated_completion?: string | null;
  km_at_reception?: number | null;
  client_request?: string | null;
  currency?: 'RON' | 'EUR';
  exchange_rate?: number | null;
  warranty_until?: string | null;
  items?: ServiceItemInsert[];
  parts?: ServicePartInsert[];
}

export interface ServiceItemInsert {
  id?: string;
  description: string;
  item_type?: ServiceItemType;
  quantity?: number;
  unit_price?: number;
  total_price?: number;
  sort_order?: number;
}

export interface ServicePartInsert {
  part_name: string;
  part_number?: string | null;
  quantity?: number;
  unit_price?: number;
  total_price?: number;
  supplier?: string | null;
  sort_order?: number;
}

// ============================================================================
// CONSTANTS
// ============================================================================

export const SERVICE_STATUSES = [
  { value: 'scheduled', label: 'Programat', color: 'blue', emoji: '📅' },
  { value: 'in_service', label: 'În Service', color: 'orange', emoji: '🔧' },
  { value: 'completed', label: 'Finalizat', color: 'green', emoji: '✅' },
  { value: 'cancelled', label: 'Anulat', color: 'red', emoji: '❌' },
] as const;

export const SERVICE_PRIORITIES = [
  { value: 'low', label: 'Scăzută', color: 'gray' },
  { value: 'normal', label: 'Normală', color: 'blue' },
  { value: 'high', label: 'Ridicată', color: 'orange' },
] as const;

export const SERVICE_ITEM_TYPES = [
  { value: 'labor', label: 'Manoperă' },
  { value: 'diagnostic', label: 'Diagnostic' },
  { value: 'inspection', label: 'Inspecție' },
  { value: 'other', label: 'Altele' },
] as const;

// ============================================================================
// FILTERS
// ============================================================================

export interface ServiceFilters {
  search?: string;
  status?: string[];
  priority?: string[];
  mechanicId?: string;
  carId?: string;
  /**
   * Cine a deschis comanda (`created_by`). Patronul taie orice listă pe agent.
   *
   * NU e `mechanic_id` — aia e altă întrebare („cine pune mâna pe maşină"),
   * are deja filtru în hook-ul ăsta, dar nu e scoasă nicăieri în interfaţă şi
   * e goală pe toate cele 17 comenzi. Am lăsat-o cum e; n-o repar pe furiş.
   */
  agentIds?: string[];
}

/**
 * „E vreun filtru pus?" — citit din OBIECT, nu dintr-o listă ţinută minte.
 *
 * Lista goală de comenzi scria „Nu există comenzi de service. Adaugă prima
 * comandă" indiferent de ce filtre erau puse. Filtrezi pe un coleg fără
 * comenzi şi aplicaţia îţi spune că n-ai niciuna — deşi ai 17.
 *
 * Comparaţie: cauţi în agendă doar numele care încep cu Q, nu găseşti, iar
 * agenda îţi spune „eşti om nou, n-ai niciun contact".
 *
 * Perechea ei de la facturi e `areFiltreActive` din `useInvoices`.
 */
export const areFiltreServiceActive = (filters: ServiceFilters): boolean =>
  Object.values(filters).some((valoare) =>
    Array.isArray(valoare) ? valoare.length > 0 : valoare !== undefined && valoare !== ''
  );

// ============================================================================
// HOOK
// ============================================================================

export function useServiceOrders(filters: ServiceFilters = {}) {
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;
  const mutations = useServiceMutations();

  // ---- FETCH ORDERS ----
  const {
    data: orders = [],
    isLoading,
    error,
  } = useQuery({
    placeholderData: keepPreviousData,
    queryKey: ['service_orders', dealershipId, filters],
    queryFn: async () => {
      if (!dealershipId) return [];

      // Slim list-view select: drop the items/parts full bodies (only the
      // descriptions are needed for client-side search) and the `creator`
      // join (not rendered anywhere in the list). Detail page uses
      // `useServiceOrderById` which fetches the full shape (SVC-PF3).
      let query = supabase
        .from('service_orders')
        .select(`
          *,
          car:cars(id, make, model, year, vin, registration_number),
          mechanic:profiles!mechanic_id(id, full_name, avatar_url),
          service_items(description)
        `)
        .eq('dealership_id', dealershipId)
        .order('updated_at', { ascending: false, nullsFirst: false });

      if (filters.carId) {
        query = query.eq('car_id', filters.carId);
      }

      if (filters.status && filters.status.length > 0) {
        query = query.in('status', filters.status);
      }

      if (filters.priority && filters.priority.length > 0) {
        query = query.in('priority', filters.priority);
      }

      if (filters.mechanicId) {
        query = query.eq('mechanic_id', filters.mechanicId);
      }

      if (filters.agentIds && filters.agentIds.length > 0) {
        query = query.in('created_by', filters.agentIds);
      }

      const { data, error } = await query;
      if (error) throw error;

      let result = (data || []) as unknown as ServiceOrderWithRelations[];

      // Client-side search (diacritic-insensitive)
      if (filters.search?.trim()) {
        const normalize = (s: string) =>
          s
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '');
        const term = normalize(filters.search);

        result = result.filter((o) => {
          const carName = o.car ? `${o.car.make} ${o.car.model}` : '';
          const plate = o.car?.registration_number || '';
          const items = o.service_items?.map((i) => i.description).join(' ') || '';

          return (
            normalize(o.order_number).includes(term) ||
            normalize(carName).includes(term) ||
            normalize(plate).includes(term) ||
            normalize(items).includes(term) ||
            normalize(o.client_request || '').includes(term)
          );
        });
      }

      return result;
    },
    enabled: !!dealershipId,
  });

  // ---- KPIs ----
  const kpis = useMemo(
    () => ({
      inProgress: orders.filter((o) => o.status === 'in_service').length,
      scheduled: orders.filter((o) => o.status === 'scheduled').length,
      completed: orders.filter((o) => o.status === 'completed').length,
      totalValue: orders
        .filter((o) => {
          const d = new Date(o.reception_date);
          const now = new Date();
          return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
        })
        .reduce((sum, o) => sum + Number(o.total_amount || 0), 0),
    }),
    [orders]
  );

  return {
    orders,
    isLoading,
    error,
    kpis,
    ...mutations,
  };
}

// ============================================================================
// SERVER-PAGINATED HOOK (keyset pagination, server-side filters)
// ============================================================================

// Slim list-view select for the paginated hook (closes SVC-PF3). Drops the
// creator join + the full service_parts body. We still pull
// `service_items(description)` because the mobile card composes a short
// "work summary" from the first two descriptions.
const SERVICE_ORDER_SELECT = `
  *,
  car:cars(id, make, model, year, vin, registration_number),
  mechanic:profiles!mechanic_id(id, full_name, avatar_url),
  service_items(description)
`;

export interface UseServiceOrdersPaginatedResult
  extends ServerPaginatedResult<ServiceOrderWithRelations> {
  addOrder: ReturnType<typeof useServiceMutations>['addOrder'];
  updateOrder: ReturnType<typeof useServiceMutations>['updateOrder'];
  updateStatus: ReturnType<typeof useServiceMutations>['updateStatus'];
  deleteOrder: ReturnType<typeof useServiceMutations>['deleteOrder'];
}

export function useServiceOrdersPaginated(
  filters: ServiceFilters = {}
): UseServiceOrdersPaginatedResult {
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;
  const mutations = useServiceMutations();

  const serverFilters = useMemo<ServerFilter[]>(() => {
    const result: ServerFilter[] = [];

    if (filters.status && filters.status.length > 0) {
      result.push({ column: 'status', op: 'in', value: filters.status });
    }
    if (filters.priority && filters.priority.length > 0) {
      result.push({ column: 'priority', op: 'in', value: filters.priority });
    }
    if (filters.mechanicId) {
      result.push({ column: 'mechanic_id', op: 'eq', value: filters.mechanicId });
    }
    if (filters.carId) {
      result.push({ column: 'car_id', op: 'eq', value: filters.carId });
    }
    if (filters.agentIds && filters.agentIds.length > 0) {
      result.push({ column: 'created_by', op: 'in', value: filters.agentIds });
    }

    return result;
  }, [filters.status, filters.priority, filters.mechanicId, filters.carId, filters.agentIds]);

  const paginated = useServerPaginatedQuery<ServiceOrderWithRelations>({
    table: 'service_orders',
    select: SERVICE_ORDER_SELECT,
    dealershipId,
    filters: serverFilters,
    search: filters.search,
    searchColumns: ['order_number'],
    sortColumn: 'updated_at',
    sortDirection: 'desc',
    pageSize: 25,
    softDelete: false,
    queryKeyPrefix: queryKeys.serviceOrders,
  });

  return {
    ...paginated,
    ...mutations,
  };
}

// ============================================================================
// SINGLE ORDER HOOK (for detail page)
// ============================================================================

export function useServiceOrderById(id: string | undefined) {
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;

  return useQuery({
    queryKey: ['service_order', id, dealershipId],
    queryFn: async () => {
      if (!id || !dealershipId) return null;

      const { data, error } = await supabase
        .from('service_orders')
        .select(`
          *,
          car:cars(id, make, model, year, vin, registration_number, horsepower, engine, transmission, fuel_type, stock_number, mileage, list_price, status, vehicle_condition, primary_image_url, warranty_date, warranty_km),
          mechanic:profiles!mechanic_id(id, full_name, avatar_url),
          creator:profiles!created_by(id, full_name),
          service_items(*),
          service_parts(*)
        `)
        .eq('id', id)
        .eq('dealership_id', dealershipId)
        .single();

      if (error) throw error;
      return data as ServiceOrderWithRelations;
    },
    enabled: !!id && !!dealershipId,
  });
}
