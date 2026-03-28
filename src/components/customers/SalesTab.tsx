import { ChevronRight, Plus, TrendingUp } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { ro } from 'date-fns/locale';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { FinancialBadge, SaleStatusBadge } from '@/components/sales/SaleStatusBadge';
import { supabase } from '@/integrations/supabase/client';

interface SalesTabProps {
  customerId: string;
  enabled: boolean;
}

export function SalesTab({ customerId, enabled }: SalesTabProps) {
  const navigate = useNavigate();

  const {
    data: sales = [],
    isLoading,
    isError,
  } = useQuery({
    queryKey: ['customer-sales', customerId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('sales')
        .select(
          'id, status, sale_price, remaining_amount, substatus, created_at, car:cars!car_id(make, model, year, vin)'
        )
        .eq('customer_id', customerId)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data || [];
    },
    enabled: !!customerId && enabled,
  });

  if (!enabled) return null;

  if (isError)
    return (
      <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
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

  const formatEur = (amount: number) =>
    new Intl.NumberFormat('ro-RO', {
      style: 'currency',
      currency: 'EUR',
      minimumFractionDigits: 0,
    }).format(amount);

  const isLost = (status: string) => ['lost', 'pierdut', 'cancelled', 'anulat'].includes(status);

  return (
    <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <TrendingUp className="h-4 w-4 text-primary" />
          Vânzări
          {count > 0 && (
            <span className="min-w-[18px] h-[18px] flex items-center justify-center rounded-full bg-primary text-primary-foreground text-[11px] font-medium px-1.5">
              {count}
            </span>
          )}
        </h3>
        <Button
          variant="outline"
          size="xs"
          onClick={() => navigate(`/sales/new?customerId=${customerId}`)}
        >
          <Plus className="h-3.5 w-3.5 mr-1" />
          Deal nou
        </Button>
      </div>

      {/* Content */}
      {isLoading ? (
        <div className="space-y-3">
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
              <div
                key={sale.id}
                className={`border border-border/60 hover:border-border hover:shadow-sm transition-all rounded-md p-3 cursor-pointer ${lost ? 'opacity-60' : ''}`}
                onClick={() => navigate(`/sales/${sale.id}`)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') navigate(`/sales/${sale.id}`);
                }}
                role="button"
                tabIndex={0}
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
                        {formatEur(sale.sale_price || 0)}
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
