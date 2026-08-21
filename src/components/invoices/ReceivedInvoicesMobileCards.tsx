import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { Download } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useCurrencyFormat } from '@/contexts/CurrencyContext';
import {
  MESSAGE_TYPE_LABELS,
  RECEIVED_STATUS_COLORS,
  RECEIVED_STATUS_LABELS,
  type ReceivedInvoice,
} from '@/hooks/useReceivedInvoices';
import { numeleFurnizorului } from '@/lib/efactura/furnizorulDePeFactura';
import { invoiceCurrency } from '@/lib/money';

interface ReceivedInvoicesMobileCardsProps {
  invoices: ReceivedInvoice[];
  isDownloadingId: string | undefined;
  onDownload: (invoice: ReceivedInvoice) => void;
}

/**
 * Card-per-message renderer for /facturi Primite on mobile + tablet
 * (`<lg`). Mirrors InvoicesMobileCards layout — header row carries the
 * supplier name AS ANAF SENT IT + message type, body shows the details +
 * ANAF date, footer shows the status pill + Download button.
 *
 * Numele furnizorului nu se mai împrumută din fişele de clienţi: o factură
 * primită e un act venit din afară şi rămâne cum a venit. Când emitentul e
 * şi client de-al dealerului, CUI-ul de dedesubt devine link către fişa lui.
 * Regula şi de ce: `lib/efactura/furnizorulDePeFactura`.
 */
export function ReceivedInvoicesMobileCards({
  invoices,
  isDownloadingId,
  onDownload,
}: ReceivedInvoicesMobileCardsProps) {
  const fmt = useCurrencyFormat();

  return (
    <div className="grid grid-cols-1 gap-3 lg:hidden">
      {invoices.map((inv) => (
        <Card key={inv.id} className="p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex-1 min-w-0 space-y-2">
              <div className="flex items-center gap-2 flex-wrap">
                <Badge variant="outline" className="text-[10px] uppercase tracking-wider">
                  {MESSAGE_TYPE_LABELS[inv.message_type] || inv.message_type}
                </Badge>
                {/* Numele vine DOAR de pe factura ANAF — vezi
                    `lib/efactura/furnizorulDePeFactura`. */}
                {(() => {
                  const furnizor = numeleFurnizorului(inv);
                  return (
                    <span
                      className={
                        furnizor.fel === 'nume'
                          ? 'text-sm font-medium truncate'
                          : furnizor.fel === 'cui'
                            ? 'text-sm font-mono truncate'
                            : 'text-sm text-muted-foreground truncate'
                      }
                    >
                      {furnizor.text}
                    </span>
                  );
                })()}
              </div>
              {inv.sender_cui && (
                <div className="text-xs font-mono">
                  {inv.matched_customer ? (
                    <Link
                      to={`/clienti/${inv.matched_customer.id}`}
                      className="text-primary hover:underline"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {inv.sender_cui}
                    </Link>
                  ) : (
                    <span className="text-muted-foreground">{inv.sender_cui}</span>
                  )}
                </div>
              )}
              {/* Numărul şi totalul facturii, citite din arhiva ANAF. Cât timp
                  n-a fost desfăcută, scrie „date lipsă" — nu „—": liniuţa
                  înseamnă „nu există", aici doar încă n-am aflat. */}
              <div className="text-xs text-muted-foreground truncate">
                {inv.invoice_number ? (
                  <>
                    <span className="font-medium text-foreground">{inv.invoice_number}</span>
                    {inv.total_with_vat != null && inv.currency && (
                      <span> · {fmt(inv.total_with_vat, invoiceCurrency(inv.currency))}</span>
                    )}
                  </>
                ) : (
                  <span className="italic" title={inv.import_error ?? undefined}>
                    date lipsă
                  </span>
                )}
              </div>
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-xs text-muted-foreground">
                  {inv.anaf_created_at
                    ? format(new Date(inv.anaf_created_at), 'dd MMM yyyy', { locale: ro })
                    : '—'}
                </span>
              </div>
              <div
                className={`inline-flex h-7 items-center justify-center rounded-md border px-2.5 py-1 text-xs font-medium ${RECEIVED_STATUS_COLORS[inv.status] || ''}`}
              >
                <span className="truncate">{RECEIVED_STATUS_LABELS[inv.status] || inv.status}</span>
              </div>
            </div>
            <div className="flex items-center shrink-0">
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                aria-label="Descarcă factura"
                title="Descarcă factura"
                disabled={isDownloadingId === inv.id}
                onClick={() => onDownload(inv)}
              >
                <Download className="h-3.5 w-3.5 text-muted-foreground" />
              </Button>
            </div>
          </div>
        </Card>
      ))}
    </div>
  );
}
