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

interface CarLockedBySaleDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  carLabel?: string;
  /** Customer name from the active sale (fetched in caller). May be null. */
  customerName?: string | null;
  /** Human label of the sale's current status (e.g. "Livrat", "Pregătire livrare"). */
  saleStatusLabel?: string;
  /** Navigate to the sale so the user can change the status there. */
  onGoToSale: () => void;
}

/**
 * Hard-block dialog shown when the user tries to change a car's status
 * while the car is owned by an active sale (status in
 * `castigat | contract_semnat | pregatire_livrare | livrat`).
 *
 * The car's status in those states is derived from the sale FSM through
 * the `fn_sync_car_status_on_sale` trigger, so a direct UI flip would
 * desync the two records. There is no "confirm anyway" path — the only
 * legitimate move is to change the sale's status, which cascades.
 */
export function CarLockedBySaleDialog({
  open,
  onOpenChange,
  carLabel,
  customerName,
  saleStatusLabel,
  onGoToSale,
}: CarLockedBySaleDialogProps) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Statusul mașinii este controlat de vânzare</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-3 text-left">
              <p>
                <strong>{carLabel}</strong> face parte din vânzarea
                {customerName ? (
                  <>
                    {' '}
                    cu <strong>{customerName}</strong>
                  </>
                ) : null}
                {saleStatusLabel ? (
                  <>
                    {' '}
                    (status: <strong>{saleStatusLabel}</strong>)
                  </>
                ) : null}
                .
              </p>
              <p>
                Cât timp vânzarea este activă, statusul mașinii este actualizat automat de sistem —
                nu poate fi schimbat manual.
              </p>
              <p>
                Ca să eliberezi mașina, deschide vânzarea și modifică-i statusul (ex.: marchează-o{' '}
                <em>Pierdut</em>, sau anuleaza contractul). Sistemul va sincroniza automat și
                statusul mașinii.
              </p>
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Anulează</AlertDialogCancel>
          <AlertDialogAction
            onClick={(e) => {
              e.preventDefault();
              onGoToSale();
            }}
          >
            Mergi la vânzare
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
