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

interface SoldCascadeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  newStatus: string;
  contractCount: number;
  onConfirm: () => void;
}

const STATUS_LABELS: Record<string, string> = {
  available: 'Disponibil',
  reserved: 'Rezervat',
  in_transit: 'Pe drum',
  in_compliance: 'Conformizare',
  sold_pending: 'Vânzare în curs',
  sold: 'Vândut',
};

export function SoldCascadeDialog({
  open,
  onOpenChange,
  newStatus,
  contractCount,
  onConfirm,
}: SoldCascadeDialogProps) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Confirmare schimbare status</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-2">
              <p>
                Mașina este marcată ca <strong>vândută</strong>. Schimbarea statusului în{' '}
                <strong>{STATUS_LABELS[newStatus] || newStatus}</strong> va declanșa automat:
              </p>
              <ul className="list-disc list-inside text-sm space-y-1">
                {contractCount > 0 && (
                  <li>
                    {contractCount} contract{contractCount > 1 ? 'e' : ''} de vânzare vor fi anulate
                  </li>
                )}
                <li>Deal-urile câștigate vor reveni la &ldquo;Negociere&rdquo;</li>
                <li>
                  Clientul va reveni la statusul &ldquo;Activ&rdquo; (dacă nu are alte contracte
                  semnate)
                </li>
              </ul>
              <p className="font-medium pt-1">Ești sigur că vrei să continui?</p>
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Anulează</AlertDialogCancel>
          <AlertDialogAction
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            onClick={onConfirm}
          >
            Da, schimbă statusul
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
