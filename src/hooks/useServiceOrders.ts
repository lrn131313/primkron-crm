import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { toast } from 'sonner';
import {
  type ServerFilter,
  type ServerPaginatedResult,
  useServerPaginatedQuery,
} from '@/hooks/useServerPaginatedQuery';
import { supabase } from '@/integrations/supabase/client';
import { logActivity } from '@/lib/activityLogger';
import { useAuth } from './useAuth';
import { queryKeys } from '@/lib/queryKeys';

// ============================================================================
// TYPES
// ============================================================================

export interface ServiceOrder {
  id: string;
  dealership_id: string;
  order_number: string;
  customer_id: string | null;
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
  internal_notes: string | null;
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
  customer: {
    id: string;
    first_name: string | null;
    last_name: string | null;
    company_name: string | null;
    customer_type: string;
    phone: string | null;
  } | null;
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
  customer_id?: string | null;
  car_id: string;
  mechanic_id?: string | null;
  mechanic_text?: string | null;
  status?: ServiceOrderStatus;
  priority?: ServicePriority;
  reception_date?: string;
  estimated_completion?: string | null;
  km_at_reception?: number | null;
  client_request?: string | null;
  internal_notes?: string | null;
  currency?: 'RON' | 'EUR';
  exchange_rate?: number | null;
  warranty_until?: string | null;
  items?: ServiceItemInsert[];
  parts?: ServicePartInsert[];
}

export interface ServiceItemInsert {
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
  customerId?: string;
}

// ============================================================================
// HOOK
// ============================================================================

