import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import {
  SERVICE_STATUSES,
  type ServiceItemInsert,
  type ServiceOrderInsert,
  type ServiceOrderStatus,
  type ServicePartInsert,
} from '@/hooks/useServiceOrders';
import { supabase } from '@/integrations/supabase/client';
import { logActivity } from '@/lib/activityLogger';
import { queryKeys } from '@/lib/queryKeys';

// Centralized mutations for service_orders.
//
// Both `useServiceOrders` (flat list) and `useServiceOrdersPaginated`
// (InfiniteData) consume this hook so mutation behavior — activity log,
// cache invalidation, toast copy — stays identical across cache shapes.
// Previously both hooks defined their own mutations; the paginated copy
// silently dropped activity logging and customer/car-feed invalidation.

export function useServiceMutations() {
  const { profile } = useAuth();
  const queryClient = useQueryClient();
  const dealershipId = profile?.dealership_id;

  async function invalidateRelated(
    customerId?: string | null,
    carId?: string | null,
    orderId?: string | null
  ) {
    const invalidations: Promise<unknown>[] = [
      queryClient.invalidateQueries({ queryKey: queryKeys.serviceOrders }),
      queryClient.invalidateQueries({ queryKey: queryKeys.calendarEvents }),
    ];
    if (orderId) {
      invalidations.push(
        queryClient.invalidateQueries({ queryKey: ['service-activity-log', orderId] })
      );
    }
    if (customerId) {
      invalidations.push(
        queryClient.invalidateQueries({ queryKey: ['customer-activity-log', customerId] })
      );
    }
    if (carId) {
      invalidations.push(queryClient.invalidateQueries({ queryKey: ['car-activity-log', carId] }));
    }
    await Promise.all(invalidations);
  }

  // ---- ADD ----
  const addOrder = useMutation({
    mutationFn: async (input: ServiceOrderInsert) => {
      if (!dealershipId || !profile?.id) throw new Error('Nu sunteți autentificat');

      const { items, parts, ...orderData } = input;
      if (orderData.reception_date === '') orderData.reception_date = new Date().toISOString();
      if (orderData.estimated_completion === '') orderData.estimated_completion = null;

      const { data: order, error: orderError } = await supabase
        .from('service_orders')
        .insert({
          ...orderData,
          dealership_id: dealershipId,
          created_by: profile.id,
          order_number: '',
        })
        .select()
        .single();
      if (orderError) throw orderError;

      if (items && items.length > 0) {
        const { error: itemsError } = await supabase.from('service_items').insert(
          items.map((item: ServiceItemInsert, idx: number) => {
            const quantity = item.quantity ?? 1;
            const unitPrice = item.unit_price ?? 0;
            return {
              service_order_id: order.id,
              description: item.description,
              item_type: item.item_type ?? 'labor',
              quantity,
              unit_price: unitPrice,
              total_price: quantity * unitPrice,
              sort_order: item.sort_order ?? idx,
            };
          })
        );
        if (itemsError) throw itemsError;
      }

      if (parts && parts.length > 0) {
        const { error: partsError } = await supabase.from('service_parts').insert(
          parts.map((part: ServicePartInsert, idx: number) => {
            const quantity = part.quantity ?? 1;
            const unitPrice = part.unit_price ?? 0;
            return {
              service_order_id: order.id,
              part_name: part.part_name,
              part_number: part.part_number ?? null,
              quantity,
              unit_price: unitPrice,
              total_price: quantity * unitPrice,
              supplier: part.supplier ?? null,
              sort_order: part.sort_order ?? idx,
            };
          })
        );
        if (partsError) throw partsError;
      }

      return order;
    },
    onSuccess: async (order) => {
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
        if (order.internal_notes?.trim() && dealershipId) {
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
            toast.warning('Comanda a fost creată, dar nota internă nu a putut fi salvată.');
          }
        }
      }
      await invalidateRelated(order.customer_id, order.car_id, order.id);
    },
    onError: (error) => {
      toast.error(error.message || 'Nu s-a putut crea comanda.');
    },
  });

  // ---- UPDATE ----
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
            items.map((item, idx) => {
              const quantity = item.quantity ?? 1;
              const unitPrice = item.unit_price ?? 0;
              return {
                service_order_id: id,
                description: item.description,
                item_type: item.item_type ?? 'labor',
                quantity,
                unit_price: unitPrice,
                total_price: quantity * unitPrice,
                sort_order: item.sort_order ?? idx,
              };
            })
          );
          if (itemsError) throw itemsError;
        }
      }

      if (parts !== undefined) {
        await supabase.from('service_parts').delete().eq('service_order_id', id);
        if (parts.length > 0) {
          const { error: partsError } = await supabase.from('service_parts').insert(
            parts.map((part, idx) => {
              const quantity = part.quantity ?? 1;
              const unitPrice = part.unit_price ?? 0;
              return {
                service_order_id: id,
                part_name: part.part_name,
                part_number: part.part_number ?? null,
                quantity,
                unit_price: unitPrice,
                total_price: quantity * unitPrice,
                supplier: part.supplier ?? null,
                sort_order: part.sort_order ?? idx,
              };
            })
          );
          if (partsError) throw partsError;
        }
      }

      return id;
    },
    onSuccess: async (_data, variables) => {
      toast.success('Comanda a fost actualizată.');
      queryClient.invalidateQueries({ queryKey: ['service_order', variables.id] });

      // Fetch customer/car from DB (read hook data not available here)
      const { data: order } = await supabase
        .from('service_orders')
        .select('order_number, customer_id, car_id')
        .eq('id', variables.id)
        .maybeSingle();

      if (profile && order) {
        await logActivity({
          actionType: 'service_updated',
          entityType: 'service_orders',
          entityId: variables.id,
          customerId: order.customer_id || undefined,
          carId: order.car_id || undefined,
          description: `Comandă service actualizată: ${order.order_number}`,
        });
      }
      await invalidateRelated(order?.customer_id, order?.car_id, variables.id);
    },
    onError: (error) => {
      toast.error(error.message || 'Nu s-a putut actualiza comanda.');
    },
  });

  // ---- UPDATE STATUS ----
  const updateStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: ServiceOrderStatus }) => {
      if (!dealershipId) throw new Error('Dealership invalid');
      // Setting completed_at to null on non-completed transitions avoids
      // a stale timestamp when an order is reopened.
      const updates: { status: ServiceOrderStatus; completed_at: string | null } = {
        status,
        completed_at: status === 'completed' ? new Date().toISOString() : null,
      };
      const { error } = await supabase
        .from('service_orders')
        .update(updates)
        .eq('id', id)
        .eq('dealership_id', dealershipId);
      if (error) throw error;
    },
    onSuccess: async (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['service_order', variables.id] });

      const { data: order } = await supabase
        .from('service_orders')
        .select('customer_id, car_id')
        .eq('id', variables.id)
        .maybeSingle();

      if (profile) {
        const statusLabel =
          SERVICE_STATUSES.find((s) => s.value === variables.status)?.label || variables.status;
        await logActivity({
          actionType: 'service_status_changed',
          entityType: 'service_orders',
          entityId: variables.id,
          customerId: order?.customer_id || undefined,
          carId: order?.car_id || undefined,
          description: `Service status: ${statusLabel}`,
        });
      }
      await invalidateRelated(order?.customer_id, order?.car_id, variables.id);
    },
    onError: (error) => {
      toast.error(error.message || 'Nu s-a putut actualiza statusul.');
    },
  });

  // ---- DELETE (soft) ----
  const deleteOrder = useMutation({
    mutationFn: async (id: string) => {
      if (!dealershipId) throw new Error('Dealership invalid');

      const { data: orderData } = await supabase
        .from('service_orders')
        .select('order_number, customer_id, car_id')
        .eq('id', id)
        .maybeSingle();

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
      toast.success('Comanda a fost ștearsă.');
      if (profile) {
        await logActivity({
          actionType: 'service_deleted',
          entityType: 'service_orders',
          entityId: result.id,
          customerId: result.customerId || undefined,
          carId: result.carId || undefined,
          description: `Comandă service ștearsă: ${result.orderNumber || ''}`,
        });
      }
      await invalidateRelated(result.customerId, result.carId, result.id);
    },
    onError: (error) => {
      toast.error(error.message || 'Nu s-a putut șterge comanda.');
    },
  });

  return {
    addOrder,
    updateOrder,
    updateStatus,
    deleteOrder,
  };
}
