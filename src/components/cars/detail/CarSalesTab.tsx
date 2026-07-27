import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { ChevronRight, Plus, TrendingUp } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { FinancialBadge } from '@/components/sales/FinancialBadge';
import { SaleStatusBadge } from '@/components/sales/SaleStatusBadge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useCurrencyFormat } from '@/contexts/CurrencyContext';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';

interface CarSalesTabProps {
  carId: string;
  enabled?: boolean;
}

export function CarSalesTab({ carId, enabled = true }: CarSalesTabProps) {
  const navigate = useNavigate();
  const fmt = useCurrencyFormat();

  const {
    data: sales = [],
    isLoading,
    isError,
  } = useQuery({
    queryKey: queryKeys.carSales(carId),
    queryFn: async ({ signal }) => {
      const { data, error } = await supabase
        .from('sales')
        .select(
          'id, status, sale_price, remaining_amount, substatus, created_at, customer:customers!customer_id(first_name, last_name, company_name, customer_type)'
        )
        .eq('car_id', carId)
        .is('deleted_at', null)
        .abortSignal(signal)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data || [];
    },
    enabled: !!carId && enabled,
  });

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

  const getCustomerName = (
    customer: {
      first_name?: string | null;
      last_name?: string | null;
      company_name?: string | null;
      customer_type?: string | null;
    } | null
  ): string => {
    if (!customer) return '—';
    if (customer.customer_type === 'business') return customer.company_name || '—';
    return `${customer.first_name || ''} ${customer.last_name || ''}`.trim() || '—';
  };

  return (
    <div className="rounded-xl border border-border bg-card p-5">
      {/* Header */}
      <div className="flex items-center justify-between mb-4 h-8">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <TrendingUp className="h-4 w-4 text-primary" />
          Vânzări
        </h3>
        <Button size="xs" onClick={() => navigate(`/vanzari/nou?carId=${carId}`)}>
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
          Niciun deal pentru această mașină.
        </p>
      ) : (
        <div className="space-y-2">
          {sales.map((sale) => {
            const financial = getFinancialStatus(sale);
            const lost = isLost(sale.status);

            return (
              <div
                key={sale.id}
                className={`bg-muted/30 border border-border/60 hover:border-border hover:shadow-sm transition-all rounded-md p-3 cursor-pointer ${lost ? 'opacity-60' : ''}`}
                onClick={() => navigate(`/vanzari/${sale.id}`)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') navigate(`/vanzari/${sale.id}`);
                }}
                role="button"
                tabIndex={0}
              >
                {/* Line 1: Customer + Date */}
                <div className="flex items-center gap-2 mb-1.5">
                  <span className="text-sm font-medium">{getCustomerName(sale.customer)}</span>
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
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
