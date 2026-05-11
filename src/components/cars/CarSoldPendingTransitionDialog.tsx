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

interface CarSoldPendingTransitionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  carLabel?: string;
  /** Customer name from the active sale (fetched in caller). May be null. */
  customerName?: string | null;
  /** New status the user picked, e.g. "Disponibil" / "Conformizare". */
  newStatusLabel?: string;
  /** Confirm: keep the sale untouched, just flip the car status. */
  onConfirmStatusOnly: () => void;
  /** Open the underlying sale so the user can cancel it properly (reason
   * picker, cascade). Sale-side cancellation triggers the FSM that resets
   * car.status to 'available' automatically. */
  onGoToSale: () => void;
}

/**
 * Warning dialog shown when the user moves a car OUT of `sold_pending` to
 * any status other than `sold`. The trigger on `sales` only listens for
 * sale-side events, so a direct car-status flip leaves the sale row in
 * its current (in-progress) state — i.e. desync.
 *
 * We give the user two legitimate paths:
 *   1. Confirm desync (e.g. temporary move to `in_compliance` for an
 *      incident, while leaving the sale open).
 *   2. Navigate to the sale and cancel it properly there (full cleanup).
 */
export function CarSoldPendingTransitionDialog({
  open,
  onOpenChange,
  carLabel,
  customerName,
  newStatusLabel,
  onConfirmStatusOnly,
  onGoToSale,
}: CarSoldPendingTransitionDialogProps) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Mașina are o vânzare în curs</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-3 text-left">
              <p>
                <strong>{carLabel}</strong> are o vânzare în curs
                {customerName ? (
                  <>
                    {' '}
                    cu <strong>{customerName}</strong>
                  </>
                ) : null}
                .
              </p>
              <p>
                Dacă schimbi acum statusul mașinii la{' '}
                <strong>{newStatusLabel || 'noul status'}</strong>, vânzarea NU se modifică automat.
                Rămâne deschisă cu mașina ei.
              </p>
              <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-200">
                <p className="font-medium">Recomandare:</p>
                <ul className="mt-1 list-disc pl-4 space-y-1">
                  <li>
                    Dacă vrei să muți temporar mașina (ex. conformizare), confirmă mai jos —
                    vânzarea rămâne deschisă, poți reveni la <em>Vânzare în curs</em> oricând.
                  </li>
                  <li>
                    Dacă clientul a renunțat definitiv, deschide vânzarea și marchează-o{' '}
                    <em>Pierdut</em>. Mașina revine automat în stoc.
                  </li>
                </ul>
              </div>
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="flex-col-reverse gap-2 sm:flex-row">
          <AlertDialogCancel className="sm:mr-auto">Renunță</AlertDialogCancel>
          <AlertDialogAction
            onClick={(e) => {
              e.preventDefault();
              onGoToSale();
            }}
            className="bg-secondary text-secondary-foreground hover:bg-secondary/80"
          >
            Mergi la vânzare
          </AlertDialogAction>
          <AlertDialogAction
            onClick={(e) => {
              e.preventDefault();
              onConfirmStatusOnly();
            }}
          >
            Schimbă doar statusul
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
