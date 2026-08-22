import { DeleteBlockersList } from '@/components/shared/DeleteBlockersList';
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
import { useInvoiceDeleteBlockers, useInvoiceDeleteImpact } from '@/hooks/useInvoices';

interface DeleteInvoiceDialogProps {
  /** When non-null, dialog is open and impact for this invoice is fetched. */
  invoiceId: string | null;
  /** Human-readable invoice label shown in the heading (e.g. "DRAFT-1234"). */
  invoiceLabel?: string;
  onClose: () => void;
  onConfirm: (id: string) => void;
  isDeleting: boolean;
}

/** Confirmation dialog for hard-deleting an invoice. Fetches the block-rules
 *  preview (`get_invoice_delete_blockers`); invoices that took a number from a
 *  fiscal series, ANAF-sent / accepted invoices and invoices with storno children
 *  refuse with a clickable list. Otherwise renders the cascade-counts preview
 *  from `get_invoice_delete_impact`. */
export function DeleteInvoiceDialog({
  invoiceId,
  invoiceLabel,
  onClose,
  onConfirm,
  isDeleting,
}: DeleteInvoiceDialogProps) {
  // 🟥 Întrebările se dau ÎNTREGI — vezi `useFereastraDeStergere`.
  const intrebareaBlocaje = useInvoiceDeleteBlockers(invoiceId);
  const intrebareaImpact = useInvoiceDeleteImpact(invoiceId);

  // Ce se DESENEAZĂ e înghețat cât timp fereastra dispare; ce se EXECUTĂ rămâne
  // pe ținta vie. Vezi `useFereastraDeStergere` pentru ce se vedea fără asta.
  const {
    blocaje: blockers,
    impact,
    seCalculeaza: isLoading,
    blocat: blocked,
    faraRaspuns,
    reintreaba,
    tintaAratata,
    seInchide,
    eticheta,
  } = useFereastraDeStergere(invoiceId, {
    blocaje: intrebareaBlocaje,
    impact: intrebareaImpact,
    eticheta: invoiceLabel,
  });

  // 🟥 Blocajul poate fi FACTURA ÎNSĂȘI — a luat un număr din seria fiscală sau
  // a plecat la ANAF. Atunci „Șterge mai întâi aceste înregistrări" e un sfat
  // imposibil de urmat: nu poți șterge întâi lucrul pe care încerci să-l ștergi.
  //
  // Comparația se face cu ținta ÎNGHEȚATĂ: cu `invoiceId` deja gol, `b.id === null`
  // ar da „nu", iar titlul s-ar răsturna din „nu se poate șterge" în „Șterge
  // factura" chiar în timp ce fereastra dispare.
  const blocatDeElInsusi = !!blockers?.some((b) => b.id === tintaAratata);

  const cascadeItems: Array<{ label: string; count: number }> = impact
    ? [
        { label: 'linii factură', count: impact.lines },
        { label: 'note', count: impact.notes },
      ].filter((it) => it.count > 0)
    : [];

  return (
    <AlertDialog
      open={!!invoiceId}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {blocatDeElInsusi
              ? `Factura ${eticheta ?? ''} nu se poate șterge`.trim()
              : `Șterge factura${eticheta ? ` — ${eticheta}` : ''}`}
          </AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-3">
              {blocked || faraRaspuns ? null : (
                <p>
                  Această acțiune <strong>șterge definitiv</strong> factura și liniile asociate. Nu
                  poate fi anulată.
                </p>
              )}

              {isLoading ? (
                <p className="text-sm text-muted-foreground">Se calculează impactul…</p>
              ) : faraRaspuns ? (
                <IntrebareaFaraRaspuns despre="această factură" onReincearca={reintreaba} />
              ) : (
                <>
                  {blocked ? (
                    <DeleteBlockersList
                      felParinte="factura"
                      blockers={blockers as never}
                      heading={
                        blocatDeElInsusi
                          ? 'Factura asta nu se mai poate șterge:'
                          : 'Nu poți șterge această factură. Există:'
                      }
                      footer={
                        blocatDeElInsusi
                          ? 'O factură care a intrat în evidență se corectează, nu se șterge: o anulezi (rămâne cu numărul ei) sau emiți un storno.'
                          : 'Șterge mai întâi aceste înregistrări.'
                      }
                      parentLabel={eticheta}
                    />
                  ) : null}

                  {/* Când blocajul e factura însăși, ștergerea nu se poate
                      întâmpla niciodată — o listă „vor fi șterse" ar promite
                      ceva ce nu urmează. */}
                  {cascadeItems.length > 0 && !blocatDeElInsusi ? (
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
                </>
              )}
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{blocatDeElInsusi ? 'Închide' : 'Anulează'}</AlertDialogCancel>
          {/* Un buton roșu stins, sub un text care spune „nu se poate", e doar
              zgomot: nu se va aprinde niciodată. Când blocajul e factura însăși,
              nu se mai arată deloc. */}
          {blocatDeElInsusi ? null : (
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={seInchide || isDeleting || blocked || isLoading || faraRaspuns}
              onClick={(e) => {
                e.preventDefault();
                if (invoiceId && !blocked && !faraRaspuns) onConfirm(invoiceId);
              }}
            >
              {isDeleting ? 'Se șterge...' : 'Șterge definitiv'}
            </AlertDialogAction>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
