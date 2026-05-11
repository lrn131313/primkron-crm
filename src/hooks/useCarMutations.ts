import { type InfiniteData, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useCurrentBranch } from '@/components/layout/BranchSelector';
import { useAuth } from '@/hooks/useAuth';
import type { Car, CarInsert, CarUpdate } from '@/hooks/useCars';
import { supabase } from '@/integrations/supabase/client';
import { logActivity } from '@/lib/activityLogger';
import { queryKeys } from '@/lib/queryKeys';

// Paginated caches are stored as React Query `InfiniteData<PageShape>` where
// each page has a `rows: Car[]` array (see `useServerPaginatedQuery`). A pure
// `Array.isArray` guard would skip these caches silently, so the patching
// below walks both shapes.
interface PageShape {
  rows: Car[];
  hasMore: boolean;
  cursor: unknown;
  totalCount: number | null;
}

function isInfinitePages(value: unknown): value is InfiniteData<PageShape> {
  if (!value || typeof value !== 'object') return false;
  const v = value as { pages?: unknown; pageParams?: unknown };
  if (!Array.isArray(v.pages) || !Array.isArray(v.pageParams)) return false;
  if (v.pages.length === 0) return true;
  const first = v.pages[0] as { rows?: unknown } | null;
  return !!first && Array.isArray(first.rows);
}

type FlatSnapshot = Array<[readonly unknown[], Car]>;
type PageSnapshot = Array<[readonly unknown[], Car]>;

interface MutationContext {
  prevRows: FlatSnapshot;
  prevPages: PageSnapshot;
}

