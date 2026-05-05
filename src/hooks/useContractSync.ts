import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';
import { queryKeys } from '@/lib/queryKeys';

/**
 * D-U6 Slice 5 — Sale → Contract sync hooks.
 *
 * Two RPCs back this:
 *   - `get_contract_sync_impact(saleId, fieldChanges)` — preview, returns
 *     contracts that have at least one frozen chip whose binding matches
 *     a changed field, with chip-level diffs (`old_text` → `new_text`).
 *   - `apply_contract_sync(saleId, fieldChanges, contractIds)` — atomic
 *     write per contract; updates only the matching chips' `frozenText`,
 *     bumps version (optimistic lock), writes activity_log.
 *
 * `body_html` is intentionally NOT updated server-side. It re-derives
 * from `body_json` on the next editor mount; PDF rendering (Slice 9)
 * will read body_json directly and produce HTML server-side.
 */

export interface ContractSyncChipDiff {
  source_table: string;
  source_field: string;
  label: string;
  old_text: string | null;
  new_text: string | null;
}

export interface ContractSyncImpactRow {
  contract_id: string;
  contract_number: string;
  status: string;
  document_type: string;
  chips: ContractSyncChipDiff[];
}

export interface ContractSyncImpact {
  sale_id: string;
  contracts: ContractSyncImpactRow[];
}

export interface ApplyContractSyncInput {
  saleId: string;
  fieldChanges: Record<string, string>;
  contractIds: string[];
}

/**
 * Preview hook — fetches the impact lazily. Pass `enabled=false` until
 * the agent triggers a save with non-empty fieldChanges.
 */
export const useContractSyncImpact = (
  saleId: string | null,
  fieldChanges: Record<string, string> | null,
  enabled: boolean
) => {
  const { profile } = useAuth();

  const fingerprint = fieldChanges
    ? Object.entries(fieldChanges)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => `${k}=${v}`)
        .join('|')
    : '';

  return useQuery({
    queryKey: ['contract-sync-impact', saleId, fingerprint, profile?.dealership_id],
    enabled: enabled && !!saleId && !!fieldChanges && Object.keys(fieldChanges).length > 0,
    staleTime: 0,
    gcTime: 0,
    queryFn: async (): Promise<ContractSyncImpact> => {
      if (!saleId || !fieldChanges) throw new Error('saleId + fieldChanges required');
      const { data, error } = await supabase.rpc('get_contract_sync_impact', {
        p_sale_id: saleId,
        p_field_changes: fieldChanges as unknown as Json,
      });
      if (error) throw error;
      return data as unknown as ContractSyncImpact;
    },
  });
};

export const useApplyContractSync = () => {
  const queryClient = useQueryClient();
  const { profile } = useAuth();

  return useMutation({
    mutationFn: async (input: ApplyContractSyncInput) => {
      if (!profile?.dealership_id) throw new Error('Nu ești autentificat');
      const { data, error } = await supabase.rpc('apply_contract_sync', {
        p_sale_id: input.saleId,
        p_field_changes: input.fieldChanges as unknown as Json,
        p_contract_ids: input.contractIds,
      });
      if (error) throw error;
      return data as unknown as { updated: string[]; skipped: string[] };
    },
    onSuccess: (data, variables) => {
      // Touch every affected contract's cache + the contracts list so the
      // next time the agent opens the document, body_json is fresh.
      data.updated.forEach((id) => {
        queryClient.invalidateQueries({ queryKey: queryKeys.contract(id) });
        queryClient.invalidateQueries({ queryKey: queryKeys.documentActivityLog(id) });
      });
      queryClient.invalidateQueries({ queryKey: queryKeys.contracts });
      // Optional: surface a "updated N contracts" toast (the dialog calls
      // toast.success itself with a more specific message — we don't
      // double-toast here).
      void variables;
    },
    onError: (error: Error) => {
      toast.error(error.message || 'Eroare la sincronizarea contractelor');
    },
  });
};
