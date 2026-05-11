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

interface SoldPendingBlockDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  carLabel?: string;
  /** Optional buyer name shown in the dialog body when known. */
  customerName?: string | null;
  /** Called when user clicks the primary action — navigate to the sale. */
  onGoToSale: () => void;
}

/**
 * Soft-warning dialog explaining why a car can't go directly from
 * `sold_pending` to `sold` via the inventory dropdown. The flip must
 * happen by marking the linked `sales` row as `livrat` — which then
 * cascades to `cars.status = 'sold'` via the DB trigger
 * `fn_sync_car_status_on_sale`. The server-side trigger
 * `cars_block_direct_sold_transition` is the safety net behind this UI.
 */
export function SoldPendingBlockDialog({
  open,
  onOpenChange,
  carLabel,
  customerName,
  onGoToSale,
}: SoldPendingBlockDialogProps) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Marchează vânzarea ca livrată</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-3 text-left">
              <p>
                Mașina <strong>{carLabel}</strong> are o vânzare în curs
                {customerName ? (
                  <>
                    {' '}
                    cu <strong>{customerName}</strong>
                  </>
                ) : null}
                .
              </p>
              <p>
                Ca să o marchezi <strong>Vândută</strong>, trebuie să închizi vânzarea — marchează-o
                ca <strong>Livrată</strong> din pagina vânzării. Atunci sistemul actualizează
                automat și statusul mașinii, data livrării, clientul și emite documentele aferente.
              </p>
              <p className="text-xs text-muted-foreground">
                Această protecție previne ca raportările contabile să arate mașina ca vândută
                înainte ca livrarea să fie efectiv încheiată.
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
