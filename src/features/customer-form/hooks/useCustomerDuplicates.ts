import { useCallback, useEffect, useRef, useState } from 'react';

import { toast } from 'sonner';

import type { CustomerFormData, DuplicateMatch } from '@/features/customer-form/schema';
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

      const { data: duplicates, error: dupError } = await supabase.rpc('find_duplicate_customers', {
        p_dealership_id: dealershipId,
        p_customer_type: data.customer_type,
        p_first_name: data.first_name || undefined,
        p_last_name: data.last_name || undefined,
        p_company_name: data.company_name || undefined,
        p_email: data.email || undefined,
        p_phone: data.phone || undefined,
        p_cnp: data.cnp || undefined,
        p_cui: data.cui || undefined,
        p_representative_cnp: data.representative_cnp || undefined,
        p_exclude_id: excludeCustomerId ?? undefined,
      });

      if (dupError) {
        console.error('Duplicate check failed:', dupError);
        toast.error('Verificarea duplicatelor a eșuat. Continuăm cu salvarea.');
        return 'continue';
      }

      const matches: DuplicateMatch[] = (duplicates ?? []).map((row) => ({
        id: row.id,
        customer_type: row.customer_type,
        first_name: row.first_name ?? null,
        last_name: row.last_name ?? null,
        company_name: row.company_name ?? null,
        email: row.email ?? null,
        phone: row.phone ?? null,
        cnp: row.cnp ?? null,
        cui: row.cui ?? null,
        match_reasons: row.match_reasons,
        match_score: row.match_score,
      }));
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
