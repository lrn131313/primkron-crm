import { isPast } from 'date-fns';
import { Calendar, Plus, Receipt } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useCurrencyFormat } from '@/contexts/CurrencyContext';
import { invoiceCurrency } from '@/lib/money';
import { cn, safeFormatDate } from '@/lib/utils';
import { EmptyTabState } from './SaleDetailFields';

export interface SaleRelatedInvoice {
  id: string;
  invoice_number: string | null;
  total_with_vat: number | null;
  /** `invoices.currency` — NOT NULL cu CHECK (RON|EUR). Moneda e pe rând. */
  currency: string;
  anaf_status: string | null;
  issue_date: string | null;
  due_date: string | null;
}

interface SaleInvoicesTabProps {
  saleId?: string;
  invoices: SaleRelatedInvoice[];
}

const ANAF_LABELS: Record<string, string> = {
  draft: 'Draft',
  xml_generated: 'XML generat',
  sent: 'Trimis',
  accepted: 'Acceptat',
  rejected: 'Respins',
  error: 'Eroare',
};

export function SaleInvoicesTab({ saleId, invoices }: SaleInvoicesTabProps) {
  const navigate = useNavigate();
  const fmt = useCurrencyFormat();

  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="flex items-center justify-between mb-4 h-8">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <Receipt className="h-4 w-4 text-primary" />
          Facturi
        </h3>
        <Button
          size="sm"
          className="h-8 text-sm"
          onClick={() => navigate(`/facturi/nou?saleId=${saleId}`)}
        >
          <Plus className="h-3.5 w-3.5 mr-1" />
          Emite factură
        </Button>
      </div>
      {invoices.length === 0 ? (
        <EmptyTabState icon={Receipt} message="Nicio factură pentru această vânzare." />
      ) : (
        <div className="space-y-2">
          {invoices.map((invoice) => {
            const isOverdue =
              invoice.due_date &&
              !['accepted'].includes(invoice.anaf_status || '') &&
              isPast(new Date(invoice.due_date));

            return (
              <button
                type="button"
                key={invoice.id}
                className="flex w-full items-center justify-between rounded-md border border-border/60 bg-muted/30 p-3 text-left transition-colors hover:bg-muted/50"
                onClick={() => navigate(`/facturi/${invoice.id}`)}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Receipt className="h-4 w-4 text-muted-foreground shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{invoice.invoice_number || '—'}</p>
                    <div
                      className={cn(
                        'flex items-center gap-1.5 mt-0.5 flex-wrap text-xs text-muted-foreground',
                        isOverdue && 'text-red-600'
                      )}
                    >
                      <span className="flex items-center gap-1">
                        <Calendar className="h-3 w-3" />
                        {safeFormatDate(invoice.issue_date, 'dd MMM yyyy')}
                      </span>
                      {invoice.due_date && (
                        <>
                          <span className="text-muted-foreground/40">•</span>
                          <span>Scadent: {safeFormatDate(invoice.due_date, 'dd MMM yyyy')}</span>
                        </>
                      )}
                      {isOverdue && (
                        <>
                          <span className="text-muted-foreground/40">•</span>
                          <span>Depășit</span>
                        </>
                      )}
                      <span className="text-muted-foreground/40">•</span>
                      <Badge variant="outline" className="text-[10px] py-0 px-1.5 h-4">
                        {ANAF_LABELS[invoice.anaf_status || ''] || invoice.anaf_status || 'Draft'}
                      </Badge>
                    </div>
                  </div>
                </div>
                <div className="shrink-0">
                  {/* Moneda e PE RÂND (invoices.currency): cele din vânzări sunt în euro. */}
                  <span className="text-sm font-medium">
                    {fmt(invoice.total_with_vat || 0, invoiceCurrency(invoice.currency))}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
