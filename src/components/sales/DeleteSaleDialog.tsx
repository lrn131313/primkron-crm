import { DeleteBlockersList } from '@/components/shared/DeleteBlockersList';
import { ImpactDeStergere } from '@/components/shared/ImpactDeStergere';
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
import { useFereastraDeStergere } from '@/hooks/useFereastraDeStergere';
import { useSaleDeleteBlockers, useSaleDeleteImpact } from '@/hooks/useSales';

interface DeleteSaleDialogProps {
  /** When non-null, dialog is open and impact for this sale is fetched. */
  saleId: string | null;
  onClose: () => void;
  onConfirm: (id: string) => void;
  isDeleting: boolean;
}

/** Shared confirmation dialog used by both `SalesIndex` (row action) and
 *  `SaleDetailPage` (Acțiuni → Șterge vânzare). Fetches the block-rules
 *  preview (`get_sale_delete_blockers`); if signed contract / invoices /
 *  payments exist, refuses with a clickable list (target=_blank).
 *  Otherwise renders the canonical "Vor fi șterse" cascade preview. */
export function DeleteSaleDialog({
  saleId,
  onClose,
  onConfirm,
  isDeleting,
}: DeleteSaleDialogProps) {
  const { data: blockersBruti, isLoading: isLoadingBlockers } = useSaleDeleteBlockers(saleId);
  const { data: impactBrut, isLoading: isLoadingImpact } = useSaleDeleteImpact(saleId);

  // Ce se DESENEAZĂ e înghețat cât timp fereastra dispare; ce se EXECUTĂ rămâne
  // pe ținta vie. Vezi `useFereastraDeStergere` pentru ce se vedea fără asta.
  const {
    blocaje: blockers,
    impact,
    seCalculeaza: isLoading,
    blocat: blocked,
    seInchide,
  } = useFereastraDeStergere(saleId, {
    blocaje: blockersBruti,
    impact: impactBrut,
    seCalculeaza: isLoadingBlockers || isLoadingImpact,
  });

  return (
    <AlertDialog
      open={!!saleId}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Șterge vânzarea</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-3">
              <p>
                Această acțiune <strong>șterge definitiv</strong> vânzarea și toate datele asociate.
                Nu poate fi anulată.
              </p>
              {isLoading ? (
                <p className="text-sm text-muted-foreground">Se calculează impactul…</p>
              ) : (
                <>
                  {blocked ? (
                    <DeleteBlockersList
                      felParinte="vanzare"
                      blockers={blockers}
                      heading="Nu poți șterge această vânzare. Există:"
                      footer="Șterge mai întâi aceste înregistrări."
                    />
                  ) : null}

                  <ImpactDeStergere impact={impact} blocat={blocked} />
                </>
              )}
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Anulează</AlertDialogCancel>
          <AlertDialogAction
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            disabled={seInchide || isDeleting || blocked || isLoading}
            onClick={(e) => {
              e.preventDefault();
              if (saleId && !blocked) onConfirm(saleId);
            }}
          >
            {isDeleting ? 'Se șterge...' : 'Șterge definitiv'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
