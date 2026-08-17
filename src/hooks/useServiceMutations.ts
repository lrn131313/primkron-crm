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
import type { Json } from '@/integrations/supabase/types';
import { logActivity } from '@/lib/activityLogger';
import { aratEroarea } from '@/lib/aratEroarea';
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
  prevDetail: ServiceOrderWithRelations | null;
}

interface DeleteContext {
  prevRows: FlatSnapshot;
  prevPages: PageSnapshot;
  prevDetail: ServiceOrderWithRelations | null;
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

  async function invalidateRelated(carId?: string | null, orderId?: string | null) {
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
    if (carId) {
      invalidations.push(
        queryClient.invalidateQueries({ queryKey: queryKeys.carActivityLog(carId) })
      );
    }
    await Promise.all(invalidations);
  }

  /** Snapshot current rows by id from both caches so we can roll back on
   *  error. Also snapshots the single-order detail cache (closes SVC-M7). */
  function snapshotById(id: string): UpdateContext {
    const prevRows: FlatSnapshot = [];
    const prevPages: PageSnapshot = [];
    let prevDetail: ServiceOrderWithRelations | null = null;
    if (!flatKey || !paginatedKey) return { prevRows, prevPages, prevDetail };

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
    // Detail cache — key is ['service_order', id, dealershipId]. Read all
    // matches in case the dealership disambiguator differs (saas_admin edge).
    for (const [, value] of queryClient.getQueriesData<ServiceOrderWithRelations>({
      queryKey: ['service_order', id],
    })) {
      if (
        value &&
        typeof value === 'object' &&
        'id' in value &&
        (value as { id: string }).id === id
      ) {
        prevDetail = value as ServiceOrderWithRelations;
        break;
      }
    }
    return { prevRows, prevPages, prevDetail };
  }

