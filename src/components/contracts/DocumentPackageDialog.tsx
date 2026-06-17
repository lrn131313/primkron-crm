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
  onConfirm: (selection: PackageSelection, withParent: boolean) => void;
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
  // Default: create the cvc_cadru parent. Unchecking it produces a STANDALONE
  // annex (no parent) — for when the contract was signed on paper and only the
  // annex needs generating from the CRM.
  const [withParent, setWithParent] = useState(true);

  // Re-arm the pre-checked state every time the dialog opens.
  useEffect(() => {
    if (open) {
      setSelection(DEFAULT_SELECTION);
      setWithParent(true);
    }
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
            {!withParent
              ? 'Se va genera doar anexa selectată, fără contract cadru (ex: contractul a fost semnat pe hârtie).'
              : hasCar
                ? 'Nu există un contract cadru pentru acest client și această mașină. Se va crea acum, împreună cu anexa.'
                : 'Nu există un contract cadru pentru acest client. Se va crea acum, împreună cu anexa.'}
          </AlertDialogDescription>
        </AlertDialogHeader>

        <div className="flex flex-col gap-2">
          {/* One muted line instead of per-row disabled hints. */}
          {withParent && (
            <p className="text-xs text-muted-foreground">
              Contractul cadru și anexa selectată sunt obligatorii. Bifează mai jos doar ce alte
              anexe vrei generate acum.
            </p>
          )}
          <label className={rowClass(withParent, false)}>
            <Checkbox
              checked={withParent}
              aria-label="Contract cadru"
              onCheckedChange={(value) => setWithParent(value === true)}
            />
            <span className="text-sm leading-none">Contract cadru</span>
          </label>
          {ANNEX_TYPE_ORDER.map((annexType) => {
            const isTrigger = annexType === triggeringAnnex;
            const checked = isTrigger || selection[annexType];
            // Trigger annex stays checked+locked. Extra annexes need a parent
            // to bundle, so they're disabled when generating a standalone annex.
            const locked = isTrigger || !withParent;
            return (
              <label key={annexType} className={rowClass(checked, locked)}>
                <Checkbox
                  checked={checked}
                  disabled={locked}
                  aria-label={ANNEX_SHORT_LABELS[annexType]}
                  onCheckedChange={(value) =>
                    setSelection((prev) => ({ ...prev, [annexType]: value === true }))
                  }
                />
                <span className="text-sm leading-none">{ANNEX_SHORT_LABELS[annexType]}</span>
              </label>
            );
          })}
          {!withParent && (
            <p className="text-xs text-muted-foreground">
              Anexele suplimentare necesită un contract cadru — se generează doar anexa selectată.
            </p>
          )}
          {withParent && !hasCar && (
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
            // The cvc_cadru parent requires a car; a standalone annex doesn't.
            disabled={isPending || (withParent && !hasCar)}
            onClick={(e) => {
              e.preventDefault();
              // Triggering annex is locked checked regardless of local state.
              onConfirm({ ...selection, [triggeringAnnex]: true }, withParent);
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
