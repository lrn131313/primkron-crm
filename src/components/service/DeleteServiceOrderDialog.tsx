import { DeleteBlockersList } from '@/components/shared/DeleteBlockersList';
import { ImpactDeStergere } from '@/components/shared/ImpactDeStergere';
import { IntrebareaFaraRaspuns } from '@/components/shared/IntrebareaFaraRaspuns';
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
import {
  useServiceOrderDeleteBlockers,
  useServiceOrderDeleteImpact,
} from '@/hooks/useServiceOrderDelete';
import { randuriDeImpact } from '@/lib/stergere/impactDeStergere';

interface DeleteServiceOrderDialogProps {
  /** Service order id. When non-null, dialog is open. */
  serviceOrderId: string | null;
  /** Order number for the dialog title (e.g. "SR-2026-0017"). */
  orderNumber?: string;
  onClose: () => void;
  onConfirm: (id: string) => void;
  isDeleting: boolean;
}

/** Confirmation dialog for hard-deleting a service order.
 *  - Fetches blocker list (linked invoices) via `useServiceOrderDeleteBlockers`
 *    and refuses with a clickable list (target=_blank) if any exist.
 *  - Otherwise renders the cascade preview via `useServiceOrderDeleteImpact`.
 */
export function DeleteServiceOrderDialog({
  serviceOrderId,
  orderNumber,
  onClose,
  onConfirm,
  isDeleting,
}: DeleteServiceOrderDialogProps) {
  // 🟥 Întrebările se dau ÎNTREGI — vezi `useFereastraDeStergere`.
  const intrebareaBlocaje = useServiceOrderDeleteBlockers(serviceOrderId);
  const intrebareaImpact = useServiceOrderDeleteImpact(serviceOrderId);

  // Ce se DESENEAZĂ e înghețat cât timp fereastra dispare; ce se EXECUTĂ rămâne
  // pe ținta vie. Vezi `useFereastraDeStergere` pentru ce se vedea fără asta.
  const {
    blocaje: blockers,
    impact,
    seCalculeaza: isLoading,
    blocat: blocked,
    faraRaspuns,
    reintreaba,
    seInchide,
    eticheta,
  } = useFereastraDeStergere(serviceOrderId, {
    blocaje: intrebareaBlocaje,
    impact: intrebareaImpact,
    eticheta: orderNumber,
  });

  const { seSterg, pierdLegatura } = randuriDeImpact(impact);
  const areImpact = seSterg.length > 0 || pierdLegatura.length > 0;

  return (
    <AlertDialog
      open={!!serviceOrderId}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            Șterge comanda{eticheta ? ` ${eticheta}` : ' de service'}
          </AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-3">
              <p>
                Această acțiune <strong>șterge definitiv</strong> comanda și toate datele asociate.
                Nu poate fi anulată.
              </p>

              {isLoading ? (
                <p className="text-sm text-muted-foreground">Se calculează impactul…</p>
              ) : faraRaspuns ? (
                <IntrebareaFaraRaspuns despre="această comandă" onReincearca={reintreaba} />
              ) : (
                <>
                  {blocked ? (
                    <DeleteBlockersList
                      felParinte="comanda_service"
                      blockers={blockers}
                      heading="Nu poți șterge această comandă. Există:"
                      footer="Storno mai întâi facturile sau dezleagă-le de comandă."
                      parentLabel={eticheta}
                    />
                  ) : null}

                  <ImpactDeStergere impact={impact} blocat={blocked} />

                  {!blocked && areImpact === false ? (
                    <p className="text-sm text-muted-foreground">
                      Comanda nu are date asociate. Va fi ștearsă imediat.
                    </p>
                  ) : null}
                </>
              )}
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Anulează</AlertDialogCancel>
          <AlertDialogAction
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            disabled={seInchide || isDeleting || blocked || isLoading || faraRaspuns}
            onClick={(e) => {
              e.preventDefault();
              if (serviceOrderId && !blocked && !faraRaspuns) onConfirm(serviceOrderId);
            }}
          >
            {isDeleting ? 'Se șterge...' : 'Șterge definitiv'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
