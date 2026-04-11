import { useCallback } from 'react';

import { formValuesToInsert } from '@/features/customer-form/mappers';
import type { CustomerFormData } from '@/features/customer-form/schema';
import type { Customer, CustomerInsert } from '@/hooks/useCustomers';

type CustomerInsertPayload = Omit<CustomerInsert, 'dealership_id' | 'added_by'>;
type DuplicateResolution = 'continue' | 'cancel' | string;

interface UseCustomerFormSubmitParams {
  customer: Customer | null;
  onSubmit: (data: CustomerInsertPayload) => Promise<void>;
  checkDuplicates: (data: CustomerFormData) => Promise<DuplicateResolution>;
  onNavigateToDuplicate?: (customerId: string) => void;
}

/**
 * Submit pipeline: shape → duplicate gate → onSubmit. Translates the
 * duplicate-gate resolution into one of three branches: (a) cancel —
 * abort, (b) continue — forward to onSubmit, (c) navigate — delegate
 * to the parent-supplied handler with the selected customer id.
 */
export function useCustomerFormSubmit({
  customer,
  onSubmit,
  checkDuplicates,
  onNavigateToDuplicate,
}: UseCustomerFormSubmitParams) {
  return useCallback(
    async (data: CustomerFormData) => {
      const submitData = formValuesToInsert(data, customer);

      const resolution = await checkDuplicates(data);
      if (resolution === 'cancel') return;
      if (resolution !== 'continue') {
        // resolution is a customer ID — delegate navigation to parent context
        onNavigateToDuplicate?.(resolution);
        return;
      }

      await onSubmit(submitData);
    },
    [customer, onSubmit, checkDuplicates, onNavigateToDuplicate]
  );
}
