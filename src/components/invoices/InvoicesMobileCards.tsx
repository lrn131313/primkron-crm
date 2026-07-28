import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { Eye } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useCurrencyFormat } from '@/contexts/CurrencyContext';
import {
  getAnafStatusColor,
  getAnafStatusLabel,
  getInvoiceTypeLabel,
  type Invoice,
  type InvoiceMaybeStorno,
} from '@/hooks/useInvoices';
import { numarAfisat } from '@/lib/invoices/numarFactura';
import { invoiceCurrency } from '@/lib/money';
import { InvoiceActionsDropdown } from './InvoiceActionsDropdown';

interface InvoicesMobileCardsProps {
  invoices: InvoiceMaybeStorno[];
  onStorno: (invoice: Invoice) => void;
  onDelete: (invoice: Invoice) => void;
}

/**
 * Card-per-invoice renderer for /facturi Emise on mobile + tablet
 * (`<lg`). Mirrors CustomersMobileCards layout — a tap-area covering
 * the whole card navigates to detail, a sub-row carries the Eye +
 * 3-dot actions, and a colored ANAF status pill matches the desktop
 * table cell.
 */
export function InvoicesMobileCards({ invoices, onStorno, onDelete }: InvoicesMobileCardsProps) {
  const navigate = useNavigate();
  const fmt = useCurrencyFormat();

  return (
    <div className="grid grid-cols-1 gap-3 lg:hidden">
      {invoices.map((invoice) => (
        <Card key={invoice.id} className="p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex-1 min-w-0 space-y-2">
              <button
                type="button"
                className="font-medium text-sm truncate hover:underline text-left w-full"
                onClick={(e) => {
                  e.stopPropagation();
                  navigate(`/facturi/${invoice.id}`);
                }}
              >
                {numarAfisat(invoice.invoice_number)}
              </button>
              <div className="flex items-center gap-2 flex-wrap">
                <Badge variant="outline" className="text-[10px] uppercase tracking-wider">
                  {getInvoiceTypeLabel(invoice.invoice_type)}
                </Badge>
                <span className="text-xs text-muted-foreground truncate">
                  {invoice.customer_name || '—'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-xs text-muted-foreground">
                  {format(new Date(invoice.issue_date), 'dd MMM yyyy', { locale: ro })}
                </span>
                <span className="text-sm font-semibold tabular-nums">
                  {fmt(invoice.total_with_vat, invoiceCurrency(invoice.currency))}
                </span>
              </div>
              <div
                className={`inline-flex h-7 items-center justify-center rounded-md border px-2.5 py-1 text-xs font-medium ${getAnafStatusColor(invoice.anaf_status)}`}
              >
                <span className="truncate">{getAnafStatusLabel(invoice.anaf_status)}</span>
              </div>
            </div>
            <div
              className="flex items-center gap-0.5 shrink-0"
              onClick={(e) => e.stopPropagation()}
              onKeyDown={(e) => e.stopPropagation()}
            >
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                title="Detalii"
                aria-label="Detalii factură"
                onClick={() => navigate(`/facturi/${invoice.id}`)}
              >
                <Eye className="h-3.5 w-3.5 text-muted-foreground" />
              </Button>
              <InvoiceActionsDropdown
                invoice={invoice}
                onView={(inv) => navigate(`/facturi/${inv.id}`)}
                onStorno={onStorno}
                onDelete={onDelete}
              />
            </div>
          </div>
        </Card>
      ))}
    </div>
  );
}
