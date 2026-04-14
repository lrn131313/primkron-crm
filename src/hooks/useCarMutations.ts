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

const CAR_STATUS_LABELS: Record<string, string> = {
  available: 'Disponibil',
  reserved: 'Rezervat',
  sold: 'Vândut',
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
      // Broaden invalidation to the full cars prefix so search
      // (`['cars', 'search', ...]`) and by-id caches are refreshed too.
      queryClient.invalidateQueries({ queryKey: queryKeys.cars });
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

      // Fetch previous status for reservation change detection + updated_at for optimistic locking
      const { data: prevCar } = await supabase
        .from('cars')
        .select('status, make, model, sold_to, updated_at')
        .eq('id', id)
        .single();

      // Strip total_cost (GENERATED column) and updated_at (used for locking,
      // not for update payload)
      const {
        total_cost: _tc,
        updated_at: passedUpdatedAt,
        ...safeUpdates
      } = updates as Record<string, unknown>;

      // Use caller-provided updated_at (from when data was loaded) or fall
      // back to freshly fetched value. Warning: falling back to fresh value
      // weakens optimistic locking (conflict never detected).
      if (!passedUpdatedAt) {
        console.warn('updateCar called without updated_at — optimistic locking weakened');
      }
      const lockUpdatedAt = (passedUpdatedAt as string | null) || prevCar?.updated_at;

      let query = supabase
        .from('cars')
        .update(safeUpdates)
        .eq('id', id)
        .eq('dealership_id', dealershipId);

      // Optimistic locking: only update if row hasn't changed since loaded.
      // NOTE: We do NOT apply onMutate optimistic UI patches because they
      // would flicker when this lock rejects concurrent edits.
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

      queryClient.invalidateQueries({ queryKey: queryKeys.cars });
      queryClient.invalidateQueries({ queryKey: ['car'] });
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
            description: `Status: ${CAR_STATUS_LABELS[prevStatus] || prevStatus} → ${CAR_STATUS_LABELS[car.status] || car.status}`,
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
      return carId;
    },
    onSuccess: (carId) => {
      // Drop the soft-deleted row from both cache shapes so list views
      // update instantly. Invalidation follows to refresh filtered views.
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
