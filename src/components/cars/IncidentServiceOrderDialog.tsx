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

interface IncidentServiceOrderDialogProps {
  open: boolean;
  onConfirm: (finalizeServiceOrder: boolean) => void;
  onCancel: () => void;
}

export const IncidentServiceOrderDialog = ({
  open,
  onConfirm,
  onCancel,
}: IncidentServiceOrderDialogProps) => {
  return (
    <AlertDialog open={open} onOpenChange={(isOpen) => !isOpen && onCancel()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Service Order Activ din Incident</AlertDialogTitle>
          <AlertDialogDescription>
            Mașina are un service order activ generat dintr-un incident de test-drive. Vrei să
            finalizezi și service order-ul automat?
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={() => onConfirm(false)}>
            Nu, doar schimbă statusul
          </AlertDialogCancel>
          <AlertDialogAction onClick={() => onConfirm(true)}>Da, finalizează</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
