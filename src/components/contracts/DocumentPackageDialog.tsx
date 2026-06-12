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
  isPending: boolean;
  onConfirm: (selection: PackageSelection) => void;
  onCancel: () => void;
}

const FULL_SELECTION: PackageSelection = { anexa_spec: true, gdpr: true, pvr: true };

/**
 * Task 17 — shown when an annex is submitted but NO active cvc_cadru parent
 * exists for the customer (+ car). Offers the full package instead of
 * creating an orphan annex. The parent contract is mandatory (checked +
 * disabled); the triggering annex is locked checked; the other two annexes
 * are pre-checked but optional.
 */
export function DocumentPackageDialog({
  open,
  triggeringAnnex,
  isPending,
  onConfirm,
  onCancel,
}: DocumentPackageDialogProps) {
  const [selection, setSelection] = useState<PackageSelection>(FULL_SELECTION);

  // Re-arm the pre-checked state every time the dialog opens.
  useEffect(() => {
    if (open) setSelection(FULL_SELECTION);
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
            Nu există un contract cadru pentru acest client și această mașină. Generezi pachetul
            complet?
          </AlertDialogDescription>
        </AlertDialogHeader>

        <div className="flex flex-col gap-2">
          {/* One muted line instead of per-row disabled hints. */}
          <p className="text-xs text-muted-foreground">
            Contractul cadru și anexa selectată în formular sunt obligatorii.
          </p>
          <label className={rowClass(true, true)}>
            <Checkbox checked disabled aria-label="Contract cadru" />
            <span className="text-sm leading-none">Contract cadru</span>
          </label>
          {ANNEX_TYPE_ORDER.map((annexType) => {
            const locked = annexType === triggeringAnnex;
            const checked = locked || selection[annexType];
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
        </div>

        <AlertDialogFooter>
          <AlertDialogCancel className="h-8" disabled={isPending}>
            Înapoi la formular
          </AlertDialogCancel>
          <AlertDialogAction
            className="h-8"
            disabled={isPending}
            onClick={(e) => {
              e.preventDefault();
              // Triggering annex is locked checked regardless of local state.
              onConfirm({ ...selection, [triggeringAnnex]: true });
            }}
          >
            {isPending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
            Generează pachetul
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