export function useServiceOrders(filters: ServiceFilters = {}) {
  const { profile, role } = useAuth();
  const queryClient = useQueryClient();
  const dealershipId = profile?.dealership_id;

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

      let query = supabase
        .from('service_orders')
        .select(`
          *,
          customer:customers(id, first_name, last_name, company_name, customer_type, phone),
          car:cars(id, make, model, year, vin, registration_number),
          mechanic:profiles!mechanic_id(id, full_name, avatar_url),
          creator:profiles!created_by(id, full_name),
          service_items(*),
          service_parts(*)
        `)
        .eq('dealership_id', dealershipId)
        .is('deleted_at', null)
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

      if (filters.customerId) {
        query = query.eq('customer_id', filters.customerId);
      }

      const { data, error } = await query;
      if (error) throw error;

      let result = (data || []) as ServiceOrderWithRelations[];

      // Client-side search (diacritic-insensitive)
      if (filters.search?.trim()) {
        const normalize = (s: string) =>
          s
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '');
        const term = normalize(filters.search);

        result = result.filter((o) => {
          const customerName = o.customer
            ? `${o.customer.first_name || ''} ${o.customer.last_name || ''} ${o.customer.company_name || ''}`
            : '';
          const carName = o.car ? `${o.car.make} ${o.car.model}` : '';
          const plate = o.car?.registration_number || '';
          const items = o.service_items?.map((i) => i.description).join(' ') || '';

          return (
            normalize(o.order_number).includes(term) ||
            normalize(customerName).includes(term) ||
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

  // ---- ADD ORDER ----
  const addOrder = useMutation({
    mutationFn: async (input: ServiceOrderInsert) => {
      if (!dealershipId || !profile?.id) throw new Error('Nu sunteți autentificat');

      const { items, parts, ...orderData } = input;

      // Sanitize empty date strings to null (Postgres rejects "")
      if (orderData.reception_date === '') orderData.reception_date = new Date().toISOString();
      if (orderData.estimated_completion === '') orderData.estimated_completion = null;

      // Insert order
      const { data: order, error: orderError } = await supabase
        .from('service_orders')
        .insert({
          ...orderData,
          dealership_id: dealershipId,
          created_by: profile.id,
          order_number: '', // trigger generates this
        })
        .select()
        .single();

      if (orderError) throw orderError;

      // Insert items
      if (items && items.length > 0) {
        const { error: itemsError } = await supabase.from('service_items').insert(
          items.map((item, idx) => ({
            service_order_id: order.id,
            description: item.description,
            item_type: item.item_type || 'labor',
            quantity: item.quantity || 1,
            unit_price: item.unit_price || 0,
            total_price: (item.quantity || 1) * (item.unit_price || 0),
            sort_order: item.sort_order ?? idx,
          }))
        );
        if (itemsError) throw itemsError;
      }

      // Insert parts
      if (parts && parts.length > 0) {
        const { error: partsError } = await supabase.from('service_parts').insert(
          parts.map((part, idx) => ({
            service_order_id: order.id,
            part_name: part.part_name,
            part_number: part.part_number || null,
            quantity: part.quantity || 1,
            unit_price: part.unit_price || 0,
            total_price: (part.quantity || 1) * (part.unit_price || 0),
            supplier: part.supplier || null,
            sort_order: part.sort_order ?? idx,
          }))
        );
        if (partsError) throw partsError;
      }

      return order;
    },
    onSuccess: async (order) => {
      queryClient.invalidateQueries({ queryKey: ['service_orders'], exact: false });
      queryClient.invalidateQueries({ queryKey: queryKeys.calendarEvents });
      toast.success('Comanda de service a fost creată.');
      if (profile) {
        await logActivity({
          actionType: 'service_created',
          entityType: 'service_orders',
          entityId: order.id,
          customerId: order.customer_id || undefined,
          carId: order.car_id || undefined,
          description: `Comandă service creată: ${order.order_number}`,
        });
        // Also insert note into service_notes table so it appears in the Notițe tab
        if (order.internal_notes?.trim()) {
          try {
            await supabase.from('service_notes').insert({
              service_order_id: order.id,
              dealership_id: dealershipId,
              created_by: profile.id,
              content: order.internal_notes.trim(),
            });
            queryClient.invalidateQueries({ queryKey: ['service-notes', order.id] });
          } catch (e) {
            console.error('Failed to insert service note:', e);
          }
        }
      }
      if (order.customer_id) {
        queryClient.invalidateQueries({ queryKey: ['customer-activity-log', order.customer_id] });
      }
      if (order.car_id) {
        queryClient.invalidateQueries({ queryKey: ['car-activity-log', order.car_id] });
      }
    },
    onError: (error) => {
      toast.error(error.message || 'Nu s-a putut crea comanda.');
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.serviceOrders });
    },
  });

  // ---- UPDATE ORDER ----
  const updateOrder = useMutation({
    mutationFn: async ({
      id,
      items,
      parts,
      ...updates
    }: Partial<ServiceOrderInsert> & {
      id: string;
      items?: ServiceItemInsert[];
      parts?: ServicePartInsert[];
    }) => {
      if (!dealershipId) throw new Error('Dealership invalid');

      const { error: updateError } = await supabase
        .from('service_orders')
        .update(updates)
        .eq('id', id)
        .eq('dealership_id', dealershipId);

      if (updateError) throw updateError;

      // Replace items if provided
      if (items !== undefined) {
        await supabase.from('service_items').delete().eq('service_order_id', id);
        if (items.length > 0) {
          const { error: itemsError } = await supabase.from('service_items').insert(
            items.map((item, idx) => ({
              service_order_id: id,
              description: item.description,
              item_type: item.item_type || 'labor',
              quantity: item.quantity || 1,
              unit_price: item.unit_price || 0,
              total_price: (item.quantity || 1) * (item.unit_price || 0),
              sort_order: item.sort_order ?? idx,
            }))
          );
          if (itemsError) throw itemsError;
        }
      }

      // Replace parts if provided
      if (parts !== undefined) {
        await supabase.from('service_parts').delete().eq('service_order_id', id);
        if (parts.length > 0) {
          const { error: partsError } = await supabase.from('service_parts').insert(
            parts.map((part, idx) => ({
              service_order_id: id,
              part_name: part.part_name,
              part_number: part.part_number || null,
              quantity: part.quantity || 1,
              unit_price: part.unit_price || 0,
              total_price: (part.quantity || 1) * (part.unit_price || 0),
              supplier: part.supplier || null,
              sort_order: part.sort_order ?? idx,
            }))
          );
          if (partsError) throw partsError;
        }
      }
    },
    onSuccess: async (_, variables) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.serviceOrders });
      queryClient.invalidateQueries({ queryKey: ['service_order', variables.id] });
      queryClient.invalidateQueries({ queryKey: queryKeys.calendarEvents });
      toast.success('Comanda a fost actualizată.');
      // Find the order in cache to get customer_id
      const order = orders.find((o) => o.id === variables.id);
      if (profile && order) {
        await logActivity({
          actionType: 'service_updated',
          entityType: 'service_orders',
          entityId: variables.id,
          customerId: order.customer_id || undefined,
          carId: order.car_id || undefined,
          description: `Comandă service actualizată: ${order.order_number}`,
        });
        if (order.customer_id) {
          queryClient.invalidateQueries({ queryKey: ['customer-activity-log', order.customer_id] });
        }
        if (order.car_id) {
          queryClient.invalidateQueries({ queryKey: ['car-activity-log', order.car_id] });
        }
      }
    },
    onError: (error) => {
      toast.error(error.message || 'Nu s-a putut actualiza comanda.');
    },
  });

  // ---- UPDATE STATUS ----
  const updateStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: ServiceOrderStatus }) => {
      if (!dealershipId) throw new Error('Dealership invalid');

      const updates: { status: ServiceOrderStatus; completed_at?: string } = { status };
      if (status === 'completed') {
        updates.completed_at = new Date().toISOString();
      }

      const { error } = await supabase
        .from('service_orders')
        .update(updates)
        .eq('id', id)
        .eq('dealership_id', dealershipId);

      if (error) throw error;
    },
    onSuccess: async (_, variables) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.serviceOrders });
      queryClient.invalidateQueries({ queryKey: ['service_order', variables.id] });
      queryClient.invalidateQueries({ queryKey: queryKeys.calendarEvents });
      // Toast is shown by DetailPageHeader — no duplicate here
      const order = orders.find((o) => o.id === variables.id);
      if (profile) {
        await logActivity({
          actionType: 'service_status_changed',
          entityType: 'service_orders',
          entityId: variables.id,
          customerId: order?.customer_id || undefined,
          carId: order?.car_id || undefined,
          description: `Service: status → ${variables.status}`,
        });
        if (order?.customer_id) {
          queryClient.invalidateQueries({ queryKey: ['customer-activity-log', order.customer_id] });
        }
        if (order?.car_id) {
          queryClient.invalidateQueries({ queryKey: ['car-activity-log', order.car_id] });
        }
      }
    },
    onError: (error) => {
      toast.error(error.message || 'Nu s-a putut actualiza statusul.');
    },
  });

  // ---- DELETE ORDER ----
  const deleteOrder = useMutation({
    mutationFn: async (id: string) => {
      if (!dealershipId) throw new Error('Dealership invalid');

      // Fetch order info before deletion for the activity log
      const { data: orderData } = await supabase
        .from('service_orders')
        .select('order_number, customer_id, car_id')
        .eq('id', id)
        .single();

      const { error } = await supabase
        .from('service_orders')
        .update({ deleted_at: new Date().toISOString() })
        .eq('id', id)
        .eq('dealership_id', dealershipId);

      if (error) throw error;
      return {
        id,
        orderNumber: orderData?.order_number,
        customerId: orderData?.customer_id,
        carId: orderData?.car_id,
      };
    },
    onSuccess: async (result) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.serviceOrders });
      queryClient.invalidateQueries({ queryKey: queryKeys.calendarEvents });
      toast.success('Comanda a fost ștearsă.');
      if (profile && result) {
        await logActivity({
          actionType: 'service_deleted',
          entityType: 'service_orders',
          entityId: result.id,
          customerId: result.customerId || undefined,
          carId: result.carId || undefined,
          description: `Comandă service ștearsă: ${result.orderNumber || ''}`,
        });
      }
      if (result?.customerId) {
        queryClient.invalidateQueries({ queryKey: ['customer-activity-log', result.customerId] });
      }
      if (result?.carId) {
        queryClient.invalidateQueries({ queryKey: ['car-activity-log', result.carId] });
      }
    },
    onError: (error) => {
      toast.error(error.message || 'Nu s-a putut șterge comanda.');
    },
  });

  return {
    orders,
    isLoading,
    error,
    kpis,
    addOrder,
    updateOrder,
    updateStatus,
    deleteOrder,
  };
}

