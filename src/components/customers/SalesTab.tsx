import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { ChevronRight, Plus, TrendingUp } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { FinancialBadge } from '@/components/sales/FinancialBadge';
import { SaleStatusBadge } from '@/components/sales/SaleStatusBadge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useCurrencyFormat } from '@/contexts/CurrencyContext';
import { useCustomerSales } from '@/hooks/useCustomerSales';

interface SalesTabProps {
  customerId: string;
  enabled: boolean;
}

export function SalesTab({ customerId, enabled }: SalesTabProps) {
  const navigate = useNavigate();
  const fmt = useCurrencyFormat();

  // V-M10 — consume the shared hook so the customer-sales cache is hit once
  // per (customer, dealership) and writes from useSalesMutations invalidate
  // both this list and the Customer KPI in one go.
  const {
    data: salesData = [],
    isLoading,
    isError,
  } = useCustomerSales(enabled ? customerId : undefined);
  const sales = salesData as Array<{
    id: string;
    status: string;
    sale_price: number | null;
    remaining_amount: number | null;
    substatus: unknown;
    created_at: string;
    car: { make: string; model: string; year: number; vin: string | null } | null;
  }>;

  if (!enabled) return null;

  if (isError)
    return (
      <div className="rounded-xl border border-border bg-card p-5">
        <p className="text-sm text-muted-foreground">A apărut o eroare la încărcarea vânzărilor.</p>
      </div>
    );

  const count = sales.length;

  const getFinancialStatus = (sale: (typeof sales)[number]): string => {
    const substatus = sale.substatus as Record<string, string> | null;
    if (substatus?.financial) return substatus.financial;
    const remaining = sale.remaining_amount || 0;
    if (remaining === 0) return 'fully_paid';
    // sale_price > 0 and remaining < sale_price means partial
    const price = sale.sale_price || 0;
    if (remaining > 0 && remaining < price) return 'partial';
    return 'unpaid';
  };

  const isLost = (status: string) => ['lost', 'pierdut', 'cancelled', 'anulat'].includes(status);

  return (
    <div className="rounded-xl border border-border bg-card p-5">
      {/* Header */}
      <div className="flex items-center justify-between mb-4 h-8">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <TrendingUp className="h-4 w-4 text-primary" />
          Vânzări
        </h3>
        <Button size="xs" onClick={() => navigate(`/vanzari/nou?customerId=${customerId}`)}>
          <Plus className="h-3.5 w-3.5 mr-1" />
          Vânzare
        </Button>
      </div>

      {/* Content */}
      {isLoading ? (
        <div className="space-y-2">
          {[1, 2].map((i) => (
            <div key={i} className="rounded-md border border-border/60 p-3">
              <div className="flex items-center gap-2 mb-2">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-4 w-20" />
              </div>
              <div className="flex items-center gap-2">
                <Skeleton className="h-5 w-16" />
                <Skeleton className="h-5 w-16" />
                <div className="ml-auto">
                  <Skeleton className="h-4 w-16" />
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : count === 0 ? (
        <p className="text-sm text-muted-foreground py-4 text-center">
          Niciun deal pentru acest client.
        </p>
      ) : (
        <div className="space-y-2">
          {sales.map((sale) => {
            const financial = getFinancialStatus(sale);
            const lost = isLost(sale.status);

            return (
              <button
                type="button"
                key={sale.id}
                className={`w-full text-left border border-border/60 hover:border-border hover:shadow-sm transition-all rounded-md p-3 cursor-pointer bg-muted/30 ${lost ? 'opacity-60' : ''}`}
                onClick={() => navigate(`/vanzari/${sale.id}`)}
              >
                {/* Line 1: Car + VIN + Date */}
                <div className="flex items-center gap-2 mb-1.5">
                  {sale.car && (
                    <span className="text-sm font-medium">
                      {sale.car.make} {sale.car.model} {sale.car.year}
                    </span>
                  )}
                  {sale.car?.vin && (
                    <span className="text-xs text-muted-foreground font-mono">
                      VIN: {sale.car.vin.substring(0, 8)}...
                    </span>
                  )}
                  <span className="text-xs text-muted-foreground ml-auto">
                    {sale.created_at
                      ? format(new Date(sale.created_at), 'd MMM yyyy', {
                          locale: ro,
                        })
                      : ''}
                  </span>
                </div>

                {/* Line 2: Badges + Price + Arrow */}
                <div className="flex items-center gap-2">
                  <SaleStatusBadge status={sale.status} />
                  {!lost && <FinancialBadge financial={financial} />}
                  <div className="ml-auto flex items-center gap-2">
                    {!lost && (
                      <span className="text-sm font-semibold">
                        {fmt(sale.sale_price || 0, 'EUR')}
                      </span>
                    )}
                    <ChevronRight className="h-4 w-4 text-muted-foreground" />
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
