import { useQuery } from '@tanstack/react-query';
import { formatDistanceToNow, isValid, parseISO } from 'date-fns';
import { ro } from 'date-fns/locale';
import { Receipt, ShoppingCart } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';

interface RecentSale {
  id: string;
  contract_number: string;
  sale_price: number;
  payment_method: string | null;
  signed_date: string | null;
  customer: {
    first_name: string | null;
    last_name: string | null;
    company_name: string | null;
    customer_type: string;
  } | null;
  car: {
    make: string;
    model: string;
    stock_number: string;
  } | null;
}

const paymentLabels: Record<
  string,
  { label: string; variant: 'default' | 'secondary' | 'outline' }
> = {
  cash: { label: 'Cash', variant: 'default' },
  bank_transfer: { label: 'Transfer', variant: 'secondary' },
  financing: { label: 'Finanțare', variant: 'outline' },
  leasing: { label: 'Leasing', variant: 'outline' },
};

function getCustomerName(customer: RecentSale['customer']): string {
  if (!customer) return 'Client necunoscut';
  if (customer.customer_type === 'business' && customer.company_name) {
    return customer.company_name;
  }
  return [customer.first_name, customer.last_name].filter(Boolean).join(' ') || 'Client necunoscut';
}

export function RecentSalesCard() {
  const navigate = useNavigate();
  const { dealershipId } = useAuth();

  const { data: sales, isLoading } = useQuery({
    queryKey: ['recent-sales', dealershipId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('contracts')
        .select(
          `id, contract_number, sale_price, payment_method, signed_date,
           customer:customers(first_name, last_name, company_name, customer_type),
           car:cars(make, model, stock_number)`
        )
        .eq('dealership_id', dealershipId!)
        .in('document_type', ['cvcs', 'cvc_cadru'])
        .eq('status', 'signed')
        .not('signed_date', 'is', null)
        .order('signed_date', { ascending: false })
        .limit(8);

      if (error) throw error;
      return (data || []) as RecentSale[];
    },
    enabled: !!dealershipId,
    retry: 2,
  });

  if (isLoading) {
    return (
      <Card className="h-full flex flex-col">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Receipt className="h-5 w-5 text-[#FF4500]" />
            Vânzări Recente
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {[1, 2, 3, 4].map((i) => (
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
            <Receipt className="h-5 w-5 text-[#FF4500]" />
            Vânzări Recente
          </CardTitle>
        </CardHeader>
        <CardContent className="flex-1 flex flex-col items-center justify-center text-muted-foreground">
          <ShoppingCart className="h-10 w-10 mb-3" />
          <p className="text-sm">Nicio vânzare înregistrată</p>
        </CardContent>
      </Card>
    );
  }

  const formatCurrency = (amount: number) =>
    new Intl.NumberFormat('ro-RO', {
      style: 'currency',
      currency: 'RON',
      maximumFractionDigits: 0,
    }).format(amount);

  return (
    <Card className="h-full flex flex-col">
      <CardHeader className="shrink-0">
        <CardTitle className="flex items-center gap-2 text-base">
          <Receipt className="h-5 w-5 text-[#FF4500]" />
          Vânzări Recente
        </CardTitle>
      </CardHeader>
      <CardContent className="flex-1 overflow-hidden">
        <div className="space-y-3 h-full overflow-y-auto pr-1">
          {sales.map((sale) => {
            const payment = sale.payment_method
              ? paymentLabels[sale.payment_method] || {
                  label: sale.payment_method,
                  variant: 'outline' as const,
                }
              : null;

            return (
              <div
                key={sale.id}
                className="flex items-center justify-between rounded-md border p-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium truncate">{getCustomerName(sale.customer)}</p>
                  <p className="text-xs text-muted-foreground truncate">
                    {sale.car
                      ? `${sale.car.make} ${sale.car.model} — #${sale.car.stock_number}`
                      : sale.contract_number}
                  </p>
                  {sale.signed_date && isValid(parseISO(sale.signed_date)) && (
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {formatDistanceToNow(parseISO(sale.signed_date), {
                        addSuffix: true,
                        locale: ro,
                      })}
                    </p>
                  )}
                </div>
                <div className="flex flex-col items-end gap-1 shrink-0 ml-3">
                  <span className="text-sm font-semibold text-emerald-600 dark:text-emerald-400">
                    {formatCurrency(sale.sale_price)}
                  </span>
                  {payment && (
                    <Badge variant={payment.variant} className="rounded-md text-[10px]">
                      {payment.label}
                    </Badge>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        <div className="shrink-0 flex items-center justify-between border-t pt-3 mt-2 px-1">
          <button
            onClick={() => navigate('/documente')}
            className="text-xs text-muted-foreground hover:text-foreground transition-colors"
          >
            Toate vanzarile →
          </button>
          <button
            onClick={() => navigate('/reports')}
            className="text-xs text-muted-foreground hover:text-foreground transition-colors"
          >
            Rapoarte →
          </button>
        </div>
      </CardContent>
    </Card>
  );
}
