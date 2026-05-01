import { isPast } from 'date-fns';
import { Plus, Receipt } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useCurrencyFormat } from '@/contexts/CurrencyContext';
import { cn, safeFormatDate } from '@/lib/utils';
import { EmptyTabState } from './SaleDetailFields';

export interface SaleRelatedInvoice {
  id: string;
  invoice_number: string | null;
  total_with_vat: number | null;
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
          Facturi ({invoices.length})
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
                    <p className={cn('text-xs text-muted-foreground', isOverdue && 'text-red-600')}>
                      {safeFormatDate(invoice.issue_date, 'dd MMM yyyy')}
                      {invoice.due_date &&
                        ` · Scadent: ${safeFormatDate(invoice.due_date, 'dd MMM yyyy')}`}
                      {isOverdue && ' · Depășit'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-sm font-medium">{fmt(invoice.total_with_vat || 0)}</span>
                  <Badge variant="outline" className="text-xs">
                    {ANAF_LABELS[invoice.anaf_status || ''] || invoice.anaf_status || 'Draft'}
                  </Badge>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
