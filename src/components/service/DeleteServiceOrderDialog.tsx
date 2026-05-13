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
import {
  useServiceOrderDeleteBlockers,
  useServiceOrderDeleteImpact,
} from '@/hooks/useServiceOrderDelete';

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
  const { data: blockers, isLoading: isLoadingBlockers } =
    useServiceOrderDeleteBlockers(serviceOrderId);
  const { data: impact, isLoading: isLoadingImpact } =
    useServiceOrderDeleteImpact(serviceOrderId);

  const blocked = !!blockers && blockers.length > 0;
  const isLoading = isLoadingBlockers || isLoadingImpact;

  const cascadeItems: Array<{ label: string; count: number }> = impact
    ? [
        { label: 'lucrări', count: impact.cascade.items },
        { label: 'piese', count: impact.cascade.parts },
        { label: 'note', count: impact.cascade.notes },
        { label: 'fotografii', count: impact.cascade.photos },
        { label: 'documente', count: impact.cascade.documents },
        { label: 'intrări în jurnal activitate', count: impact.cascade.activity_entries },
      ].filter((it) => it.count > 0)
    : [];

  const unlinkItems: Array<{ label: string; count: number }> = impact
    ? [
        {
          label: 'incidente test drive (rămân în evidență, fără legătură)',
          count: impact.set_null.test_drive_incidents,
        },
      ].filter((it) => it.count > 0)
    : [];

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
            Șterge comanda{orderNumber ? ` ${orderNumber}` : ' de service'}
          </AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-3">
              <p>
                Această acțiune <strong>șterge definitiv</strong> comanda și toate datele asociate.
                Nu poate fi anulată.
              </p>

              {isLoading ? (
                <p className="text-sm text-muted-foreground">Se calculează impactul…</p>
              ) : (
                <>
                  {blocked ? (
                    <DeleteBlockersList
                      blockers={blockers}
                      heading="Nu poți șterge această comandă. Există:"
                      footer="Storno mai întâi facturile sau dezleagă-le de comandă."
                      parentLabel={orderNumber}
                    />
                  ) : null}

                  {cascadeItems.length > 0 ? (
                    <div className="space-y-1.5 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-left">
                      <p className="text-sm font-medium text-foreground">
                        {blocked ? 'În plus, se vor șterge automat:' : 'Vor fi șterse:'}
                      </p>
                      <ul className="space-y-0.5 text-sm">
                        {cascadeItems.map((it) => (
                          <li key={it.label} className="flex items-baseline gap-2">
                            <span className="font-medium tabular-nums">{it.count}</span>
                            <span>{it.label}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  {unlinkItems.length > 0 ? (
                    <div className="space-y-1.5 rounded-md border border-amber-300/40 bg-amber-50 p-3 text-left dark:border-amber-800/40 dark:bg-amber-950/30">
                      <p className="text-sm font-medium text-foreground">Vor fi dezlegate:</p>
                      <ul className="space-y-0.5 text-sm">
                        {unlinkItems.map((it) => (
                          <li key={it.label} className="flex items-baseline gap-2">
                            <span className="font-medium tabular-nums">{it.count}</span>
                            <span>{it.label}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  {!blocked && cascadeItems.length === 0 && unlinkItems.length === 0 ? (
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
            disabled={isDeleting || blocked || isLoading}
            onClick={(e) => {
              e.preventDefault();
              if (serviceOrderId && !blocked) onConfirm(serviceOrderId);
            }}
          >
            {isDeleting ? 'Se șterge...' : 'Șterge definitiv'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
