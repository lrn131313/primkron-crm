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
import { useCarDeleteBlockers, useCarDeleteImpact } from '@/hooks/useCars';
import { useFereastraDeStergere } from '@/hooks/useFereastraDeStergere';

interface DeleteCarDialogProps {
  /** When non-null, dialog is open and impact for this car is fetched. */
  carId: string | null;
  /** Human-readable car label shown in the heading (e.g. "BMW X5 (2020)"). */
  carLabel?: string;
  onClose: () => void;
  onConfirm: (id: string) => void;
  isDeleting: boolean;
}

/** Confirmation dialog for hard-deleting a car. Fetches the block-rules
 *  preview (`get_car_delete_blockers`); if any first-class dependents
 *  (sales / contracts / test drives / service orders) exist, the dialog
 *  refuses with a clickable list (target=_blank). Otherwise renders the
 *  cascade-counts preview from `get_car_delete_impact`. */
export function DeleteCarDialog({
  carId,
  carLabel,
  onClose,
  onConfirm,
  isDeleting,
}: DeleteCarDialogProps) {
  // 🟥 Întrebările se dau ÎNTREGI, nu despachetate: aşa nu poate nicio fereastră
  // să uite starea „n-am primit răspuns". Vezi `useFereastraDeStergere`.
  const intrebareaBlocaje = useCarDeleteBlockers(carId);
  const intrebareaImpact = useCarDeleteImpact(carId);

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
  } = useFereastraDeStergere(carId, {
    blocaje: intrebareaBlocaje,
    impact: intrebareaImpact,
    eticheta: carLabel,
  });

  return (
    <AlertDialog
      open={!!carId}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Șterge mașina{eticheta ? ` — ${eticheta}` : ''}</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-3">
              <p>
                Această acțiune <strong>șterge definitiv</strong> mașina și datele asociate. Nu
                poate fi anulată.
              </p>

              {isLoading ? (
                <p className="text-sm text-muted-foreground">Se calculează impactul…</p>
              ) : faraRaspuns ? (
                <IntrebareaFaraRaspuns despre="această mașină" onReincearca={reintreaba} />
              ) : (
                <>
                  {blocked ? (
                    <DeleteBlockersList
                      felParinte="masina"
                      blockers={blockers}
                      heading="Nu poți șterge această mașină. Există:"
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
            disabled={seInchide || isDeleting || blocked || isLoading || faraRaspuns}
            onClick={(e) => {
              e.preventDefault();
              if (carId && !blocked && !faraRaspuns) onConfirm(carId);
            }}
          >
            {isDeleting ? 'Se șterge...' : 'Șterge definitiv'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
