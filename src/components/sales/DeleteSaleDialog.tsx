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
import { useSaleDeleteImpact } from '@/hooks/useSales';

interface DeleteSaleDialogProps {
  /** When non-null, dialog is open and impact for this sale is fetched. */
  saleId: string | null;
  onClose: () => void;
  onConfirm: (id: string) => void;
  isDeleting: boolean;
}

/** Shared confirmation dialog used by both `SalesIndex` (row action) and
 *  `SaleDetailPage` (Acțiuni → Șterge vânzare). Fetches the impact preview
 *  via `useSaleDeleteImpact` and renders the canonical "Vor fi șterse"
 *  list, plus an amber notice for invoices that stay (ANAF retention). */
export function DeleteSaleDialog({
  saleId,
  onClose,
  onConfirm,
  isDeleting,
}: DeleteSaleDialogProps) {
  const { data: impact, isLoading: isLoadingImpact } = useSaleDeleteImpact(saleId);

  const items: Array<{ label: string; count: number }> = impact
    ? [
        { label: 'plăți', count: impact.payments },
        { label: 'note', count: impact.notes },
        { label: 'documente încărcate', count: impact.documents },
        { label: 'sarcini', count: impact.tasks },
        { label: 'log-uri comunicare', count: impact.communication_logs },
      ].filter((it) => it.count > 0)
    : [];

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
              {isLoadingImpact ? (
                <p className="text-sm text-muted-foreground">Se calculează impactul…</p>
              ) : items.length > 0 ? (
                <div className="space-y-1.5 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-left">
                  <p className="text-sm font-medium text-foreground">Vor fi șterse:</p>
                  <ul className="space-y-0.5 text-sm">
                    {items.map((it) => (
                      <li key={it.label} className="flex items-baseline gap-2">
                        <span className="tabular-nums w-4 text-right">{it.count}</span>
                        <span>{it.label}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Vânzarea nu are înregistrări asociate.
                </p>
              )}
              {impact && impact.invoices_unlinked > 0 && (
                <p className="rounded-md bg-amber-50 border border-amber-200 p-2.5 text-xs text-amber-900 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
                  <strong>Notă:</strong> {impact.invoices_unlinked}{' '}
                  {impact.invoices_unlinked === 1 ? 'factură va rămâne' : 'facturi vor rămâne'} în
                  evidență (deconectate de la vânzare) — păstrate pentru ANAF / contabilitate.
                </p>
              )}
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Anulează</AlertDialogCancel>
          <AlertDialogAction
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            disabled={isDeleting}
            onClick={(e) => {
              e.preventDefault();
              if (saleId) onConfirm(saleId);
            }}
          >
            {isDeleting ? 'Se șterge...' : 'Șterge definitiv'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
