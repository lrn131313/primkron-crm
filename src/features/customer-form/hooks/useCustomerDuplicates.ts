import { useCallback, useEffect, useRef, useState } from 'react';

import { toast } from 'sonner';

import type { CustomerFormData } from '@/hooks/useCustomerForm';
import type { DuplicateMatch } from '@/hooks/useCustomerForm';
import { supabase } from '@/integrations/supabase/client';

type DuplicateResolution = 'continue' | 'cancel' | string;

interface UseCustomerDuplicatesParams {
  dealershipId: string | undefined;
  excludeCustomerId: string | null;
}

/**
 * Owns the duplicate-detection gate: calls the find_duplicate_customers
 * RPC, stages any matches, and exposes a promise-returning `checkDuplicates`
 * the submit flow awaits. Resolution from the dialog flows back through a
 * ref so the submit pipeline can choose continue / cancel / navigate.
 */
export function useCustomerDuplicates({
  dealershipId,
  excludeCustomerId,
}: UseCustomerDuplicatesParams) {
  const [showDuplicateConfirm, setShowDuplicateConfirm] = useState(false);
  const [duplicateMatches, setDuplicateMatches] = useState<DuplicateMatch[]>([]);
  const duplicateResolveRef = useRef<((result: DuplicateResolution) => void) | null>(null);

  // Cleanup: if the component unmounts while a dialog is open, resolve
  // the pending promise as 'cancel' so the submit flow doesn't leak.
  useEffect(() => {
    return () => {
      if (duplicateResolveRef.current) {
        duplicateResolveRef.current('cancel');
        duplicateResolveRef.current = null;
      }
    };
  }, []);

  const checkDuplicates = useCallback(
    async (data: CustomerFormData): Promise<DuplicateResolution> => {
      if (!dealershipId) return 'continue';

      const { data: duplicates, error: dupError } = await supabase.rpc(
        'find_duplicate_customers' as string,
        {
          p_dealership_id: dealershipId,
          p_customer_type: data.customer_type,
          p_first_name: data.first_name || null,
          p_last_name: data.last_name || null,
          p_company_name: data.company_name || null,
          p_email: data.email || null,
          p_phone: data.phone || null,
          p_cnp: data.cnp || null,
          p_cui: data.cui || null,
          p_representative_cnp: data.representative_cnp || null,
          p_exclude_id: excludeCustomerId,
        }
      );

      if (dupError) {
        console.error('Duplicate check failed:', dupError);
        toast.error('Verificarea duplicatelor a eșuat. Continuăm cu salvarea.');
        return 'continue';
      }

      const matches = (duplicates ?? []) as DuplicateMatch[];
      if (matches.length === 0) return 'continue';

      setDuplicateMatches(matches);
      setShowDuplicateConfirm(true);
      const userChoice = await new Promise<DuplicateResolution>((resolve) => {
        duplicateResolveRef.current = resolve;
      });
      setShowDuplicateConfirm(false);
      setDuplicateMatches([]);
      return userChoice;
    },
    [dealershipId, excludeCustomerId]
  );

  return {
    showDuplicateConfirm,
    setShowDuplicateConfirm,
    duplicateMatches,
    duplicateResolveRef,
    checkDuplicates,
  };
}
