// Shared sale-status-change flow — single source of truth for the
// dialogs + cascade preview that BOTH SalesIndex (/vanzari) and
// SaleDetailPage (/vanzari/:id) consume.
//
// Why this exists (user request 2026-05-12):
//   "8. pe pagina de /vanzari daca pun /pierdut zice 'Deschide vânzarea
//    pentru a confirma' ... ar trebui și de aici sa avem aceleasi optiuni
//    ca pe pagina de detail. NU putem face cumva shared astfel încât să
//    nu trebuiască să facem în 2 locuri?"
//
//   "2. cand mut din contract semnat in castigat, masina se pune înapoi
//    în rezervare, dar nu mă informează că se va reverta și mașina.
//    analizează atent fa audit să mi zici la ce schimbări de status mai
//    trebuie sa afișăm astfel de pop-up-uri. La orice acțiune o facem ce
//    influențează și alt lucru să afișăm notificare, să știe omu."
//
// What this provides:
//   - `useSaleStatusFlow()` — hook that owns all dialog state + the
//     `change_sale_status` RPC mutation.
//   - `requestStatusChange(sale, targetStatus, opts?)` — single entry
//     point. Decides whether to open a dialog or fire the mutation
//     directly based on (a) the target status + (b) the cascade impact.
//   - `dialogs` — JSX bundle to mount at page root.
//
// Cascade rules mirror `fn_sync_car_status_on_sale` (Slice B + E-fix
// migrations 20260512140000 + 20260512170000). Server is still the
// source of truth — this preview is purely informational so the user
// knows what will happen *before* they confirm.

import { Loader2 } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useCurrencyFormat } from '@/contexts/CurrencyContext';
import { AnafMismatchError, useChangeSaleStatus } from '@/hooks/useSaleStatus';
import {
  getStatusLabel,
  LOST_REASONS,
  POST_CONTRACT_LOST_REASONS,
  type SaleWithRelations,
  UNDO_DELIVERY_REASONS,
} from '@/hooks/useSales';
import { supabase } from '@/integrations/supabase/client';
import { SALES_CONTRACT_TYPES } from '@/lib/documentTypeGroups';

// ────────────────────────────────────────────────────────────────────
// Translation helpers — raw DB tokens → user-facing Romanian
// ────────────────────────────────────────────────────────────────────

const CAR_STATUS_RO: Record<string, string> = {
  available: 'Disponibil',
  reserved: 'Rezervat',
  sold_pending: 'Vânzare în curs',
  sold: 'Vândut',
  in_transit: 'Pe drum',
  in_compliance: 'Conformizare',
};

function translateCarStatus(value: string | null | undefined): string {
  if (!value) return '—';
  return CAR_STATUS_RO[value] ?? value;
}

/** Map a lost_reason DB token to its user-facing RO label.
 *  Falls back to the raw token if unknown (e.g. older data). */
function translateLostReason(token: string | null | undefined): string {
  if (!token) return '—';
  const found = [...LOST_REASONS, ...POST_CONTRACT_LOST_REASONS].find((r) => r.value === token);
  return found?.label ?? token;
}

// ────────────────────────────────────────────────────────────────────
// Cascade preview — pure function, mirrors fn_sync_car_status_on_sale
// ────────────────────────────────────────────────────────────────────

const PRE_DECISION = new Set(['prospect', 'calificat', 'oferta', 'negociere']);
const FIRM_LOCK = new Set(['contract_semnat', 'pregatire_livrare']);

export interface SaleStatusImpact {
  /** Predicted car status change. `null` if no change is expected. */
  carChange: {
    fromToken: string | null;
    toToken: string;
    fromLabel: string;
    toLabel: string;
    /** True when the car cascade depends on "no other active sale exists" —
     *  we can't know that client-side, so we soften the wording. */
    conditional: boolean;
  } | null;
  /** Customer lead_status revert candidate (only on pierdut, when no other
   *  signed contracts remain — server enforces the actual check). */
  customerRevertHint: boolean;
  /** Soft warnings the user should see before they confirm. */
  warnings: string[];
  /** True when a generic cascade-preview dialog should be shown.
   *  False when the target has its own dedicated dialog (pierdut, undo-
   *  delivery, reopen, secured-deliver) OR the change is purely cosmetic. */
  needsCascadeDialog: boolean;
}

/** Predict the car cascade for a (from → to) sale-status transition.
 *  Returns null if no car change is expected. */
