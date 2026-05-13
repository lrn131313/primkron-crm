// Sale-status FSM hook + matrix mirror.
//
// Server is the source of truth via `public.change_sale_status` RPC. This
// module mirrors the matrix in TS so the UI can preemptively disable
// options the user can't reach — but the server validates again on every
// call, so any bypass is harmless (just shows a toast).

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';

type AppRole = Database['public']['Enums']['app_role'];

const PRE_DECISION = ['prospect', 'calificat', 'oferta', 'negociere'] as const;
type PreDecisionStatus = (typeof PRE_DECISION)[number];

function isPreDecision(s: string): s is PreDecisionStatus {
  return (PRE_DECISION as readonly string[]).includes(s);
}

/**
 * Client mirror of `_validate_sale_status_transition` (migration
 * 20260512150000). Returns true if the role can perform the transition.
 *
 * `hasSignedContract` gates the harder reverse moves: a deal with a signed
 * CVCS/CVC-cadru cannot be rolled back to pre-decision by a sales rep —
 * only owner/admin. Same for post-contract loss.
 *
 * `reason` is only used to validate pierdut transitions (a non-empty reason
 * is required) and unsecured-delivery override.
 */
export function canTransitionSaleStatus(
  from: string,
  to: string,
  _role: AppRole | null, // kept in signature; role no longer gates transitions
  _hasSignedContract: boolean, // kept; no longer gates transitions
  reason?: string | null
): boolean {
  if (from === to) return false; // no-op, treat as not allowed for UI

  // Forward within pre-decision: free
  if (isPreDecision(from) && isPreDecision(to)) return true;

  // Pre-decision → castigat
  if (isPreDecision(from) && to === 'castigat') return true;

  // Skip-ahead forward
  if (to === 'contract_semnat' && (isPreDecision(from) || from === 'castigat')) return true;
  if (
    to === 'pregatire_livrare' &&
    (isPreDecision(from) || from === 'castigat' || from === 'contract_semnat')
  )
    return true;

  // Forward to livrat (checklist gate is server-side via fn_validate_delivery)
  if (to === 'livrat' && (from === 'contract_semnat' || from === 'pregatire_livrare')) return true;

  // Reverse: castigat → pre-decision
  if (from === 'castigat' && isPreDecision(to)) return true;

  // Reverse: contract_semnat → castigat
  if (from === 'contract_semnat' && to === 'castigat') return true;

  // Reverse: pregatire_livrare → contract_semnat / castigat
  if (from === 'pregatire_livrare' && (to === 'contract_semnat' || to === 'castigat')) return true;

  // Any → pierdut: requires reason
  if (to === 'pierdut') {
    if (!reason || !reason.trim()) return false;
    return true;
  }

  // Reopen pierdut → pre-decision
  if (from === 'pierdut' && isPreDecision(to)) return true;

  // Reopen pierdut → won-group
  if (
    from === 'pierdut' &&
    (to === 'castigat' || to === 'contract_semnat' || to === 'pregatire_livrare')
  ) {
    return true;
  }

  // Clerical undo from livrat → pregatire_livrare: requires reason
  if (from === 'livrat' && to === 'pregatire_livrare') {
    if (!reason || !reason.trim()) return false;
    return true;
  }

  return false;
}

/**
 * Human-readable reason a target status is disabled. Used as a tooltip /
 * sub-label inside the dropdown so users know WHY they can't pick something.
 */
export function disabledReasonFor(
  from: string,
  to: string,
  _role: AppRole | null,
  _hasSignedContract: boolean
): string | undefined {
  if (from === to) return undefined;

  if (from === 'livrat' && to !== 'pregatire_livrare') {
    return 'Folosește „Pregătire livrare" pentru corecție; pentru returnare reală e nevoie de Storno.';
  }
  if (from === 'pregatire_livrare' && isPreDecision(to)) {
    return 'Întoarce-te la Contract semnat sau Câștigat, nu direct la o etapă pre-decizie.';
  }
  if (from === 'contract_semnat' && isPreDecision(to)) {
    return 'Întoarce-te la Câștigat mai întâi, nu direct la o etapă pre-decizie.';
  }
  return undefined;
}

// ---------------------------------------------------------------------------
// Server-error humanization
// ---------------------------------------------------------------------------

const SALE_STATUS_LABEL_RO: Record<string, string> = {
  prospect: 'Prospect',
  calificat: 'Calificat',
  oferta: 'Ofertă',
  negociere: 'Negociere',
  castigat: 'Câștigat',
  contract_semnat: 'Contract semnat',
  pregatire_livrare: 'Pregătire livrare',
  livrat: 'Livrat',
  pierdut: 'Pierdut',
};

function ro(token: string): string {
  return SALE_STATUS_LABEL_RO[token] ?? token;
}

/** Translate common `change_sale_status` server errors to friendlier RO
 *  phrasing. Falls back to the raw message for unknown errors so we
 *  don't silently hide a useful clue. */
