import { useQuery } from '@tanstack/react-query';
import { Banknote, CalendarClock, CheckCircle, Wrench } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';
import { formatPrice } from '@/lib/currency';

export const ServiceKPICards = () => {
  const { dealershipId } = useAuth();

  const { data: counts } = useQuery({
    queryKey: [...queryKeys.serviceOrders, 'kpi-counts', dealershipId],
    staleTime: 5 * 60 * 1000,
    enabled: !!dealershipId,
    queryFn: async () => {
      if (!dealershipId) {
        return { total: 0, scheduled: 0, inService: 0, completed: 0, valueRon: 0, exchangeRate: 0 };
      }

      const baseFilter = (query: ReturnType<typeof supabase.from>) =>
        query.eq('dealership_id', dealershipId).is('deleted_at', null);
      const now = new Date();
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();

      const [totalRes, scheduledRes, inServiceRes, completedRes, valueRes] = await Promise.all([
        baseFilter(supabase.from('service_orders').select('*', { count: 'exact', head: true })),
        baseFilter(supabase.from('service_orders').select('*', { count: 'exact', head: true })).eq(
          'status',
          'scheduled'
        ),
        baseFilter(supabase.from('service_orders').select('*', { count: 'exact', head: true })).eq(
          'status',
          'in_service'
        ),
        baseFilter(supabase.from('service_orders').select('*', { count: 'exact', head: true })).eq(
          'status',
          'completed'
        ),
        baseFilter(
          supabase
            .from('service_orders')
            .select('total_amount, currency, exchange_rate, reception_date, status')
        ).gte('reception_date', monthStart),
      ]);

      const exchangeRate = valueRes.data?.find((order) => order.exchange_rate)?.exchange_rate || 0;
      const valueRon = (valueRes.data || []).reduce((sum, order) => {
        const amount = Number(order.total_amount || 0);
        if (order.currency === 'EUR')
          return sum + amount * (order.exchange_rate || exchangeRate || 5.0);
        return sum + amount;
      }, 0);

      return {
        total: totalRes.count ?? 0,
        scheduled: scheduledRes.count ?? 0,
        inService: inServiceRes.count ?? 0,
        completed: completedRes.count ?? 0,
        valueRon,
        exchangeRate,
      };
    },
  });

  const { total, scheduled, inService, completed, valueRon, exchangeRate } = counts ?? {
    total: 0,
    scheduled: 0,
    inService: 0,
    completed: 0,
    valueRon: 0,
    exchangeRate: 0,
  };

  const cards = [
    {
      label: 'Total Comenzi',
      value: total,
      icon: Wrench,
      color: 'text-slate-700 dark:text-slate-300',
      bg: 'bg-slate-100 dark:bg-slate-950',
    },
    {
      label: 'Programate',
      value: scheduled,
      icon: CalendarClock,
      color: 'text-blue-700 dark:text-blue-300',
      bg: 'bg-blue-100 dark:bg-blue-950',
    },
    {
      label: 'În Service',
      value: inService,
      icon: Wrench,
      color: 'text-amber-700 dark:text-amber-300',
      bg: 'bg-amber-100 dark:bg-amber-950',
    },
    {
      label: 'Finalizate',
      value: completed,
      icon: CheckCircle,
      color: 'text-green-700 dark:text-green-300',
      bg: 'bg-green-100 dark:bg-green-950',
    },
    {
      label: 'Valoare Luna Asta',
      value: formatPrice(valueRon, { currency: 'RON', decimals: 0 }),
      icon: Banknote,
      color: 'text-emerald-700 dark:text-emerald-300',
      bg: 'bg-emerald-100 dark:bg-emerald-950',
    },
  ];

  return (
    <div className="grid gap-3 grid-cols-2 md:grid-cols-3 lg:grid-cols-5 [&>*:last-child]:col-span-2 md:[&>*:last-child]:col-span-1">
      {cards.map((card) => (
        <Card key={card.label}>
          <CardContent className="pt-4 pb-4 px-4">
            <div className="flex items-center gap-3">
              <div className={`rounded-md p-2 ${card.bg}`}>
                <card.icon className={`h-5 w-5 ${card.color}`} />
              </div>
              <div>
                <p className="text-base font-bold leading-tight">{card.value}</p>
                <p className="text-xs text-muted-foreground leading-tight">{card.label}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
};