  /** Patch matching rows in both caches with `patch`. Called from onMutate.
   *  Also patches the single-order detail cache so the detail page reflects
   *  the optimistic edit until the refetch (SVC-M7). */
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
    queryClient.setQueriesData<ServiceOrderWithRelations>(
      { queryKey: ['service_order', id] },
      (old) => (old && old.id === id ? { ...old, ...patch } : old)
    );
  }

  /** Rollback helper — restore per-row snapshots into their original cache
   *  keys, plus the single-order detail cache when it was patched. */
  function rollbackSnapshot(ctx: UpdateContext | DeleteContext) {
    if (ctx.prevDetail) {
      const detailId = ctx.prevDetail.id;
      const snapshot = ctx.prevDetail;
      queryClient.setQueriesData<ServiceOrderWithRelations>(
        { queryKey: ['service_order', detailId] },
        () => snapshot
      );
    }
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

      // p_created_by is ignored server-side from 20260514220000 onwards — the
      // RPC derives the creator from auth.uid() (SVC-S2). We still send it for
      // backward-compat with deployments that haven't applied the migration yet.
      const { data: order, error } = await supabase.rpc('create_service_order_atomic', {
        p_order: orderData as unknown as Json,
        p_items: (items ?? []) as unknown as Json,
        p_parts: (parts ?? []) as unknown as Json,
        p_dealership_id: dealershipId,
        p_created_by: profile.id,
      });
      if (error) throw error;
      if (!order) throw new Error('RPC create_service_order_atomic a returnat un rând gol');
      return order as unknown as ServiceOrderWithRelations;
    },
    onSuccess: async (order) => {
      toast.success('Comanda de service a fost creată.');

      // Optimistically splice the new row into every flat + paginated cache
      // so list views see it without waiting for the invalidate refetch.
      // The row has no joined relations yet (car, mechanic, items, parts);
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
          carId: order.car_id || undefined,
          description: `Comandă service creată: ${order.order_number}`,
        });
      }
      await invalidateRelated(order.car_id, order.id);
    },
    onError: (error) => {
      aratEroarea(error, 'Nu s-a putut crea comanda.');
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
      ...rawUpdates
    }: Partial<ServiceOrderInsert> & {
      id: string;
      items?: ServiceItemInsert[];
      parts?: ServicePartInsert[];
    }) => {
      if (!dealershipId) throw new Error('Dealership invalid');

      // Whitelist to fields the RPC honors. Strips anything the caller spread
      // in by accident (id, created_by, dealership_id, status, etc.) — RPC
      // ignores extras but defense-in-depth at the source (SVC-M2).
      const updates = pickUpdatableServiceFields(rawUpdates);

      const { data: updatedOrder, error } = await supabase.rpc('update_service_order_atomic', {
        p_id: id,
        p_updates: updates as unknown as Json,
        p_items: items === undefined ? null : (items as unknown as Json),
        p_parts: parts === undefined ? null : (parts as unknown as Json),
      });
      if (error) throw error;
      if (!updatedOrder) throw new Error('RPC update_service_order_atomic a returnat un rând gol');
      return { id, order: updatedOrder as unknown as ServiceOrderWithRelations };
    },
    onMutate: async ({ id, items: _i, parts: _p, ...rawUpdates }): Promise<UpdateContext> => {
      if (!flatKey || !paginatedKey) return { prevRows: [], prevPages: [], prevDetail: null };
      await queryClient.cancelQueries({ queryKey: flatKey });
      await queryClient.cancelQueries({ queryKey: paginatedKey });
      const ctx = snapshotById(id);
      const updates = pickUpdatableServiceFields(rawUpdates);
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
          carId: result.order.car_id || undefined,
          description: `Comandă service actualizată: ${result.order.order_number}`,
        });
      }
      await invalidateRelated(result.order?.car_id, variables.id);
    },
    onError: (error, _vars, context) => {
      const ctx = context as UpdateContext | undefined;
      if (ctx) rollbackSnapshot(ctx);
      aratEroarea(error, 'Nu s-a putut actualiza comanda.');
    },
  });

  // ---- UPDATE STATUS ----
  // Routes through the `change_service_status` RPC which:
  //   * tenant-gates the change against the caller's profile (SVC-S1),
  //   * validates the transition against the state-machine matrix,
  //   * sets completed_at server-side,
  //   * is the ONLY path that can mutate `status` — a BEFORE UPDATE trigger
  //     rejects direct UPDATEs (defense in depth).
  const updateStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: ServiceOrderStatus }) => {
      if (!dealershipId) throw new Error('Dealership invalid');
      // RPC ships in migration 20260514220000; supabase types haven't been
      // regenerated yet on this worktree so cast through the loose-typed entry.
      const { data, error } = await (
        supabase.rpc as unknown as (
          name: 'change_service_status',
          args: { p_id: string; p_status: string }
        ) => Promise<{ data: { car_id: string | null } | null; error: Error | null }>
      )('change_service_status', { p_id: id, p_status: status });
      if (error) throw error;
      return { id, status, order: data };
    },
    onMutate: async ({ id, status }): Promise<UpdateContext> => {
      if (!flatKey || !paginatedKey) return { prevRows: [], prevPages: [], prevDetail: null };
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
          carId: result.order?.car_id || undefined,
          description: `Serviciu actualizat: ${statusLabel}`,
        });
      }
      await invalidateRelated(result.order?.car_id, result.id);
    },
    onError: (error, _vars, context) => {
      const ctx = context as UpdateContext | undefined;
      if (ctx) rollbackSnapshot(ctx);
      aratEroarea(error, 'Nu s-a putut actualiza statusul.');
    },
  });

  // ---- DELETE (hard, cascade) ----
  // Calls `delete_service_order_cascade` RPC which validates tenant +
  // refuses when invoices are linked + collects storage paths before nuking
  // the row. We then clean up the photo / document buckets client-side
  // (storage.objects has a BEFORE DELETE trigger that rejects DB-side
  // deletes, per the cars audit lesson).
  const deleteOrder = useMutation({
    mutationFn: async (id: string) => {
      if (!dealershipId) throw new Error('Dealership invalid');

      // RPC ships in migration 20260514210000; supabase types haven't been
      // regenerated yet on this worktree so cast through the loose-typed entry.
      type DeleteCascadeResult = {
        order_number: string | null;
        photo_paths: string[];
        document_urls: string[];
      };
      const { data, error } = await (
        supabase.rpc as unknown as (
          name: 'delete_service_order_cascade',
          args: { p_id: string }
        ) => Promise<{ data: DeleteCascadeResult | null; error: Error | null }>
      )('delete_service_order_cascade', { p_id: id });
      if (error) throw error;
      if (!data) throw new Error('Comanda nu a fost găsită');

      const result = data;

      // Best-effort storage cleanup. We collect failures but don't throw —
      // the DB row is already gone; orphans are visible only to admins.
      if (result.photo_paths.length > 0) {
        await supabase.storage.from('service-photos').remove(result.photo_paths);
      }
      if (result.document_urls.length > 0) {
        const docPaths = result.document_urls
          .map((url) => url.split('/service-files/')[1])
          .filter((p): p is string => !!p)
          .map((p) => decodeURIComponent(p));
        if (docPaths.length > 0) {
          await supabase.storage.from('service-files').remove(docPaths);
        }
      }

      // Fetch car_id from the (already deleted) breadcrumb so onSuccess can
      // invalidate the car activity log. Use the activity_log entry the RPC
      // just inserted.
      const { data: breadcrumb } = await supabase
        .from('activity_log')
        .select('car_id')
        .eq('entity_type', 'service_orders')
        .eq('entity_id', id)
        .eq('action_type', 'service_deleted')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      return {
        id,
        orderNumber: result.order_number ?? undefined,
        carId: breadcrumb?.car_id ?? undefined,
      };
    },
    onMutate: async (id): Promise<DeleteContext> => {
      if (!flatKey || !paginatedKey) return { prevRows: [], prevPages: [], prevDetail: null };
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
      // The RPC already wrote the breadcrumb in activity_log — don't double-log.
      await invalidateRelated(result.carId, result.id);
    },
    onError: (error, _vars, context) => {
      const ctx = context as DeleteContext | undefined;
      if (ctx) rollbackSnapshot(ctx);
      aratEroarea(error, 'Nu s-a putut șterge comanda.');
    },
  });

  return {
    addOrder,
    updateOrder,
    updateStatus,
    deleteOrder,
  };
}