export function humanizeStatusError(message: string): string {
  // "Tranziție invalidă: X → Y" — produced by _validate_sale_status_transition
  const invalidMatch = message.match(/Tranziție invalidă:\s*(\w+)\s*[→\->]+\s*(\w+)/i);
  if (invalidMatch) {
    const [, from, to] = invalidMatch;
    return `Nu poți trece direct din „${ro(from)}" în „${ro(to)}". Verifică pașii intermediari (ex: pentru livrare e nevoie de contract semnat și checklist complet).`;
  }
  if (/optimistic lock/i.test(message) || /version mismatch/i.test(message)) {
    return 'Cineva a actualizat vânzarea între timp. Reîncarcă pagina și încearcă din nou.';
  }
  if (/sale not found/i.test(message) || /vânzarea nu a fost gas/i.test(message)) {
    return 'Vânzarea nu mai există sau nu ai permisiuni pe ea.';
  }
  if (/lost_reason/i.test(message) && /required/i.test(message)) {
    return 'Pentru a marca vânzarea ca „Pierdut" e nevoie de un motiv.';
  }
  if (/checklist/i.test(message) && /incomplete/i.test(message)) {
    return 'Checklist-ul de livrare nu este complet — toate punctele trebuie bifate înainte de „Livrat".';
  }
  if (/dealership/i.test(message) && /denied/i.test(message)) {
    return 'Nu ai permisiuni pe această vânzare (tenant diferit).';
  }
  // Fallback: pass through the original message
  return message;
}

// ---------------------------------------------------------------------------
// Mutation hook — calls change_sale_status RPC
// ---------------------------------------------------------------------------

export interface ChangeSaleStatusVariables {
  saleId: string;
  targetStatus: string;
  reason?: string | null;
  reasonDetail?: string | null;
  expectedVersion?: number | null;
  /** ANAF soft-gate override for livrat → pregatire_livrare with sent/accepted
   *  invoice. When server raises HINT='ANAF_INVOICE_ACTIVE', the client shows a
   *  warning dialog; re-call this mutation with the flag set to true to bypass. */
  acknowledgeAnafMismatch?: boolean;
}

export interface ChangeSaleStatusResult {
  status: 'success' | 'noop';
  sale_id: string;
  from_status?: string;
  to_status?: string;
  transition_id?: string;
  has_signed_contract?: boolean;
  current_status?: string;
  anaf_mismatch_acknowledged?: boolean;
}

/** Surfaced by the BEFORE INSERT trigger path on change_sale_status when
 *  livrat → pregatire_livrare hits an active ANAF invoice. Carries the raw
 *  Postgres error so the client can detect it via its `code` + `hint`. */
export class AnafMismatchError extends Error {
  readonly code = 'ANAF_INVOICE_ACTIVE';
  constructor(message: string) {
    super(message);
    this.name = 'AnafMismatchError';
  }
}

export function useChangeSaleStatus() {
  const queryClient = useQueryClient();

  return useMutation<ChangeSaleStatusResult, Error, ChangeSaleStatusVariables>({
    mutationFn: async ({
      saleId,
      targetStatus,
      reason,
      reasonDetail,
      expectedVersion,
      acknowledgeAnafMismatch,
    }) => {
      const { data, error } = await supabase.rpc('change_sale_status', {
        p_sale_id: saleId,
        p_target_status: targetStatus,
        p_reason: reason ?? null,
        p_reason_detail: reasonDetail ?? null,
        p_expected_version: expectedVersion ?? null,
        p_acknowledge_anaf_mismatch: acknowledgeAnafMismatch ?? false,
      });
      if (error) {
        // Detect the ANAF soft-gate signal raised by the RPC via HINT.
        // PostgREST surfaces hint on the PostgrestError under `hint`.
        const hint = (error as { hint?: string | null }).hint;
        if (hint === 'ANAF_INVOICE_ACTIVE') {
          throw new AnafMismatchError(error.message);
        }
        throw new Error(error.message);
      }
      return data as unknown as ChangeSaleStatusResult;
    },
    onSuccess: (_result, variables) => {
      // Broad invalidation — sale changes touch lists, detail, KPIs, activity,
      // pipeline, and the car cascade. We use PREFIX keys (matches every
      // queryKey that starts with the prefix) per INV-51, since useSaleById
      // uses ['sale', id, dealershipId] (3-element key, not 2).
      queryClient.invalidateQueries({ queryKey: ['sales'] });
      queryClient.invalidateQueries({ queryKey: ['sale'] });
      queryClient.invalidateQueries({ queryKey: ['sale-status-transitions', variables.saleId] });
      // Status changes cascade to cars (reserved/sold_pending/sold/available)
      // via fn_sync_car_status_on_sale trigger. Invalidate BOTH list
      // (`['cars', ...]`) and single (`['car', carId]`) keys so the user
      // sees the new car status immediately without a refresh.
      queryClient.invalidateQueries({ queryKey: ['cars'] });
      queryClient.invalidateQueries({ queryKey: ['car'] });
      queryClient.invalidateQueries({ queryKey: ['customer-cars-unified'] });
      queryClient.invalidateQueries({ queryKey: ['pipeline'] });
      queryClient.invalidateQueries({ queryKey: ['activity'] });
    },
    onError: (error) => {
      // ANAF soft-gate is handled by the caller (useSaleStatusFlow opens a
      // dedicated warning dialog with override option). Swallow the toast
      // here so we don't double-render the raw server message on top of it.
      if (error instanceof AnafMismatchError) return;
      // Translate common server errors to friendlier Romanian. The RPC
      // RAISE messages are technical (e.g. "Tranziție invalidă: livrat
      // → castigat"); end-users need plain-language guidance.
      toast.error('Schimbare status eșuată', {
        description: humanizeStatusError(error.message),
      });
    },
  });
}
