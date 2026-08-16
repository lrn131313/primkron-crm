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
import { useCarDeleteBlockers, useCarDeleteImpact } from '@/hooks/useCars';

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
  const { data: blockers, isLoading: isLoadingBlockers } = useCarDeleteBlockers(carId);
  const { data: impact, isLoading: isLoadingImpact } = useCarDeleteImpact(carId);

  const blocked = !!blockers && blockers.length > 0;
  const isLoading = isLoadingBlockers || isLoadingImpact;

  return (
    <AlertDialog
      open={!!carId}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Șterge mașina{carLabel ? ` — ${carLabel}` : ''}</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-3">
              <p>
                Această acțiune <strong>șterge definitiv</strong> mașina și datele asociate. Nu
                poate fi anulată.
              </p>

              {isLoading ? (
                <p className="text-sm text-muted-foreground">Se calculează impactul…</p>
              ) : (
                <>
                  {blocked ? (
                    <DeleteBlockersList
                      blockers={blockers}
                      heading="Nu poți șterge această mașină. Există:"
                      footer="Șterge mai întâi aceste înregistrări."
                      parentLabel={carLabel}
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
            disabled={isDeleting || blocked || isLoading}
            onClick={(e) => {
              e.preventDefault();
              if (carId && !blocked) onConfirm(carId);
            }}
          >
            {isDeleting ? 'Se șterge...' : 'Șterge definitiv'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
