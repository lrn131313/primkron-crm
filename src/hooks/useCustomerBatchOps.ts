import { useState } from 'react';
import { toast } from 'sonner';
import { CUSTOMER_STATUSES } from '@/hooks/useCustomers';

interface UseCustomerBatchOpsParams {
  selectedIds: Set<string>;
  setSelectedIds: (next: Set<string>) => void;
  deleteCustomer: (id: string) => Promise<unknown>;
  updateCustomer: (input: { id: string; lead_status: string }) => Promise<unknown>;
}

/**
 * Batch operations for the customers list page: serial delete + status change
 * with per-row failure accounting (failed IDs stay selected so the user can
 * retry). Extracted from the CustomersIndex god component so it can be reused
 * by the pipeline-board bulk actions and unit-tested in isolation.
 */
export function useCustomerBatchOps({
  selectedIds,
  setSelectedIds,
  deleteCustomer,
  updateCustomer,
}: UseCustomerBatchOpsParams) {
  const [isBatchDeleting, setIsBatchDeleting] = useState(false);

  const batchDelete = async () => {
    const ids = Array.from(selectedIds);
    setIsBatchDeleting(true);
    let deleted = 0;
    const failedIds: string[] = [];
    for (const id of ids) {
      try {
        await deleteCustomer(id);
        deleted++;
      } catch {
        failedIds.push(id);
      }
    }
    setIsBatchDeleting(false);
    setSelectedIds(new Set(failedIds));
    if (deleted > 0) {
      toast.success(`${deleted} clienți șterși`);
    }
    if (failedIds.length > 0) {
      toast.error(`${failedIds.length} clienți nu au putut fi șterși`);
    }
  };

  const batchStatusChange = async (status: string) => {
    const ids = Array.from(selectedIds);
    let updated = 0;
    const failedIds: string[] = [];
    for (const id of ids) {
      try {
        await updateCustomer({ id, lead_status: status });
        updated++;
      } catch {
        failedIds.push(id);
      }
    }
    setSelectedIds(new Set(failedIds));
    if (updated > 0) {
      const label = CUSTOMER_STATUSES.find((s) => s.value === status)?.label || status;
      toast.success(`${updated} clienți actualizați la „${label}"`);
    }
    if (failedIds.length > 0) {
      toast.error(`${failedIds.length} clienți nu au putut fi actualizați`);
    }
  };

  return { batchDelete, batchStatusChange, isBatchDeleting };
}
