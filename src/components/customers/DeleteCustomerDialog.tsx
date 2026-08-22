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
import { useCustomerDeleteBlockers, useCustomerDeleteImpact } from '@/hooks/useCustomers';
import { useFereastraDeStergere } from '@/hooks/useFereastraDeStergere';

interface DeleteCustomerDialogProps {
  /** When non-null, dialog is open and impact for this customer is fetched. */
  customerId: string | null;
  /** Human-readable customer label shown in the heading. */
  customerLabel?: string;
  onClose: () => void;
  onConfirm: (id: string) => void;
  isDeleting: boolean;
}

/** Confirmation dialog for hard-deleting a customer. Fetches the block-rules
 *  preview (`get_customer_delete_blockers`); if any first-class dependents
 *  (sales / contracts / invoices ANAF / test drives) exist, refuses with a
 *  clickable list (target=_blank). Otherwise renders cascade counts from
 *  `get_customer_delete_impact`. */
export function DeleteCustomerDialog({
  customerId,
  customerLabel,
  onClose,
  onConfirm,
  isDeleting,
}: DeleteCustomerDialogProps) {
  const { data: blockersBruti, isLoading: isLoadingBlockers } =
    useCustomerDeleteBlockers(customerId);
  const { data: impactBrut, isLoading: isLoadingImpact } = useCustomerDeleteImpact(customerId);

  // Ce se DESENEAZĂ e înghețat cât timp fereastra dispare; ce se EXECUTĂ rămâne
  // pe ținta vie. Vezi `useFereastraDeStergere` pentru ce se vedea fără asta.
  const {
    blocaje: blockers,
    impact,
    seCalculeaza: isLoading,
    blocat: blocked,
    seInchide,
    eticheta,
  } = useFereastraDeStergere(customerId, {
    blocaje: blockersBruti,
    impact: impactBrut,
    seCalculeaza: isLoadingBlockers || isLoadingImpact,
    eticheta: customerLabel,
  });

  return (
    <AlertDialog
      open={!!customerId}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Șterge clientul{eticheta ? ` — ${eticheta}` : ''}</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-3">
              <p>
                Această acțiune <strong>șterge definitiv</strong> clientul și datele asociate. Nu
                poate fi anulată.
              </p>

              {isLoading ? (
                <p className="text-sm text-muted-foreground">Se calculează impactul…</p>
              ) : (
                <>
                  {blocked ? (
                    <DeleteBlockersList
                      felParinte="client"
                      blockers={blockers}
                      heading="Nu poți șterge acest client. Există:"
                      footer="Șterge mai întâi aceste înregistrări."
                      parentLabel={eticheta}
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
              if (customerId && !blocked) onConfirm(customerId);
            }}
          >
            {isDeleting ? 'Se șterge...' : 'Șterge definitiv'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
