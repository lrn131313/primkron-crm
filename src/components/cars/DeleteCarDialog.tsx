import { DeleteBlockersList } from '@/components/shared/DeleteBlockersList';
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

  const cascadeItems: Array<{ label: string; count: number }> = impact
    ? [
        { label: 'documente', count: impact.documents },
        { label: 'note', count: impact.notes },
        { label: 'imagini', count: impact.images },
        { label: 'rezervări active', count: impact.reservations },
        { label: 'rezervări trecute', count: impact.past_reservations },
        { label: 'istoricuri preț', count: impact.price_history },
        { label: 'partajări', count: impact.shares },
      ].filter((it) => it.count > 0)
    : [];

  const unlinkItems: Array<{ label: string; count: number }> = impact
    ? [
        { label: 'contracte', count: impact.contracts_unlinked },
        { label: 'sarcini', count: impact.tasks_unlinked },
        { label: 'test drives', count: impact.test_drives_unlinked },
        { label: 'oportunități pipeline', count: impact.pipeline_unlinked },
        {
          label: impact.trade_in_unlinked === 1 ? 'vânzare cu trade-in' : 'vânzări cu trade-in',
          count: impact.trade_in_unlinked,
        },
        { label: 'incidente test drive', count: impact.incidents_unlinked },
        { label: 'intrări activitate', count: impact.activity_entries },
      ].filter((it) => it.count > 0)
    : [];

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
              ) : blocked ? (
                <DeleteBlockersList
                  blockers={blockers}
                  heading="Nu poți șterge această mașină. Există:"
                  footer="Șterge mai întâi aceste înregistrări."
                />
              ) : (
                <>
                  {cascadeItems.length > 0 ? (
                    <div className="space-y-1.5 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-left">
                      <p className="text-sm font-medium text-foreground">Vor fi șterse:</p>
                      <ul className="space-y-0.5 text-sm">
                        {cascadeItems.map((it) => (
                          <li key={it.label} className="flex items-baseline gap-2">
                            <span className="tabular-nums w-6 text-right">{it.count}</span>
                            <span>{it.label}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      Mașina nu are date asociate (documente, note, imagini etc.).
                    </p>
                  )}

                  {unlinkItems.length > 0 && (
                    <div className="space-y-1.5 rounded-md border border-amber-200 bg-amber-50 p-3 text-left dark:border-amber-700 dark:bg-amber-950/50">
                      <p className="text-sm font-medium text-amber-900 dark:text-amber-200">
                        Rămân în evidență, fără legătură la mașină:
                      </p>
                      <ul className="space-y-0.5 text-sm text-amber-900 dark:text-amber-300">
                        {unlinkItems.map((it) => (
                          <li key={it.label} className="flex items-baseline gap-2">
                            <span className="tabular-nums w-6 text-right">{it.count}</span>
                            <span>{it.label}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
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
