import { type InfiniteData, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import {
  SERVICE_STATUSES,
  type ServiceItemInsert,
  type ServiceOrderInsert,
  type ServiceOrderStatus,
  type ServiceOrderWithRelations,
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
//
// Optimistic updates (add/update/delete/updateStatus) walk BOTH cache
// shapes so add/update/delete appears instantly in list views without
// waiting for the server refetch. Rollback uses per-row snapshots so a
// failure only reverts the targeted row, not unrelated concurrent edits.

interface PageShape {
  rows: ServiceOrderWithRelations[];
  hasMore: boolean;
  cursor: unknown;
  totalCount: number | null;
}

type FlatSnapshot = Array<[readonly unknown[], ServiceOrderWithRelations]>;
type PageSnapshot = Array<[readonly unknown[], ServiceOrderWithRelations]>;

interface UpdateContext {
  prevRows: FlatSnapshot;
  prevPages: PageSnapshot;
}

interface DeleteContext {
  prevRows: FlatSnapshot;
  prevPages: PageSnapshot;
}

function isInfinitePages(value: unknown): value is InfiniteData<PageShape> {
  if (!value || typeof value !== 'object') return false;
  const v = value as { pages?: unknown; pageParams?: unknown };
  if (!Array.isArray(v.pages) || !Array.isArray(v.pageParams)) return false;
  if (v.pages.length === 0) return true;
  const first = v.pages[0] as { rows?: unknown } | null;
  return !!first && Array.isArray(first.rows);
}

export function useServiceMutations() {
  const { profile } = useAuth();
  const queryClient = useQueryClient();
  const dealershipId = profile?.dealership_id;

  // Flat cache:       `['service_orders', dealershipId, filters]`
  // Paginated cache:  `['service_orders', 'paginated', dealershipId, {...}]`
  const flatKey = dealershipId ? [...queryKeys.serviceOrders, dealershipId] : null;
  const paginatedKey = dealershipId
    ? [...queryKeys.serviceOrders, 'paginated', dealershipId]
    : null;

  async function invalidateRelated(
    customerId?: string | null,
    carId?: string | null,
    orderId?: string | null
  ) {
    // Broad `['service_orders']` prefix is intentional: catches the flat
    // list, the paginated infinite cache, the KPI-counts query
    // (`[...serviceOrders, 'kpi-counts', dealershipId]`), and any other
    // derived caches that share the prefix. Narrowing it would leave
    // kpi-counts stale after every mutation.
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
      invalidations.push(
        queryClient.invalidateQueries({ queryKey: queryKeys.carActivityLog(carId) })
      );
    }
    await Promise.all(invalidations);
  }

  /** Snapshot current rows by id from both caches so we can roll back on error. */
  function snapshotById(id: string): UpdateContext {
    const prevRows: FlatSnapshot = [];
    const prevPages: PageSnapshot = [];
    if (!flatKey || !paginatedKey) return { prevRows, prevPages };

    for (const [key, value] of queryClient.getQueriesData<ServiceOrderWithRelations[]>({
      queryKey: flatKey,
    })) {
      if (!Array.isArray(value)) continue;
      const row = value.find((r) => r.id === id);
      if (row) prevRows.push([key, row]);
    }
    for (const [key, value] of queryClient.getQueriesData({ queryKey: paginatedKey })) {
      if (!isInfinitePages(value)) continue;
      for (const page of value.pages) {
        const row = page.rows.find((r) => r.id === id);
        if (row) {
          prevPages.push([key, row]);
          break;
        }
      }
    }
    return { prevRows, prevPages };
  }

  /** Patch matching rows in both caches with `patch`. Called from onMutate. */
  function patchRowInCaches(id: string, patch: Partial<ServiceOrderWithRelations>) {
    if (!flatKey || !paginatedKey) return;
    queryClient.setQueriesData<ServiceOrderWithRelations[]>({ queryKey: flatKey }, (old) => {
      if (!Array.isArray(old)) return old;
      return old.map((r) => (r.id === id ? { ...r, ...patch } : r));
    });
    queryClient.setQueriesData<InfiniteData<PageShape>>({ queryKey: paginatedKey }, (old) => {
      if (!isInfinitePages(old)) return old;
      return {
        ...old,
        pages: old.pages.map((page) => ({
          ...page,
          rows: page.rows.map((r) => (r.id === id ? { ...r, ...patch } : r)),
        })),
      };
    });
  }

  /** Rollback helper — restore per-row snapshots into their original cache keys. */
  function rollbackSnapshot(ctx: UpdateContext | DeleteContext) {
    for (const [key, prevRow] of ctx.prevRows) {
      queryClient.setQueryData<ServiceOrderWithRelations[]>(key, (old) => {
        if (!Array.isArray(old)) return old;
        const exists = old.some((r) => r.id === prevRow.id);
        return exists ? old.map((r) => (r.id === prevRow.id ? prevRow : r)) : [prevRow, ...old];
      });
    }
    for (const [key, prevRow] of ctx.prevPages) {
      queryClient.setQueryData<InfiniteData<PageShape>>(key, (old) => {
        if (!isInfinitePages(old)) return old;
        let restored = false;
        const pages = old.pages.map((page) => {
          if (page.rows.some((r) => r.id === prevRow.id)) {
            restored = true;
            return {
              ...page,
              rows: page.rows.map((r) => (r.id === prevRow.id ? prevRow : r)),
            };
          }
          return page;
        });
        if (!restored && pages.length > 0) {
          const [firstPage, ...rest] = pages;
          return {
            ...old,
            pages: [{ ...firstPage, rows: [prevRow, ...firstPage.rows] }, ...rest],
          };
        }
        return { ...old, pages };
      });
    }
  }

  // ---- ADD ----
  // Parent + items + parts are inserted in one transaction via the
  // create_service_order_atomic RPC. If a child insert fails, the parent
  // rolls back — no orphan service_orders row.
  const addOrder = useMutation({
    mutationFn: async (input: ServiceOrderInsert) => {
      if (!dealershipId || !profile?.id) throw new Error('Nu sunteți autentificat');

      const { items, parts, ...orderData } = input;

      const { data: order, error } = await supabase.rpc('create_service_order_atomic', {
        p_order: orderData as unknown as Record<string, unknown>,
        p_items: (items ?? []) as unknown as Record<string, unknown>[],
        p_parts: (parts ?? []) as unknown as Record<string, unknown>[],
        p_dealership_id: dealershipId,
        p_created_by: profile.id,
      });
      if (error) throw error;
      if (!order) throw new Error('RPC create_service_order_atomic a returnat un rând gol');
      return order as ServiceOrderWithRelations;
    },
    onSuccess: async (order) => {
      toast.success('Comanda de service a fost creată.');

      // Optimistically splice the new row into every flat + paginated cache
      // so list views see it without waiting for the invalidate refetch.
      // The row has no joined relations yet (customer, car, items, parts);
      // the subsequent invalidateQueries triggers a proper refetch that
      // hydrates them.
      if (flatKey) {
        queryClient.setQueriesData<ServiceOrderWithRelations[]>({ queryKey: flatKey }, (old) => {
          if (!Array.isArray(old)) return old;
          return [order as ServiceOrderWithRelations, ...old.filter((r) => r.id !== order.id)];
        });
      }
      if (paginatedKey) {
        queryClient.setQueriesData<InfiniteData<PageShape>>({ queryKey: paginatedKey }, (old) => {
          if (!isInfinitePages(old) || old.pages.length === 0) return old;
          const [firstPage, ...rest] = old.pages;
          return {
            ...old,
            pages: [
              {
                ...firstPage,
                rows: [
                  order as ServiceOrderWithRelations,
                  ...firstPage.rows.filter((r) => r.id !== order.id),
                ],
                totalCount:
                  typeof firstPage.totalCount === 'number'
                    ? firstPage.totalCount + 1
                    : firstPage.totalCount,
              },
              ...rest,
            ],
          };
        });
      }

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
    // Single-transaction update via update_service_order_atomic. Items and
    // parts are full replacements when passed (undefined = leave alone).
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

      const { data: updatedOrder, error } = await supabase.rpc('update_service_order_atomic', {
        p_id: id,
        p_updates: updates as unknown as Record<string, unknown>,
        p_items: items === undefined ? null : (items as unknown as Record<string, unknown>[]),
        p_parts: parts === undefined ? null : (parts as unknown as Record<string, unknown>[]),
      });
      if (error) throw error;
      if (!updatedOrder) throw new Error('RPC update_service_order_atomic a returnat un rând gol');
      return { id, order: updatedOrder as ServiceOrderWithRelations };
    },
    onMutate: async ({ id, items: _i, parts: _p, ...updates }): Promise<UpdateContext> => {
      if (!flatKey || !paginatedKey) return { prevRows: [], prevPages: [] };
      await queryClient.cancelQueries({ queryKey: flatKey });
      await queryClient.cancelQueries({ queryKey: paginatedKey });
      const ctx = snapshotById(id);
      patchRowInCaches(id, updates as Partial<ServiceOrderWithRelations>);
      return ctx;
    },
    onSuccess: async (result, variables) => {
      toast.success('Comanda a fost actualizată.');
      queryClient.invalidateQueries({ queryKey: ['service_order', variables.id] });

      if (profile && result.order) {
        await logActivity({
          actionType: 'service_updated',
          entityType: 'service_orders',
          entityId: variables.id,
          customerId: result.order.customer_id || undefined,
          carId: result.order.car_id || undefined,
          description: `Comandă service actualizată: ${result.order.order_number}`,
        });
      }
      await invalidateRelated(result.order?.customer_id, result.order?.car_id, variables.id);
    },
    onError: (error, _vars, context) => {
      const ctx = context as UpdateContext | undefined;
      if (ctx) rollbackSnapshot(ctx);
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
      const { data, error } = await supabase
        .from('service_orders')
        .update(updates)
        .eq('id', id)
        .eq('dealership_id', dealershipId)
        .select('customer_id, car_id')
        .maybeSingle();
      if (error) throw error;
      return { id, status, order: data };
    },
    onMutate: async ({ id, status }): Promise<UpdateContext> => {
      if (!flatKey || !paginatedKey) return { prevRows: [], prevPages: [] };
      await queryClient.cancelQueries({ queryKey: flatKey });
      await queryClient.cancelQueries({ queryKey: paginatedKey });
      const ctx = snapshotById(id);
      const completedAt = status === 'completed' ? new Date().toISOString() : null;
      patchRowInCaches(id, {
        status,
        completed_at: completedAt,
      } as Partial<ServiceOrderWithRelations>);
      return ctx;
    },
    onSuccess: async (result) => {
      queryClient.invalidateQueries({ queryKey: ['service_order', result.id] });

      if (profile) {
        const statusLabel =
          SERVICE_STATUSES.find((s) => s.value === result.status)?.label || result.status;
        await logActivity({
          actionType: 'service_status_changed',
          entityType: 'service_orders',
          entityId: result.id,
          customerId: result.order?.customer_id || undefined,
          carId: result.order?.car_id || undefined,
          description: `Serviciu actualizat: ${statusLabel}`,
        });
      }
      await invalidateRelated(result.order?.customer_id, result.order?.car_id, result.id);
    },
    onError: (error, _vars, context) => {
      const ctx = context as UpdateContext | undefined;
      if (ctx) rollbackSnapshot(ctx);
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
    onMutate: async (id): Promise<DeleteContext> => {
      if (!flatKey || !paginatedKey) return { prevRows: [], prevPages: [] };
      await queryClient.cancelQueries({ queryKey: flatKey });
      await queryClient.cancelQueries({ queryKey: paginatedKey });
      const ctx = snapshotById(id);

      // Optimistically drop the row from both caches
      queryClient.setQueriesData<ServiceOrderWithRelations[]>({ queryKey: flatKey }, (old) => {
        if (!Array.isArray(old)) return old;
        return old.filter((r) => r.id !== id);
      });
      queryClient.setQueriesData<InfiniteData<PageShape>>({ queryKey: paginatedKey }, (old) => {
        if (!isInfinitePages(old)) return old;
        return {
          ...old,
          pages: old.pages.map((page) => ({
            ...page,
            rows: page.rows.filter((r) => r.id !== id),
            totalCount:
              typeof page.totalCount === 'number'
                ? Math.max(0, page.totalCount - 1)
                : page.totalCount,
          })),
        };
      });

      return ctx;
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
    onError: (error, _vars, context) => {
      const ctx = context as DeleteContext | undefined;
      if (ctx) rollbackSnapshot(ctx);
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
