import { ChevronRight, Plus, Receipt } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { ro } from 'date-fns/locale';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { supabase } from '@/integrations/supabase/client';

interface CarInvoicesTabProps {
  carId: string;
}

const INVOICE_TYPE_LABELS: Record<string, string> = {
  standard: 'Factură finală',
  advance: 'Factură avans',
  storno: 'Storno',
  proforma: 'Proformă',
};

const ANAF_STATUS_STYLES: Record<string, { label: string; color: string }> = {
  draft: {
    label: 'Draft',
    color:
      'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-950 dark:text-slate-400 dark:border-slate-700',
  },
  xml_generated: {
    label: 'XML generat',
    color:
      'bg-blue-100 text-blue-600 border-blue-200 dark:bg-blue-950 dark:text-blue-400 dark:border-blue-800',
  },
  sent: {
    label: 'Trimis ANAF',
    color:
      'bg-amber-100 text-amber-600 border-amber-200 dark:bg-amber-950 dark:text-amber-400 dark:border-amber-800',
  },
  accepted: {
    label: 'ANAF ✓',
    color:
      'bg-green-100 text-green-600 border-green-200 dark:bg-green-950 dark:text-green-400 dark:border-green-800',
  },
  rejected: {
    label: 'Respins',
    color:
      'bg-red-100 text-red-600 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800',
  },
  error: {
    label: 'Eroare',
    color:
      'bg-red-100 text-red-600 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800',
  },
};

const formatCurrency = (amount: number, currency = 'RON') =>
  new Intl.NumberFormat('ro-RO', {
    style: 'currency',
    currency,
    minimumFractionDigits: 0,
  }).format(amount);

export function CarInvoicesTab({ carId }: CarInvoicesTabProps) {
  const navigate = useNavigate();
  const {
    data: invoices = [],
    isLoading,
    isError,
  } = useQuery({
    queryKey: ['car-invoices', carId],
    queryFn: async () => {
      // Invoices linked to sales that reference this car
      const { data, error } = await supabase
        .from('invoices')
        .select(
          'id, invoice_number, invoice_type, anaf_status, issue_date, total_with_vat, currency, customer_name, sale_id, sale:sales!sale_id(car_id)'
        )
        .not('sale_id', 'is', null)
        .is('deleted_at', null)
        .order('issue_date', { ascending: false });
      if (error) throw error;
      // Filter to invoices where sale.car_id matches
      return (data || []).filter(
        (inv) => inv.sale && (inv.sale as { car_id: string | null }).car_id === carId
      );
    },
    enabled: !!carId,
  });

  if (isError)
    return (
      <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
        <p className="text-sm text-muted-foreground">A apărut o eroare la încărcarea facturilor.</p>
      </div>
    );

  const count = invoices.length;

  return (
    <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <Receipt className="h-4 w-4 text-primary" />
          Facturi
        </h3>
        <Button
          variant="outline"
          size="sm"
          className="h-8 text-sm"
          onClick={() => navigate(`/facturi/nou?carId=${carId}`)}
        >
          <Plus className="h-3.5 w-3.5 mr-1" />
          Emite factură
        </Button>
      </div>

      {/* Content */}
      {isLoading ? (
        <div className="space-y-3">
          {[1, 2].map((i) => (
            <div key={i} className="rounded-md border border-border/60 p-3">
              <div className="flex items-center gap-2 mb-2">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-4 w-20" />
              </div>
              <div className="flex items-center gap-2">
                <Skeleton className="h-5 w-16" />
                <Skeleton className="h-5 w-16" />
                <div className="ml-auto">
                  <Skeleton className="h-4 w-20" />
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : count === 0 ? (
        <p className="text-sm text-muted-foreground py-4 text-center">
          Nicio factură pentru această mașină.
        </p>
      ) : (
        <div className="space-y-2">
          {invoices.map((inv) => {
            const anafInfo = ANAF_STATUS_STYLES[inv.anaf_status] || ANAF_STATUS_STYLES.draft;
            const typeLabel = INVOICE_TYPE_LABELS[inv.invoice_type] || inv.invoice_type;

            return (
              <div
                key={inv.id}
                className="border border-border/60 hover:border-border hover:shadow-sm transition-all rounded-md p-3 cursor-pointer"
                onClick={() => navigate(`/facturi/${inv.id}`)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') navigate(`/facturi/${inv.id}`);
                }}
                role="button"
                tabIndex={0}
              >
                {/* Line 1: Invoice number + type + customer name */}
                <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                  <span className="text-sm font-medium font-mono">{inv.invoice_number || '—'}</span>
                  <span className="text-xs text-muted-foreground">{typeLabel}</span>
                  {inv.customer_name && (
                    <span className="text-xs text-muted-foreground">· {inv.customer_name}</span>
                  )}
                </div>

                {/* Line 2: Sale link + date + ANAF badge + amount + arrow */}
                <div className="flex items-center gap-2 flex-wrap">
                  {inv.sale_id && (
                    <button
                      type="button"
                      className="text-xs text-primary hover:underline"
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate(`/vanzari/${inv.sale_id}`);
                      }}
                    >
                      Vânzare
                    </button>
                  )}
                  <span className="text-xs text-muted-foreground">
                    {inv.issue_date
                      ? format(new Date(inv.issue_date), 'd MMM yyyy', { locale: ro })
                      : ''}
                  </span>
                  <span
                    className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[11px] font-medium ${anafInfo.color}`}
                  >
                    {anafInfo.label}
                  </span>
                  <div className="ml-auto flex items-center gap-2">
                    <span className="text-sm font-semibold">
                      {formatCurrency(inv.total_with_vat || 0, inv.currency || 'RON')}
                    </span>
                    <ChevronRight className="h-4 w-4 text-muted-foreground" />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