// ============================================================================
// SERVER-PAGINATED HOOK (keyset pagination, server-side filters)
// ============================================================================

const SERVICE_ORDER_SELECT = `
  *,
  customer:customers(id, first_name, last_name, company_name, customer_type, phone),
  car:cars(id, make, model, year, vin, registration_number),
  mechanic:profiles!mechanic_id(id, full_name, avatar_url),
  creator:profiles!created_by(id, full_name),
  service_items(*),
  service_parts(*)
`;

export interface UseServiceOrdersPaginatedResult
  extends ServerPaginatedResult<ServiceOrderWithRelations> {
  updateOrder: ReturnType<typeof useServiceOrders>['updateOrder'];
  updateStatus: ReturnType<typeof useServiceOrders>['updateStatus'];
  deleteOrder: ReturnType<typeof useServiceOrders>['deleteOrder'];
}

export function useServiceOrdersPaginated(
  filters: ServiceFilters = {}
): UseServiceOrdersPaginatedResult {
  const { profile } = useAuth();
  const queryClient = useQueryClient();
  const dealershipId = profile?.dealership_id;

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
    if (filters.customerId) {
      result.push({ column: 'customer_id', op: 'eq', value: filters.customerId });
    }

    return result;
  }, [filters.status, filters.priority, filters.mechanicId, filters.carId, filters.customerId]);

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
    softDelete: true,
    queryKeyPrefix: queryKeys.serviceOrders,
  });

  // --- Mutations (forwarded from useServiceOrders) ---
  // We instantiate minimal mutations here to avoid a circular dependency

  const updateOrder = useMutation({
    mutationFn: async ({
      id,
      items,
      parts,
      ...updates
    }: Partial<ServiceOrderInsert> & {
      id: string;
      items?: ServiceItemInsert[];
      parts?: ServicePartInsert[];
    }) => {
      if (!dealershipId) throw new Error('Dealership invalid');

      const { error: updateError } = await supabase
        .from('service_orders')
        .update(updates)
        .eq('id', id)
        .eq('dealership_id', dealershipId);

      if (updateError) throw updateError;

      if (items !== undefined) {
        await supabase.from('service_items').delete().eq('service_order_id', id);
        if (items.length > 0) {
          const { error: itemsError } = await supabase.from('service_items').insert(
            items.map((item, idx) => ({
              service_order_id: id,
              description: item.description,
              item_type: item.item_type || 'labor',
              quantity: item.quantity || 1,
              unit_price: item.unit_price || 0,
              total_price: (item.quantity || 1) * (item.unit_price || 0),
              sort_order: item.sort_order ?? idx,
            }))
          );
          if (itemsError) throw itemsError;
        }
      }

      if (parts !== undefined) {
        await supabase.from('service_parts').delete().eq('service_order_id', id);
        if (parts.length > 0) {
          const { error: partsError } = await supabase.from('service_parts').insert(
            parts.map((part, idx) => ({
              service_order_id: id,
              part_name: part.part_name,
              part_number: part.part_number || null,
              quantity: part.quantity || 1,
              unit_price: part.unit_price || 0,
              total_price: (part.quantity || 1) * (part.unit_price || 0),
              supplier: part.supplier || null,
              sort_order: part.sort_order ?? idx,
            }))
          );
          if (partsError) throw partsError;
        }
      }
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.serviceOrders });
      queryClient.invalidateQueries({ queryKey: ['service_order', variables.id] });
      queryClient.invalidateQueries({ queryKey: queryKeys.calendarEvents });
      toast.success('Comanda a fost actualizată.');
    },
    onError: (error) => {
      toast.error(error.message || 'Nu s-a putut actualiza comanda.');
    },
  });

  const updateStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: ServiceOrderStatus }) => {
      if (!dealershipId) throw new Error('Dealership invalid');

      const updates: { status: ServiceOrderStatus; completed_at?: string } = { status };
      if (status === 'completed') {
        updates.completed_at = new Date().toISOString();
      }

      const { error } = await supabase
        .from('service_orders')
        .update(updates)
        .eq('id', id)
        .eq('dealership_id', dealershipId);

      if (error) throw error;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.serviceOrders });
      queryClient.invalidateQueries({ queryKey: ['service_order', variables.id] });
      queryClient.invalidateQueries({ queryKey: queryKeys.calendarEvents });
      toast.success('Statusul a fost actualizat.');
    },
    onError: (error) => {
      toast.error(error.message || 'Nu s-a putut actualiza statusul.');
    },
  });

  const deleteOrder = useMutation({
    mutationFn: async (id: string) => {
      if (!dealershipId) throw new Error('Dealership invalid');
      const { error } = await supabase
        .from('service_orders')
        .update({ deleted_at: new Date().toISOString() })
        .eq('id', id)
        .eq('dealership_id', dealershipId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.serviceOrders });
      queryClient.invalidateQueries({ queryKey: queryKeys.calendarEvents });
      toast.success('Comanda a fost ștearsă.');
    },
    onError: (error) => {
      toast.error(error.message || 'Nu s-a putut șterge comanda.');
    },
  });

  return {
    ...paginated,
    updateOrder,
    updateStatus,
    deleteOrder,
  };
}

// ============================================================================
// SINGLE ORDER HOOK (for detail page)
// ============================================================================

export function useServiceOrderById(id: string | undefined) {
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;

  return useQuery({
    queryKey: ['service_order', id],
    queryFn: async () => {
      if (!id || !dealershipId) return null;

      const { data, error } = await supabase
        .from('service_orders')
        .select(`
          *,
          customer:customers(id, first_name, last_name, company_name, customer_type, phone),
          car:cars(id, make, model, year, vin, registration_number, horsepower, engine, transmission, fuel_type, stock_number, mileage, list_price, status, vehicle_condition, primary_image_url, warranty_date, warranty_km),
          mechanic:profiles!mechanic_id(id, full_name, avatar_url),
          creator:profiles!created_by(id, full_name),
          service_items(*),
          service_parts(*)
        `)
        .eq('id', id)
        .eq('dealership_id', dealershipId)
        .is('deleted_at', null)
        .single();

      if (error) throw error;
      return data as ServiceOrderWithRelations;
    },
    enabled: !!id && !!dealershipId,
  });
}