function predictCarCascade(
  fromStatus: string,
  toStatus: string,
  currentCarStatus: string | null
): SaleStatusImpact['carChange'] {
  const from = fromStatus;
  const to = toStatus;
  const cur = currentCarStatus;

  // No-op
  if (from === to) return null;

  // ── Entering castigat (won, soft hold) ─────────────────────────────
  if (to === 'castigat') {
    if (PRE_DECISION.has(from) || from === 'pierdut') {
      // pre-decision/pierdut → castigat: car likely on available, becomes reserved
      return {
        fromToken: cur,
        toToken: 'reserved',
        fromLabel: translateCarStatus(cur),
        toLabel: translateCarStatus('reserved'),
        conditional: cur !== 'available',
      };
    }
    if (FIRM_LOCK.has(from)) {
      // contract_semnat/pregatire_livrare → castigat: sold_pending → reserved
      return {
        fromToken: cur,
        toToken: 'reserved',
        fromLabel: translateCarStatus(cur),
        toLabel: translateCarStatus('reserved'),
        conditional: cur !== 'sold_pending',
      };
    }
    if (from === 'livrat') {
      return {
        fromToken: cur,
        toToken: 'reserved',
        fromLabel: translateCarStatus(cur),
        toLabel: translateCarStatus('reserved'),
        conditional: false,
      };
    }
  }

  // ── Entering firm-lock group ───────────────────────────────────────
  if (FIRM_LOCK.has(to)) {
    if (PRE_DECISION.has(from) || from === 'castigat' || from === 'pierdut') {
      return {
        fromToken: cur,
        toToken: 'sold_pending',
        fromLabel: translateCarStatus(cur),
        toLabel: translateCarStatus('sold_pending'),
        conditional: cur === 'sold_pending', // already there → no-op
      };
    }
    if (from === 'livrat') {
      return {
        fromToken: cur,
        toToken: 'sold_pending',
        fromLabel: translateCarStatus(cur),
        toLabel: translateCarStatus('sold_pending'),
        conditional: false,
      };
    }
    // Within FIRM_LOCK (contract_semnat ↔ pregatire_livrare): no car change.
    if (FIRM_LOCK.has(from)) return null;
  }

  // ── Entering livrat ─────────────────────────────────────────────────
  if (to === 'livrat' && from !== 'livrat') {
    return {
      fromToken: cur,
      toToken: 'sold',
      fromLabel: translateCarStatus(cur),
      toLabel: translateCarStatus('sold'),
      conditional: false,
    };
  }

  // ── Regressing to pre-decision from won-group ──────────────────────
  if (PRE_DECISION.has(to)) {
    if (from === 'castigat' || FIRM_LOCK.has(from) || from === 'livrat') {
      return {
        fromToken: cur,
        toToken: 'available',
        fromLabel: translateCarStatus(cur),
        toLabel: translateCarStatus('available'),
        // Server only releases when no other active sale holds the car.
        conditional: true,
      };
    }
    // pre-decision → pre-decision, pierdut → pre-decision: no car change.
    return null;
  }

  // ── Entering pierdut ───────────────────────────────────────────────
  if (to === 'pierdut') {
    if (cur && cur !== 'available' && cur !== 'sold') {
      return {
        fromToken: cur,
        toToken: 'available',
        fromLabel: translateCarStatus(cur),
        toLabel: translateCarStatus('available'),
        conditional: true,
      };
    }
    return null;
  }

  return null;
}

export function previewSaleStatusChangeImpact(
  sale: SaleWithRelations,
  targetStatus: string,
  hasSignedContract: boolean
): SaleStatusImpact {
  const currentCarStatus = sale.car?.status ?? null;
  const carChange = predictCarCascade(sale.status, targetStatus, currentCarStatus);

  const warnings: string[] = [];

  // Reverse from FIRM_LOCK/livrat → castigat — contracts NOT auto-cancelled.
  if (
    (FIRM_LOCK.has(sale.status) || sale.status === 'livrat') &&
    (targetStatus === 'castigat' || PRE_DECISION.has(targetStatus)) &&
    hasSignedContract
  ) {
    warnings.push(
      'Contractele semnate NU se anulează automat. Folosește acțiunea „Anulează contract" pe documentul respectiv dacă vrei să le inactivezi.'
    );
  }

  // Entering livrat: heads-up about checklist & invoice obligations.
  // (The dedicated SecuredDeliver dialog handles the financial nuance.)

  // Pierdut after signed contract → customer revert hint
  const customerRevertHint =
    targetStatus === 'pierdut' && hasSignedContract && sale.customer?.lead_status === 'client';

  // Has its own dedicated dialog?
  const hasDedicatedDialog =
    targetStatus === 'pierdut' ||
    sale.status === 'pierdut' ||
    (sale.status === 'livrat' && targetStatus === 'pregatire_livrare') ||
    targetStatus === 'livrat';

  const needsCascadeDialog = !hasDedicatedDialog && (carChange !== null || warnings.length > 0);

  return {
    carChange,
    customerRevertHint,
    warnings,
    needsCascadeDialog,
  };
}

// ────────────────────────────────────────────────────────────────────
// Hook
// ────────────────────────────────────────────────────────────────────

