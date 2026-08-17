import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { JSONContent } from '@tiptap/core';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';
import { aratEroarea } from '@/lib/aratEroarea';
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
 * `body_html` is not updated server-side (PLpgSQL cannot serialize a Tiptap
 * tree), so this hook re-derives it client-side right after the RPC — see
 * `refreshPrintableForm`. The original plan („the editor re-derives it on next
 * open; Slice 9 reads body_json directly") never held: Slice 9 didn't happen,
 * the PDF still renders exclusively from `body_html`, and the sync only touches
 * generated/trimis/signed — statuses for which the editor is READ-ONLY and
 * never writes body_html at all.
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
  /**
   * Noul preț ca NUMĂR, nu ca text formatat. Trimis separat fiindcă serverul
   * trebuie să scrie și coloana `contracts.sale_price` — până pe 2026-07-27
   * sincroniza doar textul înghețat al chip-urilor, iar rapoartele financiare,
   * care citesc coloana, rămâneau pe cifra veche pentru totdeauna (măsurat: o
   * vânzare de 18.500 cu contractul ei generat pe 16.900).
   *
   * Nu se parsează din `fieldChanges`: „21.600 euro" are separator de mii „.",
   * spațiu insecabil și cuvânt de monedă, deci un parser în SQL ar fi un al
   * doilea formatter, liber să difere de cel din TypeScript.
   */
  salePrice?: number;
}

/** Document refuzat la sincronizarea de preț, cu motivul. */
export interface ContractSyncBlocked {
  contract_id: string;
  contract_number: string;
  document_type: string;
  reason: string;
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

/**
 * Second half of the sync: bring each updated contract's PRINTABLE form back in
 * line with its content (2026-07-25).
 *
 * `apply_contract_sync` updates `body_json` only. The PDF renders from
 * `body_html`, and the download hook serves the cached `pdf_url` verbatim when
 * it exists — so without this pass the agent syncs a price, sees the new value
 * in the app, and still hands the client a PDF showing the old one.
 *
 * Runs per contract because each needs its own serialized HTML. Clearing
 * `pdf_url` forces a re-render on the next download (the API re-caches it for
 * generated; trimis/signed re-render every time by design). The superseded
 * storage object is left to the existing cleanup sweep — an orphan file is
 * cheaper than a wrong document.
 *
 * Returns the contract numbers it could NOT refresh, so the caller can say so
 * out loud instead of leaving a silent mismatch.
 *
 * Takes the serializer as an argument instead of importing it here: the module
 * is loaded BEFORE the content write (see `mutationFn`), so a module that fails
 * to load aborts the sync entirely rather than committing `body_json` and then
 * discovering it cannot produce the matching `body_html` — which is the exact
 * split-brain this function exists to prevent.
 */
async function refreshPrintableForm(
  contractIds: string[],
  deriveBodyHtml: (bodyJson: JSONContent) => string
): Promise<string[]> {
  if (contractIds.length === 0) return [];

  const { data: rows, error } = await supabase
    .from('contracts')
    .select('id, contract_number, body_json')
    .in('id', contractIds);
  if (error) throw error;

  const failed: string[] = [];
  for (const row of rows ?? []) {
    // A contract with no body cannot have a printable form to fix.
    if (!row.body_json) continue;
    try {
      const bodyHtml = deriveBodyHtml(row.body_json as unknown as JSONContent);
      const { error: writeError } = await supabase
        .from('contracts')
        .update({ body_html: bodyHtml, pdf_url: null })
        .eq('id', row.id);
      if (writeError) throw writeError;
    } catch {
      failed.push(row.contract_number);
    }
  }
  return failed;
}

export const useApplyContractSync = () => {
  const queryClient = useQueryClient();
  const { profile } = useAuth();

  return useMutation({
    mutationFn: async (input: ApplyContractSyncInput) => {
      if (!profile?.dealership_id) throw new Error('Nu ești autentificat');

      // BEFORE the write, deliberately. Loaded on demand (it pulls in the whole
      // Tiptap extension set, and the sale form has no other use for the
      // document editor's bundle) — but if that load fails, we must not have
      // already rewritten body_json, or the document would be left with a
      // printable form that no longer matches its content.
      const { deriveBodyHtml } = await import(
        '@/components/contracts/document-editor/deriveBodyHtml'
      );

      const { data, error } = await supabase.rpc('apply_contract_sync', {
        p_sale_id: input.saleId,
        p_field_changes: input.fieldChanges as unknown as Json,
        p_contract_ids: input.contractIds,
        p_sale_price: input.salePrice ?? undefined,
      });
      if (error) throw error;
      const result = data as unknown as {
        updated: string[];
        skipped: string[];
        blocked?: ContractSyncBlocked[];
      };

      // Refuzate, nu eșuate: oferta și Anexa 1 tipăresc TREI cifre (preț de
      // listă, reducere, valoare de plată), iar prețul de listă e înghețat pe un
      // document generat. Rescriind doar valoarea de plată, hârtia primită de
      // client ar rămâne cu 21.500 − 300 = 20.000. Tăcerea aici ar fi mai rea
      // decât refuzul.
      const blocked = result.blocked ?? [];
      if (blocked.length > 0) {
        toast.warning(
          `Prețul nu s-a schimbat pe ${blocked.map((b) => b.contract_number).join(', ')}: ${blocked[0].reason}`,
          { duration: 12_000 }
        );
      }

      // The content write already committed, so a failure here must NOT roll the
      // sync back — it has to be reported. Left unrefreshed, the document keeps
      // serving a PDF built from the pre-sync values.
      const staleAfterSync = await refreshPrintableForm(result.updated, deriveBodyHtml);
      if (staleAfterSync.length > 0) {
        toast.warning(
          `Datele s-au sincronizat, dar PDF-ul nu a putut fi actualizat pentru ${staleAfterSync.join(', ')}. Deschide documentul și regenerează PDF-ul înainte de a-l trimite.`
        );
      }
      return result;
    },
    onSuccess: (data, variables) => {
      // Touch every affected contract's cache + the contracts list so the
      // next time the agent opens the document, body_json + body_html are fresh.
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
      aratEroarea(error, 'Eroare la sincronizarea contractelor');
    },
  });
};
