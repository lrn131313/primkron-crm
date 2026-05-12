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
import { useCustomerDeleteBlockers, useCustomerDeleteImpact } from '@/hooks/useCustomers';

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
  const { data: blockers, isLoading: isLoadingBlockers } = useCustomerDeleteBlockers(customerId);
  const { data: impact, isLoading: isLoadingImpact } = useCustomerDeleteImpact(customerId);

  const blocked = !!blockers && blockers.length > 0;
  const isLoading = isLoadingBlockers || isLoadingImpact;

  const cascadeItems: Array<{ label: string; count: number }> = impact
    ? [
        { label: 'documente', count: impact.documents },
        { label: 'note', count: impact.notes },
        { label: 'log-uri comunicare', count: impact.communication_logs },
        { label: 'rezervări', count: impact.reservations },
      ].filter((it) => it.count > 0)
    : [];

  const unlinkItems: Array<{ label: string; count: number }> = impact
    ? [{ label: 'intrări activitate', count: impact.activity_entries }].filter((it) => it.count > 0)
    : [];

  return (
    <AlertDialog
      open={!!customerId}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            Șterge clientul{customerLabel ? ` — ${customerLabel}` : ''}
          </AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-3">
              <p>
                Această acțiune <strong>șterge definitiv</strong> clientul și datele asociate. Nu
                poate fi anulată.
              </p>

              {isLoading ? (
                <p className="text-sm text-muted-foreground">Se calculează impactul…</p>
              ) : blocked ? (
                <DeleteBlockersList
                  blockers={blockers}
                  heading="Nu poți șterge acest client. Există:"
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
                      Clientul nu are date asociate (documente, note, log-uri etc.).
                    </p>
                  )}

                  {unlinkItems.length > 0 && (
                    <div className="space-y-1.5 rounded-md border border-amber-200 bg-amber-50 p-3 text-left dark:border-amber-700 dark:bg-amber-950/50">
                      <p className="text-sm font-medium text-amber-900 dark:text-amber-200">
                        Rămân în evidență, fără legătură la client:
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