export interface RequestStatusChangeOpts {
  /** When true, even a clean `livrat` transition (no rest payment) is
   *  routed through a confirmation dialog. Used by SaleDetailPage's
   *  "Marchează livrat" green button + the dropdown to keep the legacy
   *  "Confirmare livrare" affordance. */
  requireDeliveryConfirm?: boolean;
  /** Optional callback fired after a successful mutation. Used by the
   *  detail page to fire the "Generează Proces Verbal" follow-up toast. */
  onSuccess?: (variables: { sale: SaleWithRelations; targetStatus: string }) => void;
  /** Pre-loaded signed contracts info — saves a round trip when the
   *  caller already has it (detail page). When undefined, the hook
   *  fetches on demand for pierdut/cancel scenarios. */
  signedContractsCount?: number;
}

interface PierdutState {
  sale: SaleWithRelations;
  signedContractsCount: number;
  reasonValue: string;
  reasonDetail: string;
  onSuccess?: RequestStatusChangeOpts['onSuccess'];
}

interface UndoDeliveryState {
  sale: SaleWithRelations;
  reasonValue: string;
  reasonDetail: string;
  onSuccess?: RequestStatusChangeOpts['onSuccess'];
}

interface ReopenState {
  sale: SaleWithRelations;
  targetStatus: string;
  onSuccess?: RequestStatusChangeOpts['onSuccess'];
}

interface SecuredDeliverState {
  sale: SaleWithRelations;
  onSuccess?: RequestStatusChangeOpts['onSuccess'];
}

interface DeliveryConfirmState {
  sale: SaleWithRelations;
  onSuccess?: RequestStatusChangeOpts['onSuccess'];
}

interface CascadePreviewState {
  sale: SaleWithRelations;
  targetStatus: string;
  impact: SaleStatusImpact;
  onSuccess?: RequestStatusChangeOpts['onSuccess'];
}

/** Soft-gate warning for `livrat → pregatire_livrare` when the sale has at
 *  least one sent/accepted ANAF invoice. User must either emit a storno first
 *  or explicitly acknowledge the mismatch to continue. */
interface AnafMismatchState {
  sale: SaleWithRelations;
  reasonValue: string;
  reasonDetail: string;
  invoiceId?: string;
  onSuccess?: RequestStatusChangeOpts['onSuccess'];
}

