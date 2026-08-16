import { useState } from 'react';
import { toast } from 'sonner';
import { useCarMutations } from '@/hooks/useCarMutations';
import { useCarReservationMutations } from '@/hooks/useCarReservations';
import type { Car } from '@/hooks/useCars';

const CAR_STATUS_LABELS: Record<string, string> = {
  available: 'Disponibil',
  reserved: 'Rezervat',
  sold: 'Vândut',
  sold_pending: 'Vânzare în curs',
  in_transit: 'Pe drum',
  in_compliance: 'Conformizare',
};

export interface UseCarBatchOpsResult {
  /** Soft-delete a set of cars. Errors on individual rows are swallowed so
   *  one failed row doesn't abort the whole batch. Returns the success count. */
  batchDelete: (ids: Iterable<string>) => Promise<number>;
  /** Change status for a set of cars. If a car is currently `reserved` and the
   *  target is not `reserved`, uses the `unreserve_car` RPC to release the
   *  reservation atomically with the status change. Blocks `reserved` target
   *  (reservations must be per-row to collect deposit/expiry details). */
  batchStatusChange: (ids: Iterable<string>, status: string) => Promise<number>;
  isBatchDeleting: boolean;
}

/**
 * Batch operations for the cars list page. Extract from CarsIndex to keep
 * the page component focused on rendering + selection state, and to make
 * the batch logic testable in isolation.
 *
 * The caller still owns the selection state (`selectedCarIds`) and any UI
 * confirmations — this hook just exposes the concrete mutation runners.
 */
export function useCarBatchOps(cars: Car[]): UseCarBatchOpsResult {
  const { updateCar, deleteCar } = useCarMutations();
  const { unreserveCarRpc } = useCarReservationMutations();
  const [isBatchDeleting, setIsBatchDeleting] = useState(false);

  const batchDelete = async (ids: Iterable<string>): Promise<number> => {
    const idList = Array.from(ids);
    setIsBatchDeleting(true);
    let deleted = 0;
    for (const id of idList) {
      try {
        await deleteCar(id);
        deleted++;
      } catch {
        // Continue the batch on a single failure. Failures surface via the
        // deleteCar toast from useCarMutations; aggregate success count is
        // surfaced by the caller.
      }
    }
    setIsBatchDeleting(false);
    toast.success(`${deleted} mașini șterse`);
    return deleted;
  };

  const batchStatusChange = async (ids: Iterable<string>, status: string): Promise<number> => {
    if (status === 'reserved') {
      toast.error('Rezervarea se face individual, nu în masă');
      return 0;
    }
    // Fiecare vânzare are cumpărătorul ei, iar cumpărătorul se alege pe o
    // singură mașină. Fără poarta asta, „Vândut" pe 20 de mașini deodată le
    // marca vândute nimănui — exact așa au apărut 22 de mașini fără cumpărător.
    if (status === 'sold') {
      toast.error('Vânzarea se marchează individual — fiecare mașină are cumpărătorul ei');
      return 0;
    }
    const idList = Array.from(ids);
    let updated = 0;
    for (const id of idList) {
      try {
        const car = cars.find((c) => c.id === id);
        // If un-reserving, use RPC to release reservations + update car in
        // one atomic call. Otherwise plain update.
        if (car?.status === 'reserved' && status !== 'reserved') {
          await unreserveCarRpc.mutateAsync({
            p_car_id: id,
            p_new_status: status,
          });
        } else {
          await updateCar({ id, status });
        }
        updated++;
      } catch {
        // Continue the batch; individual errors surface via per-mutation
        // toast in useCarMutations.
      }
    }
    toast.success(`${updated} mașini actualizate la „${CAR_STATUS_LABELS[status] || status}"`);
    return updated;
  };

  return { batchDelete, batchStatusChange, isBatchDeleting };
}
