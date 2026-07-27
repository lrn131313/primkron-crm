import { ArrowRight, FileText, Loader2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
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
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { useApplyContractSync, useContractSyncImpact } from '@/hooks/useContractSync';
import { cn } from '@/lib/utils';

/**
 * D-U6 Slice 5 — Sale → Contract sync popup.
 *
 * Renders only when the sale form's submit handler detected at least
 * one chip-bound field change. Workflow inside the dialog:
 *
 *   1. On mount, `useContractSyncImpact` runs the preview RPC.
 *   2. While loading: skeleton placeholder + disabled buttons.
 *   3. Empty result (no contracts have matching frozen chips): the
 *      dialog short-circuits with `onSkipSync()` immediately so the
 *      caller saves the sale without a popup. (Kept here so the form
 *      doesn't have to dual-path; one place owns the workflow.)
 *   4. Non-empty: list affected contracts with per-contract checkboxes
 *      (default: all checked). For each contract show the chip diffs
 *      `old_text → new_text`.
 *   5. Three actions:
 *        * `Înapoi` — abort, stay on form, no save
 *        * `Doar salvează` — save sale, skip the contract sync
 *        * `Salvează și sincronizează` — save sale, then call
 *          `apply_contract_sync` with the picked contract IDs
 *
 * The dialog OWNS the save flow so the caller doesn't have to thread
 * the saveSale / applySync ordering through React state. Caller passes
 * a `saveSale` callback (returns the updated sale) plus an `onSuccess`
 * navigation callback.
 */

interface SaleContractSyncDialogProps {
  saleId: string;
  fieldChanges: Record<string, string>;
  /**
   * Noul preț ca NUMĂR. `fieldChanges` poartă doar textul formatat, care
   * actualiza exclusiv chip-urile din document; coloana `contracts.sale_price`
   * — citită de toate rapoartele financiare — rămânea pe cifra veche. Măsurat
   * pe date reale înainte de reparare: vânzarea de 18.500 avea contractul ei
   * generat pe 16.900, iar tabul „Vânzări" și tabul „Financiar" raportau la
   * infinit două cifre diferite pentru aceeași tranzacție.
   */
  salePrice?: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Caller-provided save fn — runs the actual updateSale.mutateAsync. */
  saveSale: () => Promise<{ id: string } | null | undefined>;
  /** Called after a successful flow (save + optional sync). */
  onSuccess: (saleId: string) => void;
  /**
   * Fired when the preview returned 0 affected contracts. The dialog
   * never opens in that case — caller should trigger its plain save
   * flow.
   */
  onNoImpact: () => void;
}

export function SaleContractSyncDialog({
  saleId,
  fieldChanges,
  salePrice,
  open,
  onOpenChange,
  saveSale,
  onSuccess,
  onNoImpact,
}: SaleContractSyncDialogProps) {
  const { data: impact, isLoading, error } = useContractSyncImpact(saleId, fieldChanges, open);
  const applySync = useApplyContractSync();
  const [saving, setSaving] = useState(false);
  const [pickedIds, setPickedIds] = useState<Set<string>>(new Set());

  // When impact lands, default-check every affected contract.
  useEffect(() => {
    if (!impact?.contracts) return;
    setPickedIds(new Set(impact.contracts.map((c) => c.contract_id)));
  }, [impact?.contracts]);

  // No contracts affected → fast-path: tell the caller to do a plain save.
  // We keep this inside the dialog so the form doesn't have to dual-path.
  useEffect(() => {
    if (!open) return;
    if (isLoading) return;
    if (error) return;
    if (impact && impact.contracts.length === 0) {
      onOpenChange(false);
      onNoImpact();
    }
  }, [open, isLoading, error, impact, onNoImpact, onOpenChange]);

  const togglePick = (id: string) => {
    setPickedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const busy = isLoading || saving || applySync.isPending;
  const hasContracts = (impact?.contracts.length ?? 0) > 0;

  const handleSaveOnly = async () => {
    setSaving(true);
    try {
      const updated = await saveSale();
      if (updated?.id) {
        onOpenChange(false);
        onSuccess(updated.id);
      }
    } catch {
      // saveSale's mutation toasts on its own
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAndSync = async () => {
    if (pickedIds.size === 0) {
      // No contracts picked — same as save-only
      return handleSaveOnly();
    }
    setSaving(true);
    try {
      const updated = await saveSale();
      if (!updated?.id) return;
      // Save succeeded. Now sync the picked contracts.
      const res = await applySync.mutateAsync({
        saleId,
        fieldChanges,
        contractIds: Array.from(pickedIds),
        salePrice,
      });
      onOpenChange(false);
      onSuccess(updated.id);
      void res; // silenced; mutation toast covers count if we want one later
    } catch {
      // mutations toast on their own
    } finally {
      setSaving(false);
    }
  };

  const totalChips = useMemo(
    () => impact?.contracts.reduce((acc, c) => acc + c.chips.length, 0) ?? 0,
    [impact?.contracts]
  );

  return (
    <AlertDialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <AlertDialogContent className="max-w-xl">
        <AlertDialogHeader>
          <AlertDialogTitle>Sincronizezi modificările cu contractele?</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-2 text-sm">
              <p>
                Această vânzare are{' '}
                <strong>
                  {impact?.contracts.length ?? 0} contract
                  {impact && impact.contracts.length === 1 ? '' : 'e'}
                </strong>{' '}
                cu chip-uri fixate care folosesc câmpurile pe care le-ai modificat.
              </p>
              <p className="text-muted-foreground">
                Bifează contractele pentru care vrei să se actualizeze valorile chip-urilor. Doar
                câmpurile modificate ({totalChips} chip-uri în total) vor fi rescrise — restul
                conținutului nu este atins.
              </p>
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>

        <div className="flex flex-col gap-2 max-h-[55vh] overflow-y-auto pr-1">
          {isLoading && <ContractSyncSkeleton />}

          {error && (
            <p className="text-sm text-destructive">
              Nu s-a putut încărca impactul: {error.message}
            </p>
          )}

          {hasContracts &&
            impact?.contracts.map((c) => (
              <ContractSyncRow
                key={c.contract_id}
                contractNumber={c.contract_number}
                status={c.status}
                chips={c.chips}
                checked={pickedIds.has(c.contract_id)}
                onToggle={() => togglePick(c.contract_id)}
              />
            ))}
        </div>

        <AlertDialogFooter className="gap-2 sm:gap-2">
          <AlertDialogCancel disabled={busy}>Înapoi</AlertDialogCancel>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleSaveOnly}
            disabled={busy}
          >
            Doar salvează
          </Button>
          <AlertDialogAction onClick={handleSaveAndSync} disabled={busy || !hasContracts}>
            {saving || applySync.isPending ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : null}
            Salvează și sincronizează
            {pickedIds.size > 0 ? ` (${pickedIds.size})` : ''}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

// ─── Internal primitives ──────────────────────────────────────────────────

function ContractSyncSkeleton() {
  return (
    <div className="rounded-md border border-border bg-muted/30 p-3 flex flex-col gap-3">
      <Skeleton className="h-5 w-1/3" />
      <Skeleton className="h-4 w-2/3" />
      <Skeleton className="h-5 w-1/3" />
      <Skeleton className="h-4 w-1/2" />
    </div>
  );
}

interface ContractSyncRowProps {
  contractNumber: string;
  status: string;
  chips: Array<{
    label: string;
    old_text: string | null;
    new_text: string | null;
  }>;
  checked: boolean;
  onToggle: () => void;
}

const STATUS_LABEL: Record<string, string> = {
  generated: 'Generat',
  trimis: 'Trimis',
  signed: 'Semnat',
};

function ContractSyncRow({
  contractNumber,
  status,
  chips,
  checked,
  onToggle,
}: ContractSyncRowProps) {
  return (
    <label
      className={cn(
        'flex items-start gap-3 rounded-md border p-3 cursor-pointer transition-colors',
        checked
          ? 'border-primary/30 bg-primary/5 hover:bg-primary/10'
          : 'border-border bg-card hover:bg-muted/30'
      )}
    >
      <Checkbox checked={checked} onCheckedChange={onToggle} className="mt-0.5" />
      <FileText className="h-4 w-4 mt-0.5 text-muted-foreground shrink-0" />
      <div className="flex-1 min-w-0 flex flex-col gap-1.5">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-sm font-medium">{contractNumber}</span>
          <span className="text-xs text-muted-foreground">{STATUS_LABEL[status] ?? status}</span>
        </div>
        <ul className="flex flex-col gap-1 text-xs">
          {chips.map((chip) => (
            <li
              key={`${chip.label}-${chip.old_text}-${chip.new_text}`}
              className="flex items-center gap-2 flex-wrap"
            >
              <Label className="text-muted-foreground font-normal">{chip.label}:</Label>
              <span className="font-mono px-1.5 py-0.5 rounded-sm bg-amber-50 text-amber-900 ring-1 ring-amber-200 text-[11px]">
                {chip.old_text || '—'}
              </span>
              <ArrowRight className="h-3 w-3 text-muted-foreground" />
              <span className="font-mono px-1.5 py-0.5 rounded-sm bg-emerald-50 text-emerald-900 ring-1 ring-emerald-200 text-[11px]">
                {chip.new_text || '—'}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </label>
  );
}