export function useSaleStatusFlow() {
  const fmt = useCurrencyFormat();
  const changeStatusMutation = useChangeSaleStatus();

  const [pierdutState, setPierdutState] = useState<PierdutState | null>(null);
  const [undoState, setUndoState] = useState<UndoDeliveryState | null>(null);
  const [reopenState, setReopenState] = useState<ReopenState | null>(null);
  const [securedState, setSecuredState] = useState<SecuredDeliverState | null>(null);
  const [deliveryState, setDeliveryState] = useState<DeliveryConfirmState | null>(null);
  const [cascadeState, setCascadeState] = useState<CascadePreviewState | null>(null);
  const [anafMismatchState, setAnafMismatchState] = useState<AnafMismatchState | null>(null);

  /** Lazy fetch of signed CVCS/CVC-cadru count for a sale's car+customer. */
  const fetchSignedContractsCount = useCallback(async (sale: SaleWithRelations) => {
    if (!sale.customer?.id || !sale.car?.id) return 0;
    const { count, error } = await supabase
      .from('contracts')
      .select('id', { count: 'exact', head: true })
      .eq('customer_id', sale.customer.id)
      .eq('car_id', sale.car.id)
      .eq('status', 'signed')
      .in('document_type', SALES_CONTRACT_TYPES);
    if (error) {
      // Don't block the dialog on a count error; default to 0 and let the
      // server's matrix gate the actual mutation.
      return 0;
    }
    return count ?? 0;
  }, []);

  const requestStatusChange = useCallback(
    async (sale: SaleWithRelations, targetStatus: string, opts?: RequestStatusChangeOpts) => {
      if (sale.status === targetStatus) return;

      // ── Branch 1: target=pierdut → pierdut dialog ──────────────────
      if (targetStatus === 'pierdut') {
        const signedCount = opts?.signedContractsCount ?? (await fetchSignedContractsCount(sale));
        setPierdutState({
          sale,
          signedContractsCount: signedCount,
          reasonValue: '',
          reasonDetail: '',
          onSuccess: opts?.onSuccess,
        });
        return;
      }

      // ── Branch 2: from=pierdut → reopen dialog ─────────────────────
      if (sale.status === 'pierdut') {
        setReopenState({ sale, targetStatus, onSuccess: opts?.onSuccess });
        return;
      }

      // ── Branch 3: livrat → pregatire_livrare (clerical undo) ───────
      if (sale.status === 'livrat' && targetStatus === 'pregatire_livrare') {
        setUndoState({
          sale,
          reasonValue: '',
          reasonDetail: '',
          onSuccess: opts?.onSuccess,
        });
        return;
      }

      // ── Branch 4: target=livrat with rest payment + unsecured ──────
      if (
        targetStatus === 'livrat' &&
        (sale.remaining_amount || 0) > 0 &&
        !sale.is_financially_secured
      ) {
        setSecuredState({ sale, onSuccess: opts?.onSuccess });
        return;
      }

      // ── Branch 5: target=livrat with explicit confirm requested ────
      if (targetStatus === 'livrat' && opts?.requireDeliveryConfirm) {
        setDeliveryState({ sale, onSuccess: opts?.onSuccess });
        return;
      }

      // ── Branch 6: cascade preview when car changes ─────────────────
      const signedCount = opts?.signedContractsCount ?? (await fetchSignedContractsCount(sale));
      const impact = previewSaleStatusChangeImpact(sale, targetStatus, signedCount > 0);
      if (impact.needsCascadeDialog) {
        setCascadeState({ sale, targetStatus, impact, onSuccess: opts?.onSuccess });
        return;
      }

      // ── Default: fire mutation directly + toast ────────────────────
      try {
        await changeStatusMutation.mutateAsync({
          saleId: sale.id,
          targetStatus,
          expectedVersion: sale.version,
        });
        toast.success('Status actualizat', { description: getStatusLabel(targetStatus) });
        opts?.onSuccess?.({ sale, targetStatus });
      } catch {
        // mutation surfaces its own error toast (translated)
      }
    },
    [changeStatusMutation, fetchSignedContractsCount]
  );

  // ── Confirm handlers ─────────────────────────────────────────────

  const confirmPierdut = useCallback(async () => {
    if (!pierdutState) return;
    if (!pierdutState.reasonValue) {
      toast.error('Selectează motivul pierderii.');
      return;
    }
    if (pierdutState.signedContractsCount > 0 && !pierdutState.reasonDetail.trim()) {
      toast.error('Detalii obligatorii pentru anulare post-contract.');
      return;
    }
    try {
      await changeStatusMutation.mutateAsync({
        saleId: pierdutState.sale.id,
        targetStatus: 'pierdut',
        reason: pierdutState.reasonValue,
        reasonDetail: pierdutState.reasonDetail.trim() || null,
        expectedVersion: pierdutState.sale.version,
      });
      toast.success('Status actualizat', { description: 'Pierdut' });
      pierdutState.onSuccess?.({
        sale: pierdutState.sale,
        targetStatus: 'pierdut',
      });
      setPierdutState(null);
    } catch {
      // error toasted by mutation; keep dialog open so user can retry
    }
  }, [pierdutState, changeStatusMutation]);

  const confirmUndoDelivery = useCallback(async () => {
    if (!undoState) return;
    if (!undoState.reasonValue) {
      toast.error('Selectează motivul anulării livrării.');
      return;
    }
    try {
      await changeStatusMutation.mutateAsync({
        saleId: undoState.sale.id,
        targetStatus: 'pregatire_livrare',
        reason: undoState.reasonValue,
        reasonDetail: undoState.reasonDetail.trim() || null,
        expectedVersion: undoState.sale.version,
      });
      toast.success('Livrare anulată', {
        description: 'Vânzarea a revenit la „Pregătire livrare".',
      });
      undoState.onSuccess?.({
        sale: undoState.sale,
        targetStatus: 'pregatire_livrare',
      });
      setUndoState(null);
    } catch (err) {
      // ANAF soft-gate: hand off to the dedicated warning dialog with the
      // captured reason/detail so we can replay the mutation with the override
      // flag set if the user chooses "Continui oricum".
      if (err instanceof AnafMismatchError) {
        const stash = undoState;
        setUndoState(null);
        // Fetch the first invoice id for the "Emite Storno întâi" deep link.
        const { data: inv } = await supabase
          .from('invoices')
          .select('id')
          .eq('sale_id', stash.sale.id)
          .is('deleted_at', null)
          .in('anaf_status', ['sent', 'accepted'])
          .limit(1)
          .maybeSingle();
        setAnafMismatchState({
          sale: stash.sale,
          reasonValue: stash.reasonValue,
          reasonDetail: stash.reasonDetail,
          invoiceId: inv?.id,
          onSuccess: stash.onSuccess,
        });
        return;
      }
      // other errors: mutation toasts its own message
    }
  }, [undoState, changeStatusMutation]);

  /** Override the ANAF soft-gate and replay the undo with the flag set. */
  const confirmAnafOverride = useCallback(async () => {
    if (!anafMismatchState) return;
    try {
      await changeStatusMutation.mutateAsync({
        saleId: anafMismatchState.sale.id,
        targetStatus: 'pregatire_livrare',
        reason: anafMismatchState.reasonValue,
        reasonDetail: anafMismatchState.reasonDetail.trim() || null,
        expectedVersion: anafMismatchState.sale.version,
        acknowledgeAnafMismatch: true,
      });
      toast.success('Livrare anulată (override ANAF)', {
        description: 'Decalajul cu factura ANAF a fost confirmat și logat.',
      });
      anafMismatchState.onSuccess?.({
        sale: anafMismatchState.sale,
        targetStatus: 'pregatire_livrare',
      });
      setAnafMismatchState(null);
    } catch {
      // mutation toasts; keep dialog open so user can retry / cancel
    }
  }, [anafMismatchState, changeStatusMutation]);

  const confirmReopen = useCallback(async () => {
    if (!reopenState) return;
    try {
      await changeStatusMutation.mutateAsync({
        saleId: reopenState.sale.id,
        targetStatus: reopenState.targetStatus,
        expectedVersion: reopenState.sale.version,
      });
      toast.success('Vânzare re-deschisă', {
        description: getStatusLabel(reopenState.targetStatus),
      });
      reopenState.onSuccess?.({
        sale: reopenState.sale,
        targetStatus: reopenState.targetStatus,
      });
      setReopenState(null);
    } catch {
      // mutation toasts error
    }
  }, [reopenState, changeStatusMutation]);

  const confirmSecuredDeliver = useCallback(async () => {
    if (!securedState) return;
    try {
      // RPC interprets reason='unsecured_override' as "user accepted rest
      // payment; flip is_financially_secured = true on the way in".
      await changeStatusMutation.mutateAsync({
        saleId: securedState.sale.id,
        targetStatus: 'livrat',
        reason: 'unsecured_override',
        expectedVersion: securedState.sale.version,
      });
      toast.success('Status actualizat', { description: 'Livrat' });
      securedState.onSuccess?.({ sale: securedState.sale, targetStatus: 'livrat' });
      setSecuredState(null);
    } catch {
      // mutation toasts error
    }
  }, [securedState, changeStatusMutation]);

  const confirmDeliveryConfirm = useCallback(async () => {
    if (!deliveryState) return;
    try {
      await changeStatusMutation.mutateAsync({
        saleId: deliveryState.sale.id,
        targetStatus: 'livrat',
        expectedVersion: deliveryState.sale.version,
      });
      toast.success('Status actualizat', { description: 'Livrat' });
      deliveryState.onSuccess?.({ sale: deliveryState.sale, targetStatus: 'livrat' });
      setDeliveryState(null);
    } catch {
      // mutation toasts error
    }
  }, [deliveryState, changeStatusMutation]);

  const confirmCascade = useCallback(async () => {
    if (!cascadeState) return;
    try {
      await changeStatusMutation.mutateAsync({
        saleId: cascadeState.sale.id,
        targetStatus: cascadeState.targetStatus,
        expectedVersion: cascadeState.sale.version,
      });
      toast.success('Status actualizat', {
        description: getStatusLabel(cascadeState.targetStatus),
      });
      cascadeState.onSuccess?.({
        sale: cascadeState.sale,
        targetStatus: cascadeState.targetStatus,
      });
      setCascadeState(null);
    } catch {
      // mutation toasts error
    }
  }, [cascadeState, changeStatusMutation]);

  const dialogs = useMemo(
    () => (
      <>
        {/* Pierdut dialog — branches on hasSignedContract */}
        <AlertDialog open={!!pierdutState} onOpenChange={(open) => !open && setPierdutState(null)}>
          {pierdutState && (
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>
                  {pierdutState.signedContractsCount > 0
                    ? 'Anulare vânzare cu contract semnat'
                    : 'Marchează vânzarea ca pierdută'}
                </AlertDialogTitle>
                <AlertDialogDescription asChild>
                  <div className="text-left space-y-2">
                    {pierdutState.signedContractsCount > 0 ? (
                      <>
                        <p>
                          Această vânzare are <strong>{pierdutState.signedContractsCount}</strong>{' '}
                          contract(e) semnat(e). Anularea declanșează:
                        </p>
                        <ul className="list-disc list-inside text-sm space-y-1">
                          <li>
                            Contractele semnate <strong>rămân</strong> în starea curentă —
                            anulează-le manual din pagina fiecărui document.
                          </li>
                          <li>Mașina revine în stoc ca disponibilă.</li>
                          <li>
                            Plățile + facturile rămân înregistrate. Pentru returnare bani emiteți
                            factură storno + tranzacție de rambursare.
                          </li>
                          {pierdutState.sale.customer?.lead_status === 'client' && (
                            <li>
                              Clientul revine la statusul „Activ" (dacă nu mai are alte vânzări
                              active).
                            </li>
                          )}
                        </ul>
                        <p className="text-xs text-muted-foreground">
                          Acțiunea necesită motiv obligatoriu — pentru audit fiscal.
                        </p>
                      </>
                    ) : (
                      <p>
                        Selectează motivul pierderii.{' '}
                        {pierdutState.sale.car?.status &&
                        pierdutState.sale.car.status !== 'available' &&
                        pierdutState.sale.car.status !== 'sold' ? (
                          <>
                            Mașina ({translateCarStatus(pierdutState.sale.car.status)}) revine la
                            „Disponibil" dacă nu mai are altă vânzare activă.{' '}
                          </>
                        ) : null}
                        Acțiunea este reversibilă prin „Re-deschide vânzarea".
                      </p>
                    )}
                  </div>
                </AlertDialogDescription>
              </AlertDialogHeader>
              <div className="flex flex-col gap-3 py-2">
                <div className="flex flex-col gap-1.5">
                  <span className="text-sm font-medium">Motiv</span>
                  <Select
                    value={pierdutState.reasonValue}
                    onValueChange={(v) =>
                      setPierdutState((s) => (s ? { ...s, reasonValue: v } : s))
                    }
                  >
                    <SelectTrigger className="h-8 text-sm">
                      <SelectValue placeholder="Selectează..." />
                    </SelectTrigger>
                    <SelectContent>
                      {(pierdutState.signedContractsCount > 0
                        ? POST_CONTRACT_LOST_REASONS
                        : LOST_REASONS
                      ).map((r) => (
                        <SelectItem key={r.value} value={r.value}>
                          {r.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <span className="text-sm font-medium">
                    Detalii {pierdutState.signedContractsCount > 0 ? '(obligatoriu)' : '(opțional)'}
                  </span>
                  <Textarea
                    value={pierdutState.reasonDetail}
                    onChange={(e) =>
                      setPierdutState((s) => (s ? { ...s, reasonDetail: e.target.value } : s))
                    }
                    placeholder={
                      pierdutState.signedContractsCount > 0
                        ? 'Descrie circumstanțele anulării (vital pentru audit)...'
                        : 'Context suplimentar...'
                    }
                    className="text-sm"
                    rows={3}
                  />
                </div>
              </div>
              <AlertDialogFooter>
                <AlertDialogCancel>Anulează</AlertDialogCancel>
                <AlertDialogAction
                  className="bg-red-600 hover:bg-red-700"
                  disabled={
                    !pierdutState.reasonValue ||
                    changeStatusMutation.isPending ||
                    (pierdutState.signedContractsCount > 0 && !pierdutState.reasonDetail.trim())
                  }
                  onClick={(e) => {
                    e.preventDefault();
                    void confirmPierdut();
                  }}
                >
                  {changeStatusMutation.isPending && (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  )}
                  {pierdutState.signedContractsCount > 0
                    ? 'Anulează vânzarea'
                    : 'Marchează pierdută'}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          )}
        </AlertDialog>

        {/* Undo delivery dialog — admin/owner, mandatory reason */}
        <AlertDialog open={!!undoState} onOpenChange={(open) => !open && setUndoState(null)}>
          {undoState && (
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Anulare livrare</AlertDialogTitle>
                <AlertDialogDescription asChild>
                  <div className="text-left space-y-2">
                    <p>
                      Vânzarea va reveni la <strong>„Pregătire livrare"</strong>. Cascadă automată:
                    </p>
                    <ul className="list-disc list-inside text-sm space-y-1">
                      <li>
                        Mașina trece din „{translateCarStatus(undoState.sale.car?.status)}" înapoi
                        în „Vânzare în curs"
                      </li>
                      <li>Data livrării și clientul cumpărător de pe mașină se șterg</li>
                      <li>Checklist-ul rămâne intact (nu se resetează)</li>
                      <li>Plățile + facturile primite rămân înregistrate</li>
                    </ul>
                    <p className="text-xs text-muted-foreground">
                      Folosește această acțiune doar pentru corecții clericale. Pentru returnare
                      reală a unei mașini deja livrate, folosește fluxul de Storno (în lucru).
                    </p>
                  </div>
                </AlertDialogDescription>
              </AlertDialogHeader>
              <div className="flex flex-col gap-3 py-2">
                <div className="flex flex-col gap-1.5">
                  <span className="text-sm font-medium">Motiv</span>
                  <Select
                    value={undoState.reasonValue}
                    onValueChange={(v) => setUndoState((s) => (s ? { ...s, reasonValue: v } : s))}
                  >
                    <SelectTrigger className="h-8 text-sm">
                      <SelectValue placeholder="Selectează..." />
                    </SelectTrigger>
                    <SelectContent>
                      {UNDO_DELIVERY_REASONS.map((r) => (
                        <SelectItem key={r.value} value={r.value}>
                          {r.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <span className="text-sm font-medium">Detalii (recomandat)</span>
                  <Textarea
                    value={undoState.reasonDetail}
                    onChange={(e) =>
                      setUndoState((s) => (s ? { ...s, reasonDetail: e.target.value } : s))
                    }
                    placeholder="Context: cum a apărut situația, ce trebuie urmat..."
                    className="text-sm"
                    rows={3}
                  />
                </div>
              </div>
              <AlertDialogFooter>
                <AlertDialogCancel>Renunță</AlertDialogCancel>
                <AlertDialogAction
                  className="bg-amber-600 hover:bg-amber-700"
                  disabled={!undoState.reasonValue || changeStatusMutation.isPending}
                  onClick={(e) => {
                    e.preventDefault();
                    void confirmUndoDelivery();
                  }}
                >
                  {changeStatusMutation.isPending && (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  )}
                  Confirmă anularea
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          )}
        </AlertDialog>

        {/* Reopen pierdut dialog */}
        <AlertDialog open={!!reopenState} onOpenChange={(open) => !open && setReopenState(null)}>
          {reopenState && (
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Re-deschide vânzarea?</AlertDialogTitle>
                <AlertDialogDescription asChild>
                  <div className="text-left space-y-2">
                    <p>
                      Vânzarea va reveni la{' '}
                      <strong>„{getStatusLabel(reopenState.targetStatus)}"</strong>. Cascadă
                      automată:
                    </p>
                    <ul className="list-disc list-inside text-sm space-y-1">
                      {PRE_DECISION.has(reopenState.targetStatus) ? (
                        <li>
                          Mașina rămâne neschimbată (a fost eliberată când vânzarea a intrat pe
                          „Pierdut") — re-rezervă manual dacă mai e disponibilă.
                        </li>
                      ) : reopenState.targetStatus === 'castigat' ? (
                        <li>
                          Mașina ({translateCarStatus(reopenState.sale.car?.status)}) va fi
                          re-locked ca „Rezervat" dacă e încă disponibilă.
                        </li>
                      ) : FIRM_LOCK.has(reopenState.targetStatus) ? (
                        <li>
                          Mașina ({translateCarStatus(reopenState.sale.car?.status)}) va fi
                          re-locked ca „Vânzare în curs" dacă e încă disponibilă.
                        </li>
                      ) : (
                        <li>
                          Mașina ({translateCarStatus(reopenState.sale.car?.status)}) va fi marcată
                          ca „Vândut" + sold_to/sold_at completate.
                        </li>
                      )}
                      <li>Datele financiare (plăți, facturi) rămân atașate.</li>
                    </ul>
                    <p className="text-xs text-muted-foreground">
                      Motivul anterior („{translateLostReason(reopenState.sale.lost_reason)}")
                      rămâne în istoricul de activitate pentru audit.
                    </p>
                  </div>
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Renunță</AlertDialogCancel>
                <AlertDialogAction
                  disabled={changeStatusMutation.isPending}
                  onClick={(e) => {
                    e.preventDefault();
                    void confirmReopen();
                  }}
                >
                  {changeStatusMutation.isPending && (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  )}
                  Re-deschide
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          )}
        </AlertDialog>

        {/* Secured-deliver dialog — rest payment + unsecured financing */}
        <AlertDialog open={!!securedState} onOpenChange={(open) => !open && setSecuredState(null)}>
          {securedState && (
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Livrare cu rest de plată</AlertDialogTitle>
                <AlertDialogDescription>
                  Această vânzare are{' '}
                  <strong>{fmt(securedState.sale.remaining_amount || 0, 'EUR')}</strong> rest de
                  plată. Confirmi că finanțarea este securizată sau plata este garantată
                  post-livrare? La confirm vom marca <em>Finanțare securizată</em> pe vânzare și vom
                  trece statusul pe livrat.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Anulează</AlertDialogCancel>
                <AlertDialogAction
                  className="bg-green-600 hover:bg-green-700"
                  disabled={changeStatusMutation.isPending}
                  onClick={(e) => {
                    e.preventDefault();
                    void confirmSecuredDeliver();
                  }}
                >
                  {changeStatusMutation.isPending && (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  )}
                  Confirmă livrarea
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          )}
        </AlertDialog>

        {/* Plain delivery confirm — opt-in via requireDeliveryConfirm */}
        <AlertDialog
          open={!!deliveryState}
          onOpenChange={(open) => !open && setDeliveryState(null)}
        >
          {deliveryState && (
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Confirmare livrare</AlertDialogTitle>
                <AlertDialogDescription>
                  Marchezi această vânzare ca livrată? Mașina (
                  {translateCarStatus(deliveryState.sale.car?.status)}) va fi marcată ca „Vândut" și
                  se vor completa data și clientul cumpărător. Asigură-te că checklist-ul de livrare
                  este complet.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Anulează</AlertDialogCancel>
                <AlertDialogAction
                  className="bg-green-600 hover:bg-green-700"
                  disabled={changeStatusMutation.isPending}
                  onClick={(e) => {
                    e.preventDefault();
                    void confirmDeliveryConfirm();
                  }}
                >
                  {changeStatusMutation.isPending && (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  )}
                  Confirmă livrarea
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          )}
        </AlertDialog>

        {/* Generic cascade preview — car status change */}
        <AlertDialog open={!!cascadeState} onOpenChange={(open) => !open && setCascadeState(null)}>
          {cascadeState && (
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>
                  Schimbare status: {getStatusLabel(cascadeState.sale.status)} →{' '}
                  {getStatusLabel(cascadeState.targetStatus)}
                </AlertDialogTitle>
                <AlertDialogDescription asChild>
                  <div className="text-left space-y-2">
                    <p>Această schimbare va afecta:</p>
                    <ul className="list-disc list-inside text-sm space-y-1">
                      {cascadeState.impact.carChange && (
                        <li>
                          <strong>Mașina</strong>
                          {cascadeState.sale.car
                            ? ` (${cascadeState.sale.car.make} ${cascadeState.sale.car.model}${
                                cascadeState.sale.car.stock_number
                                  ? ` · ${cascadeState.sale.car.stock_number}`
                                  : ''
                              })`
                            : ''}
                          : trece din „{cascadeState.impact.carChange.fromLabel}" în „
                          {cascadeState.impact.carChange.toLabel}"
                          {cascadeState.impact.carChange.conditional ? (
                            <span className="text-muted-foreground">
                              {' '}
                              (dacă nu mai există altă vânzare activă pe această mașină)
                            </span>
                          ) : null}
                          .
                        </li>
                      )}
                      {cascadeState.impact.warnings.map((w) => (
                        <li key={w}>{w}</li>
                      ))}
                    </ul>
                    <p className="text-xs text-muted-foreground">
                      Plățile, facturile și contractele rămân înregistrate — nu se șterg automat.
                    </p>
                  </div>
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Renunță</AlertDialogCancel>
                <AlertDialogAction
                  disabled={changeStatusMutation.isPending}
                  onClick={(e) => {
                    e.preventDefault();
                    void confirmCascade();
                  }}
                >
                  {changeStatusMutation.isPending && (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  )}
                  Confirmă schimbarea
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          )}
        </AlertDialog>

        {/* ANAF soft-gate warning — sale has sent/accepted invoice */}
        <AlertDialog
          open={!!anafMismatchState}
          onOpenChange={(open) => !open && setAnafMismatchState(null)}
        >
          {anafMismatchState && (
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Atenție — factură deja la ANAF</AlertDialogTitle>
                <AlertDialogDescription asChild>
                  <div className="space-y-3">
                    <p>
                      Această vânzare are o factură deja trimisă la ANAF. Dacă revii la „Pregătire
                      livrare" fără a emite întâi un <strong>Storno</strong>, factura rămâne validă
                      pe portalul ANAF iar CRM-ul nu mai e sincronizat fiscal.
                    </p>
                    <p className="text-sm text-muted-foreground">
                      Recomandat: emite Storno întâi. Sau confirmă continuarea — alegerea va fi
                      logată în istoricul de status pentru audit.
                    </p>
                  </div>
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter className="flex flex-col-reverse gap-2 sm:flex-row">
                <AlertDialogCancel className="sm:mr-auto">Anulează</AlertDialogCancel>
                {anafMismatchState.invoiceId && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      const url = `/facturi/${anafMismatchState.invoiceId}#info`;
                      window.open(url, '_blank', 'noopener,noreferrer');
                    }}
                  >
                    Emite Storno întâi
                  </Button>
                )}
                <AlertDialogAction
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  disabled={changeStatusMutation.isPending}
                  onClick={(e) => {
                    e.preventDefault();
                    void confirmAnafOverride();
                  }}
                >
                  {changeStatusMutation.isPending && (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  )}
                  Continui oricum
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          )}
        </AlertDialog>
      </>
    ),
    [
      pierdutState,
      undoState,
      reopenState,
      securedState,
      deliveryState,
      cascadeState,
      anafMismatchState,
      confirmPierdut,
      confirmUndoDelivery,
      confirmReopen,
      confirmSecuredDeliver,
      confirmDeliveryConfirm,
      confirmCascade,
      confirmAnafOverride,
      changeStatusMutation.isPending,
      fmt,
    ]
  );

  return {
    requestStatusChange,
    dialogs,
    isChangingStatus: changeStatusMutation.isPending,
    /** Direct accessor for advanced callers (e.g. detail page wires a
     *  legacy `secondaryAction` directly to the reopen dialog). */
    openReopenDialog: (
      sale: SaleWithRelations,
      targetStatus = 'negociere',
      onSuccess?: RequestStatusChangeOpts['onSuccess']
    ) => setReopenState({ sale, targetStatus, onSuccess }),
  };
}
