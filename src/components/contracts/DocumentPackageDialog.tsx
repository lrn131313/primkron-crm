import { Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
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
import { Checkbox } from '@/components/ui/checkbox';
import type { PackageSelection } from '@/hooks/useContractMutations';
import { ANNEX_SHORT_LABELS, ANNEX_TYPE_ORDER, type AnnexType } from '@/lib/documentTypeGroups';

interface DocumentPackageDialogProps {
  open: boolean;
  /** The annex the user tried to create — locked checked in the selection. */
  triggeringAnnex: AnnexType;
  /**
   * Whether the form payload carries a car. The cvc_cadru parent REQUIRES
   * one — without it the confirm is disabled with an inline hint (cleaner
   * than letting the package fail with the cvc_cadru registry error toast).
   * Only reachable via the gdpr annex, the one type that needs no car.
   */
  hasCar: boolean;
  isPending: boolean;
  onConfirm: (selection: PackageSelection) => void;
  onCancel: () => void;
}

// Default: NOTHING pre-checked beyond the (locked) triggering annex + the
// (required) parent. The user opts INTO the other annexes — generating a doc
// must never force unrelated contracts (user 2026-06-16).
const DEFAULT_SELECTION: PackageSelection = { anexa_spec: false, gdpr: false, pvr: false };

/**
 * Task 17 — shown when an annex is submitted but NO active cvc_cadru parent
 * exists for the customer (+ car). The parent contract is mandatory (checked
 * + disabled, annexes need a parent); the triggering annex is locked checked
 * (it's what the user asked for); the other annexes default UNCHECKED and are
 * opt-in — we never force generating extra contracts.
 *
 * 🟥 Portiţa „anexă de sine stătătoare" a fost închisă pe 9 aug 2026.
 *
 * Până atunci, „Contract cadru" se putea DEBIFA, iar anexa se năştea singură —
 * pentru cazul în care contractul fusese semnat pe hârtie. Owner: „ştiu că unele
 * anexe n-au contract, de acum nu se va mai putea."
 *
 * Motivul e că, de la răspunsul 13 încoace, anexa îşi ia numărul DE PE contract.
 * Fără părinte n-are nici măcar cum să se numească — e ca pagina 7 dintr-o carte,
 * ruptă şi pusă singură pe masă.
 *
 * Adevărata pază stă în bază (`contracts_anexa_cere_parinte`). Aici se închide
 * doar uşa din faţă, ca omul să nu ceară ceva ce baza va refuza oricum.
 */
export function DocumentPackageDialog({
  open,
  triggeringAnnex,
  hasCar,
  isPending,
  onConfirm,
  onCancel,
}: DocumentPackageDialogProps) {
  const [selection, setSelection] = useState<PackageSelection>(DEFAULT_SELECTION);

  // Re-arm the pre-checked state every time the dialog opens.
  useEffect(() => {
    if (open) setSelection(DEFAULT_SELECTION);
  }, [open]);

  const rowClass = (checked: boolean, locked: boolean) =>
    `flex items-center gap-3 rounded-md border h-8 px-3 transition-all ${
      checked
        ? 'border-foreground/80 bg-card shadow-sm dark:border-foreground/60'
        : 'border-border/60 bg-card hover:border-border hover:bg-muted/20 dark:hover:bg-muted/30'
    } ${locked ? 'cursor-default opacity-90' : 'cursor-pointer'}`;

  return (
    <AlertDialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !isPending) onCancel();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Contract cadru inexistent</AlertDialogTitle>
          <AlertDialogDescription>
            {hasCar
              ? 'Nu există un contract cadru pentru acest client și această mașină. Se va crea acum, împreună cu anexa.'
              : 'Nu există un contract cadru pentru acest client. Se va crea acum, împreună cu anexa.'}
          </AlertDialogDescription>
        </AlertDialogHeader>

        <div className="flex flex-col gap-2">
          {/* One muted line instead of per-row disabled hints. */}
          <p className="text-xs text-muted-foreground">
            Contractul cadru și anexa selectată sunt obligatorii. Bifează mai jos doar ce alte anexe
            vrei generate acum.
          </p>
          <label className={rowClass(true, true)}>
            <Checkbox checked disabled aria-label="Contract cadru" />
            <span className="text-sm leading-none">Contract cadru</span>
          </label>
          {ANNEX_TYPE_ORDER.map((annexType) => {
            const isTrigger = annexType === triggeringAnnex;
            const checked = isTrigger || selection[annexType];
            // Trigger annex stays checked+locked — it's what the user asked for.
            return (
              <label key={annexType} className={rowClass(checked, isTrigger)}>
                <Checkbox
                  checked={checked}
                  disabled={isTrigger}
                  aria-label={ANNEX_SHORT_LABELS[annexType]}
                  onCheckedChange={(value) =>
                    setSelection((prev) => ({ ...prev, [annexType]: value === true }))
                  }
                />
                <span className="text-sm leading-none">{ANNEX_SHORT_LABELS[annexType]}</span>
              </label>
            );
          })}
          {!hasCar && (
            <p className="text-xs text-muted-foreground">
              Selectează o mașină în formular — contractul cadru o cere.
            </p>
          )}
        </div>

        <AlertDialogFooter>
          <AlertDialogCancel className="h-8" disabled={isPending}>
            Înapoi la formular
          </AlertDialogCancel>
          <AlertDialogAction
            className="h-8"
            // The cvc_cadru parent requires a car, and it is no longer optional.
            disabled={isPending || !hasCar}
            onClick={(e) => {
              e.preventDefault();
              // Triggering annex is locked checked regardless of local state.
              onConfirm({ ...selection, [triggeringAnnex]: true });
            }}
          >
            {isPending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
            Generează
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
