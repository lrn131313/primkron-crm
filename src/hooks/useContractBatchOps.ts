import { useState } from 'react';
import { toast } from 'sonner';
import { CONTRACT_STATUSES } from '@/hooks/useContracts';

interface UseContractBatchOpsParams {
  selectedIds: Set<string>;
  setSelectedIds: (next: Set<string>) => void;
  deleteContract: (id: string) => Promise<unknown>;
  updateContract: (input: { id: string; status: string }) => Promise<unknown>;
}

/**
 * Serial batch ops on the documents list: delete + status change.
 * Failed IDs stay selected so the user can retry. Mirrors useCustomerBatchOps.
 */
export function useContractBatchOps({
  selectedIds,
  setSelectedIds,
  deleteContract,
  updateContract,
}: UseContractBatchOpsParams) {
  const [isBatchDeleting, setIsBatchDeleting] = useState(false);

  const batchDelete = async () => {
    const ids = Array.from(selectedIds);
    setIsBatchDeleting(true);
    let deleted = 0;
    const failedIds: string[] = [];
    for (const id of ids) {
      try {
        await deleteContract(id);
        deleted++;
      } catch {
        failedIds.push(id);
      }
    }
    setIsBatchDeleting(false);
    setSelectedIds(new Set(failedIds));
    if (deleted > 0) {
      toast.success(`${deleted} documente șterse`);
    }
    if (failedIds.length > 0) {
      toast.error(`${failedIds.length} documente nu au putut fi șterse`);
    }
  };

  const batchStatusChange = async (status: string) => {
    const ids = Array.from(selectedIds);
    let updated = 0;
    const failedIds: string[] = [];
    for (const id of ids) {
      try {
        await updateContract({ id, status });
        updated++;
      } catch {
        failedIds.push(id);
      }
    }
    setSelectedIds(new Set(failedIds));
    if (updated > 0) {
      const label = CONTRACT_STATUSES.find((s) => s.value === status)?.label || status;
      toast.success(`${updated} documente actualizate la „${label}"`);
    }
    if (failedIds.length > 0) {
      toast.error(`${failedIds.length} documente nu au putut fi actualizate`);
    }
  };

  return { batchDelete, batchStatusChange, isBatchDeleting };
}
