import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { Download } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  MESSAGE_TYPE_LABELS,
  RECEIVED_STATUS_COLORS,
  RECEIVED_STATUS_LABELS,
  type ReceivedInvoice,
} from '@/hooks/useReceivedInvoices';

interface ReceivedInvoicesMobileCardsProps {
  invoices: ReceivedInvoice[];
  isDownloadingId: string | undefined;
  onDownload: (invoice: ReceivedInvoice) => void;
}

/**
 * Card-per-message renderer for /facturi Primite on mobile + tablet
 * (`<lg`). Mirrors InvoicesMobileCards layout — header row carries
 * the supplier (linked when matched) + message type, body shows the
 * details + ANAF date, footer shows the status pill + Download button.
 */
export function ReceivedInvoicesMobileCards({
  invoices,
  isDownloadingId,
  onDownload,
}: ReceivedInvoicesMobileCardsProps) {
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
                {inv.matched_customer ? (
                  <Link
                    to={`/clienti/${inv.matched_customer.id}`}
                    className="text-sm font-medium text-primary hover:underline truncate"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {inv.matched_customer.name}
                  </Link>
                ) : (
                  <span className="text-sm font-mono">{inv.sender_cui || '—'}</span>
                )}
              </div>
              {inv.matched_customer && inv.sender_cui && (
                <div className="text-xs text-muted-foreground font-mono">{inv.sender_cui}</div>
              )}
              <div className="text-xs text-muted-foreground truncate">
                {inv.message_details || inv.invoice_number || '—'}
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