const CAR_STATUS_LABELS: Record<string, string> = {
  available: 'Disponibil',
  reserved: 'Rezervat',
  sold: 'Vândut',
  sold_pending: 'Vânzare în curs',
  in_transit: 'Pe drum',
  in_compliance: 'Conformizare',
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
        // CARS-Q1: no console.error — the toast in onError surfaces the
        // message to the user, and the structured error already propagates
        // through React Query for any Sentry transport.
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
      if (!data) {
        queryClient.invalidateQueries({ queryKey: queryKeys.cars });
        return;
      }
      // Splice the new row into flat caches (Car[]) so list views reflect
      // the add immediately. Filtered caches that exclude this row
      // self-correct on the next refetch.
      queryClient.setQueriesData<Car[]>({ queryKey: [...queryKeys.cars, dealershipId] }, (old) => {
        if (!Array.isArray(old)) return old;
        return [data as Car, ...old.filter((c) => c.id !== data.id)];
      });
      // Splice into every paginated (InfiniteData<PageShape>) cache: the new
      // row goes to the top of the first page so infinite-scroll list views
      // see it immediately without waiting for an invalidate refetch.
      queryClient.setQueriesData<InfiniteData<PageShape>>(
        { queryKey: [...queryKeys.cars, 'paginated', dealershipId] },
        (old) => {
          if (!isInfinitePages(old) || old.pages.length === 0) return old;
          const [firstPage, ...rest] = old.pages;
          return {
            ...old,
            pages: [
              {
                ...firstPage,
                rows: [data as Car, ...firstPage.rows.filter((c) => c.id !== data.id)],
                totalCount:
                  typeof firstPage.totalCount === 'number'
                    ? firstPage.totalCount + 1
                    : firstPage.totalCount,
              },
              ...rest,
            ],
          };
        }
      );
      // CARS-MQ1: narrow invalidate. The flat + paginated caches were just
      // patched in-place by setQueriesData above; broadening to the whole
      // queryKeys.cars prefix would refetch and overwrite that patch
      // (wasted bandwidth + occasional flicker). Search/by-id caches are
      // the ones the optimistic splice doesn't cover.
      queryClient.invalidateQueries({ queryKey: [...queryKeys.cars, 'search'] });
      queryClient.invalidateQueries({ queryKey: ['car'] });
      if (profile) {
        await logActivity({
          actionType: 'car_created',
          entityType: 'cars',
          entityId: data.id,
          carId: data.id,
          description: `Mașină adăugată: ${data.make} ${data.model}`,
        });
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

      // CARS-M1 (defense L1): cars cannot be transferred between dealerships,
      // resurrected from soft-delete, or have their lineage (id/added_by/
      // created_at) rewritten. Loud-fail at the call site instead of letting
      // a malformed payload reach the DB (where the trigger from migration
      // 20260511120000 + RLS WITH CHECK would block it anyway, but with
      // opaque error messages).
      for (const field of [
        'dealership_id',
        'id',
        'added_by',
        'created_at',
        'deleted_at',
      ] as const) {
        if (field in updates) {
          throw new Error(`Câmp imutabil pe cars: "${field}"`);
        }
      }

      // Fetch previous status for reservation change detection + updated_at for optimistic locking
      const { data: prevCar } = await supabase
        .from('cars')
        .select('status, make, model, sold_to, updated_at')
        .eq('id', id)
        .eq('dealership_id', dealershipId)
        .is('deleted_at', null)
        .single();

      // Strip total_cost (GENERATED column) and updated_at (used for locking,
      // not for update payload)
      const {
        total_cost: _tc,
        updated_at: passedUpdatedAt,
        ...safeUpdates
      } = updates as Record<string, unknown>;

      // CARS-M4: optimistic lock requires caller-provided updated_at.
      // Falling back to a freshly-fetched value would mean the lock matches
      // the row state we just read — defeating the purpose. If the caller
      // didn't load updated_at, the update goes through without a lock and
      // last-write-wins, which is the honest behavior (no false sense of
      // protection).
      const lockUpdatedAt = passedUpdatedAt as string | null | undefined;

      let query = supabase
        .from('cars')
        .update(safeUpdates)
        .eq('id', id)
        .eq('dealership_id', dealershipId)
        .is('deleted_at', null); // CARS-M2: never mutate soft-deleted rows

      // Optimistic locking: only update if row hasn't changed since loaded.
      // onMutate applies an optimistic patch; if this lock rejects the write,
      // onError restores the per-row snapshot (brief flicker in the conflict
      // path is acceptable — the toast explains the rejection).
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
    onMutate: async ({ id, ...updates }): Promise<MutationContext> => {
      if (!dealershipId) {
        return { prevRows: [], prevPages: [] };
      }
      const flatKey = [...queryKeys.cars, dealershipId];
      const paginatedKey = [...queryKeys.cars, 'paginated', dealershipId];
      await queryClient.cancelQueries({ queryKey: flatKey });
      await queryClient.cancelQueries({ queryKey: paginatedKey });

      const prevRows: FlatSnapshot = [];
      const prevPages: PageSnapshot = [];

      for (const [key, value] of queryClient.getQueriesData<Car[]>({ queryKey: flatKey })) {
        if (!Array.isArray(value)) continue;
        const row = value.find((c) => c.id === id);
        if (row) prevRows.push([key, row]);
      }
      for (const [key, value] of queryClient.getQueriesData({ queryKey: paginatedKey })) {
        if (!isInfinitePages(value)) continue;
        for (const page of value.pages) {
          const row = page.rows.find((c) => c.id === id);
          if (row) prevPages.push([key, row]);
        }
      }

      // Strip lock key + generated column from the optimistic patch so we
      // don't show stale updated_at or clobber server-computed total_cost.
      const {
        updated_at: _lockKey,
        total_cost: _generated,
        ...safePatch
      } = updates as Record<string, unknown>;

      queryClient.setQueriesData<Car[]>({ queryKey: flatKey }, (old) => {
        if (!Array.isArray(old)) return old;
        return old.map((c) => (c.id === id ? ({ ...c, ...safePatch } as Car) : c));
      });

      queryClient.setQueriesData<InfiniteData<PageShape>>({ queryKey: paginatedKey }, (old) => {
        if (!isInfinitePages(old)) return old;
        return {
          ...old,
          pages: old.pages.map((page) => ({
            ...page,
            rows: page.rows.map((c) => (c.id === id ? ({ ...c, ...safePatch } as Car) : c)),
          })),
        };
      });

      return { prevRows, prevPages };
    },
    onSuccess: async (result) => {
      if (!result?.car) {
        queryClient.invalidateQueries({ queryKey: queryKeys.cars });
        return;
      }
      const { car, prevStatus } = result;

      // Write-through both cache shapes with the server-confirmed row so
      // open list views update instantly (no refetch flicker). `isInfinitePages`
      // guard prevents accidentally clobbering the paginated shape.
      queryClient.setQueriesData<Car[]>({ queryKey: [...queryKeys.cars, dealershipId] }, (old) => {
        if (!Array.isArray(old)) return old;
        return old.map((c) => (c.id === car.id ? ({ ...c, ...(car as Car) } as Car) : c));
      });
      queryClient.setQueriesData<InfiniteData<PageShape>>(
        { queryKey: [...queryKeys.cars, 'paginated', dealershipId] },
        (old) => {
          if (!isInfinitePages(old)) return old;
          return {
            ...old,
            pages: old.pages.map((page) => ({
              ...page,
              rows: page.rows.map((c) =>
                c.id === car.id ? ({ ...c, ...(car as Car) } as Car) : c
              ),
            })),
          };
        }
      );

      // CARS-MQ1: narrow invalidate after the optimistic write-through above.
      // Search/by-id are the only car caches not already patched.
      queryClient.invalidateQueries({ queryKey: [...queryKeys.cars, 'search'] });
      queryClient.invalidateQueries({ queryKey: ['car'] });
      // Cross-entity caches may show derived data about this car (e.g., the
      // status on a pipeline card). Invalidate those broadly since we have
      // no optimistic patch for them.
      queryClient.invalidateQueries({ queryKey: queryKeys.pipeline });
      queryClient.invalidateQueries({ queryKey: queryKeys.contracts });
      queryClient.invalidateQueries({ queryKey: queryKeys.carReservations });
      queryClient.invalidateQueries({ queryKey: queryKeys.calendarEvents });

      if (!profile) return;
      const customerId = car.sold_to || result.prevSoldTo;

      // Log status changes (including reservations). Three branches:
      //   1. Status changed to 'reserved' → log reservation with customer name
      //   2. Status changed from 'reserved' → 'available' → log cancellation
      //   3. Any other status change → log generic status change
      //   4. No status change → log generic update
      if (prevStatus && car.status !== prevStatus) {
        if (car.status === 'reserved') {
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
            description: `Mașină actualizată: ${CAR_STATUS_LABELS[car.status] || car.status}`,
            metadata: { old_status: prevStatus, new_status: car.status },
          });
          if (customerId) {
            queryClient.invalidateQueries({ queryKey: queryKeys.customerActivityLog(customerId) });
          }
        }
      } else {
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
      queryClient.invalidateQueries({ queryKey: queryKeys.carActivityLog(car.id) });
    },
    onError: (error, _vars, context) => {
      const ctx = context as MutationContext | undefined;
      if (ctx?.prevRows) {
        for (const [key, prevRow] of ctx.prevRows) {
          queryClient.setQueryData<Car[]>(key, (old) => {
            if (!Array.isArray(old)) return old;
            return old.map((c) => (c.id === prevRow.id ? prevRow : c));
          });
        }
      }
      if (ctx?.prevPages) {
        for (const [key, prevRow] of ctx.prevPages) {
          queryClient.setQueryData<InfiniteData<PageShape>>(key, (old) => {
            if (!isInfinitePages(old)) return old;
            return {
              ...old,
              pages: old.pages.map((page) => ({
                ...page,
                rows: page.rows.map((c) => (c.id === prevRow.id ? prevRow : c)),
              })),
            };
          });
        }
      }
      toast.error(error.message || 'Eroare la operația pe mașină.');
    },
  });

  const deleteCarMutation = useMutation({
    mutationFn: async (carId: string) => {
      if (!dealershipId) throw new Error('Dealership invalid');

      // Storage cleanup MUST happen client-side via the Storage API: Supabase
      // ships a `protect_objects_delete` BEFORE DELETE trigger on storage.objects
      // that rejects any SQL-side delete with 42501. So we list + remove the
      // car's files here, then call the RPC for the DB cascade.
      //
      // Both buckets use flat layouts (no subdirectories) under a per-car prefix:
      //   car_images:     ${dealershipId}/${carId}/<uuid>.<ext>
      //   customer-files: ${dealershipId}/cars/${carId}/<uuid>.<ext>
      // A single .list() returns all files; we tolerate empty/missing folders
      // and surface only fatal errors to the user (toast). If storage cleanup
      // fails before the DB delete, we abort so we don't leave orphan rows
      // pointing at files the user still owns.
      const imagePrefix = `${dealershipId}/${carId}`;
      const docPrefix = `${dealershipId}/cars/${carId}`;

      const { data: imageFiles, error: imageListError } = await supabase.storage
        .from('car_images')
        .list(imagePrefix, { limit: 1000 });
      if (imageListError) throw imageListError;
      if (imageFiles && imageFiles.length > 0) {
        const paths = imageFiles.map((f) => `${imagePrefix}/${f.name}`);
        const { error: imageRemoveError } = await supabase.storage.from('car_images').remove(paths);
        if (imageRemoveError) throw imageRemoveError;
      }

      const { data: docFiles, error: docListError } = await supabase.storage
        .from('customer-files')
        .list(docPrefix, { limit: 1000 });
      if (docListError) throw docListError;
      if (docFiles && docFiles.length > 0) {
        const paths = docFiles.map((f) => `${docPrefix}/${f.name}`);
        const { error: docRemoveError } = await supabase.storage
          .from('customer-files')
          .remove(paths);
        if (docRemoveError) throw docRemoveError;
      }

      // Hard-delete via SECURITY DEFINER RPC. The RPC tenant-gates (INV-54),
      // RESTRICT-blocks if active sales or service orders exist (matching
      // the FK constraint), cascades dependent rows, and writes the final
      // activity_log breadcrumb. Returns a JSONB payload with cascade row
      // counts — useful for the success toast.
      const { data, error } = await supabase.rpc('delete_car_cascade', {
        p_car_id: carId,
      });
      if (error) throw error;
      return {
        carId,
        counts: data as Record<string, number>,
        storageDeleted: {
          images: imageFiles?.length ?? 0,
          docs: docFiles?.length ?? 0,
        },
      };
    },
    onMutate: async (carId): Promise<MutationContext> => {
      if (!dealershipId) {
        return { prevRows: [], prevPages: [] };
      }
      const flatKey = [...queryKeys.cars, dealershipId];
      const paginatedKey = [...queryKeys.cars, 'paginated', dealershipId];
      await queryClient.cancelQueries({ queryKey: flatKey });
      await queryClient.cancelQueries({ queryKey: paginatedKey });

      const prevRows: FlatSnapshot = [];
      const prevPages: PageSnapshot = [];

      // Snapshot the row from every cache that holds it, then drop it
      // optimistically so list views update instantly. On error, rollback
      // restores the row to the same caches (position approximate — a
      // refetch will re-sort anyway).
      for (const [key, value] of queryClient.getQueriesData<Car[]>({ queryKey: flatKey })) {
        if (!Array.isArray(value)) continue;
        const row = value.find((c) => c.id === carId);
        if (row) prevRows.push([key, row]);
      }
      for (const [key, value] of queryClient.getQueriesData({ queryKey: paginatedKey })) {
        if (!isInfinitePages(value)) continue;
        for (const page of value.pages) {
          const row = page.rows.find((c) => c.id === carId);
          if (row) prevPages.push([key, row]);
        }
      }

      queryClient.setQueriesData<Car[]>({ queryKey: flatKey }, (old) => {
        if (!Array.isArray(old)) return old;
        return old.filter((c) => c.id !== carId);
      });

      queryClient.setQueriesData<InfiniteData<PageShape>>({ queryKey: paginatedKey }, (old) => {
        if (!isInfinitePages(old)) return old;
        return {
          ...old,
          pages: old.pages.map((page) => ({
            ...page,
            rows: page.rows.filter((c) => c.id !== carId),
            totalCount:
              typeof page.totalCount === 'number'
                ? Math.max(0, page.totalCount - 1)
                : page.totalCount,
          })),
        };
      });

      return { prevRows, prevPages };
    },
    onSuccess: ({ carId }) => {
      // Drop the deleted row from both cache shapes so list views update
      // instantly. The optimistic patch in onMutate already did this; this
      // is a defensive no-op + serves the rare case where onMutate didn't
      // run (e.g. dealershipId was missing). Invalidation follows to
      // refresh related views.
      queryClient.setQueriesData<Car[]>({ queryKey: [...queryKeys.cars, dealershipId] }, (old) => {
        if (!Array.isArray(old)) return old;
        return old.filter((c) => c.id !== carId);
      });
      queryClient.setQueriesData<InfiniteData<PageShape>>(
        { queryKey: [...queryKeys.cars, 'paginated', dealershipId] },
        (old) => {
          if (!isInfinitePages(old)) return old;
          return {
            ...old,
            pages: old.pages.map((page) => ({
              ...page,
              rows: page.rows.filter((c) => c.id !== carId),
              totalCount:
                typeof page.totalCount === 'number'
                  ? Math.max(0, page.totalCount - 1)
                  : page.totalCount,
            })),
          };
        }
      );
      queryClient.invalidateQueries({ queryKey: queryKeys.cars });
      queryClient.invalidateQueries({ queryKey: ['car'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.pipeline });
      queryClient.invalidateQueries({ queryKey: queryKeys.contracts });
      queryClient.invalidateQueries({ queryKey: queryKeys.calendarEvents });
      queryClient.invalidateQueries({ queryKey: queryKeys.carReservations });
    },
    onError: (error, _vars, context) => {
      const ctx = context as MutationContext | undefined;
      if (ctx?.prevRows) {
        for (const [key, prevRow] of ctx.prevRows) {
          queryClient.setQueryData<Car[]>(key, (old) => {
            if (!Array.isArray(old)) return old;
            // Re-insert the row if it was filtered out; otherwise leave it.
            return old.some((c) => c.id === prevRow.id) ? old : [prevRow, ...old];
          });
        }
      }
      if (ctx?.prevPages) {
        const restored = new Set<string>();
        for (const [key, prevRow] of ctx.prevPages) {
          const slot = `${JSON.stringify(key)}::${prevRow.id}`;
          if (restored.has(slot)) continue;
          restored.add(slot);
          queryClient.setQueryData<InfiniteData<PageShape>>(key, (old) => {
            if (!isInfinitePages(old) || old.pages.length === 0) return old;
            if (old.pages.some((p) => p.rows.some((c) => c.id === prevRow.id))) return old;
            const [firstPage, ...rest] = old.pages;
            return {
              ...old,
              pages: [
                {
                  ...firstPage,
                  rows: [prevRow, ...firstPage.rows],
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
      }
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
