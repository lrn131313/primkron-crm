import { useQuery } from '@tanstack/react-query';
import { formatDistanceToNow } from 'date-fns';
import { ro } from 'date-fns/locale';
import { HandCoins, ShoppingCart } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { SaleStatusBadge } from '@/components/sales/SaleStatusBadge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';

interface RecentSaleRow {
  id: string;
  sale_price: number;
  status: string;
  created_at: string;
  customer: {
    first_name: string | null;
    last_name: string | null;
    company_name: string | null;
    customer_type: string;
  } | null;
  car: {
    make: string;
    model: string;
  } | null;
}

function getCustomerName(customer: RecentSaleRow['customer']): string {
  if (!customer) return 'Client necunoscut';
  if (customer.customer_type === 'business' && customer.company_name) {
    return customer.company_name;
  }
  return [customer.first_name, customer.last_name].filter(Boolean).join(' ') || 'Client necunoscut';
}

const formatCurrency = (amount: number) =>
  new Intl.NumberFormat('ro-RO', {
    style: 'currency',
    currency: 'RON',
    maximumFractionDigits: 0,
  }).format(amount);

export function RecentSalesCard() {
  const navigate = useNavigate();
  const { dealershipId } = useAuth();

  const { data: sales, isLoading } = useQuery({
    queryKey: ['dashboard-recent-sales', dealershipId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('sales')
        .select(
          `id, sale_price, status, created_at,
           customer:customers!customer_id(first_name, last_name, company_name, customer_type),
           car:cars!car_id(make, model)`
        )
        .eq('dealership_id', dealershipId!)
        .neq('status', 'cancelled')
        .order('created_at', { ascending: false })
        .limit(5);

      if (error) throw error;
      return (data || []) as RecentSaleRow[];
    },
    enabled: !!dealershipId,
    retry: 2,
  });

  if (isLoading) {
    return (
      <Card className="h-full flex flex-col">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <HandCoins className="h-5 w-5 text-[#FF4500]" />
            Vânzări recente
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {[1, 2, 3, 4, 5].map((i) => (
              <Skeleton key={i} className="h-14 w-full" />
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!sales?.length) {
    return (
      <Card className="h-full flex flex-col">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <HandCoins className="h-5 w-5 text-[#FF4500]" />
            Vânzări recente
          </CardTitle>
        </CardHeader>
        <CardContent className="flex-1 flex flex-col items-center justify-center text-muted-foreground">
          <ShoppingCart className="h-10 w-10 mb-3" />
          <p className="text-sm">Nicio vânzare înregistrată</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="h-full flex flex-col">
      <CardHeader className="shrink-0">
        <CardTitle className="flex items-center gap-2 text-base">
          <HandCoins className="h-5 w-5 text-[#FF4500]" />
          Vânzări recente
        </CardTitle>
      </CardHeader>
      <CardContent className="flex-1 overflow-hidden">
        <div className="space-y-3 h-full overflow-y-auto pr-1">
          {sales.map((sale) => (
            <div key={sale.id} className="flex items-center justify-between rounded-md border p-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium truncate">{getCustomerName(sale.customer)}</p>
                <p className="text-xs text-muted-foreground truncate">
                  {sale.car ? `${sale.car.make} ${sale.car.model}` : '—'}
                </p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {formatDistanceToNow(new Date(sale.created_at), {
                    addSuffix: true,
                    locale: ro,
                  })}
                </p>
              </div>
              <div className="flex flex-col items-end gap-1 shrink-0 ml-3">
                <span className="text-sm font-semibold text-emerald-600 dark:text-emerald-400">
                  {formatCurrency(sale.sale_price)}
                </span>
                <SaleStatusBadge status={sale.status} className="text-[10px]" />
              </div>
            </div>
          ))}
        </div>
        <div className="shrink-0 border-t pt-3 mt-2 px-1">
          <Button
            variant="link"
            size="sm"
            className="text-xs text-muted-foreground hover:text-foreground p-0 h-auto"
            onClick={() => navigate('/sales')}
          >
            Vezi toate &rarr;
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
