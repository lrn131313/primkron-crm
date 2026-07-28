import { useQuery } from '@tanstack/react-query';
import { formatDistanceToNow } from 'date-fns';
import { ro } from 'date-fns/locale';
import { HandCoins, ShoppingCart } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useCurrencyFormat } from '@/contexts/CurrencyContext';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { SALE_STATUS_DELIVERED } from '@/lib/sales/saleStatus';

/**
 * Data pe care o citeşte agentul sub numele clientului.
 *
 * Cardul se cheamă „Vânzări recente" şi e SORTAT după livrare, dar afişa
 * `created_at` — vechimea afacerii, nu a livrării. O maşină predată acum trei
 * zile dintr-o afacere deschisă în aprilie scria „3 luni în urmă", iar lista
 * ieşea aparent neordonată: rândurile scădeau după livrare şi săreau după
 * creare.
 *
 * `actual_delivery_date` e garantat de `fn_validate_delivery` (îl completează
 * singur la trecerea în `livrat`), dar rândurile livrate ÎNAINTE ca trigger-ul
 * să existe pot să nu-l aibă — de aceea căderea pe `created_at` e un caz real
 * de date, nu o ocolire a verificatorului de tipuri.
 */
function dataAfisata(sale: Pick<RecentSaleRow, 'actual_delivery_date' | 'created_at'>): string {
  return sale.actual_delivery_date ?? sale.created_at;
}

interface RecentSaleRow {
  id: string;
  sale_price: number;
  status: string;
  created_at: string;
  actual_delivery_date: string | null;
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

export function RecentSalesCard() {
  const navigate = useNavigate();
  const { dealershipId } = useAuth();
  const fmt = useCurrencyFormat();

  const { data: sales, isLoading } = useQuery({
    queryKey: ['dashboard-recent-sales', dealershipId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('sales')
        .select(
          `id, sale_price, status, created_at, actual_delivery_date,
           customer:customers!customer_id(first_name, last_name, company_name, customer_type),
           car:cars!car_id(make, model)`
        )
        .eq('dealership_id', dealershipId!)
        .is('deleted_at', null)
        // `livrat`, nu `delivered`: baza nu acceptă decât statusurile din
        // `sales_status_check`, deci filtrul englezesc nu se potrivea cu niciun
        // rând şi cardul era gol la orice dealer. Vezi lib/sales/saleStatus.ts.
        .eq('status', SALE_STATUS_DELIVERED)
        .order('actual_delivery_date', { ascending: false })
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
          <CardTitle className="flex items-center gap-2 text-sm">
            <HandCoins className="h-4 w-4 text-[#FF4500]" />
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
          <CardTitle className="flex items-center gap-2 text-sm">
            <HandCoins className="h-4 w-4 text-[#FF4500]" />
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
        <CardTitle className="flex items-center gap-2 text-sm">
          <HandCoins className="h-4 w-4 text-[#FF4500]" />
          Vânzări recente
        </CardTitle>
      </CardHeader>
      <CardContent className="flex-1 flex flex-col">
        <div className="space-y-2">
          {sales.slice(0, 5).map((sale) => {
            const go = () => navigate(`/vanzari/${sale.id}`);
            return (
              <div
                key={sale.id}
                role="button"
                tabIndex={0}
                onClick={go}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    go();
                  }
                }}
                className="flex items-center justify-between rounded-md p-2.5 cursor-pointer transition-all hover:ring-1 hover:ring-border bg-muted/50"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-medium truncate">
                    {getCustomerName(sale.customer)}
                  </p>
                  <p className="text-[11px] text-muted-foreground truncate">
                    {sale.car ? `${sale.car.make} ${sale.car.model}` : '—'}
                    {' · '}
                    {formatDistanceToNow(new Date(dataAfisata(sale)), {
                      addSuffix: true,
                      locale: ro,
                    })}
                  </p>
                </div>
                <span className="text-[13px] font-semibold text-emerald-600 dark:text-emerald-400 shrink-0 ml-3">
                  {fmt(sale.sale_price, 'EUR')}
                </span>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