/** Whitelist of fields the `update_service_order_atomic` RPC honors. Strips
 *  everything else from a caller's spread payload — `dealership_id`,
 *  `created_by`, `id`, generated columns, etc. (SVC-M2). `status` is allowed
 *  here because the RPC forbids it server-side; if we drop it client-side
 *  too, callers that accidentally pass `status` get a silent no-op instead
 *  of the actionable RPC error. */
const UPDATABLE_SERVICE_FIELDS = new Set<string>([
  'car_id',
  'mechanic_id',
  'mechanic_text',
  'title',
  'priority',
  'reception_date',
  'estimated_completion',
  'completed_at',
  'km_at_reception',
  'client_request',
  'warranty_until',
  'currency',
  'exchange_rate',
  'status',
]);

function pickUpdatableServiceFields(raw: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(raw)) {
    if (UPDATABLE_SERVICE_FIELDS.has(key)) out[key] = raw[key];
  }
  return out;
}

/*
 * Aici era `humanizeServiceDeleteError`, un traducător scris doar pentru
 * ştergerea comenzii de service. Traducea două mesaje englezeşti — şi le lăsa
 * pe toate celelalte să treacă aşa cum erau. Măsurat 17 aug 2026:
 * `delete_service_order_cascade` ridică şi `feature_not_in_plan`, şi
 * „service order id is required" — amândouă ajungeau pe ecran ÎN ENGLEZĂ.
 *
 * Cele două traduceri au urcat în `ERROR_MAP` din `translateDbError.ts`, unde
 * `Unauthorized` şi „not found" apar oricum în zeci de alte funcţii. Un
 * dicţionar pentru toată casa, nu unul în fiecare cameră.
 */
