import { useQuery } from '@tanstack/react-query';
import { Banknote, CalendarClock, CheckCircle, Wrench } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { formatPrice } from '@/lib/currency';
import { queryKeys } from '@/lib/queryKeys';

export const ServiceKPICards = () => {
  const { dealershipId } = useAuth();

  const { data: counts } = useQuery({
    queryKey: [...queryKeys.serviceOrders, 'kpi-counts', dealershipId],
    staleTime: 5 * 60 * 1000,
    enabled: !!dealershipId,
    queryFn: async () => {
      if (!dealershipId) {
        return { total: 0, scheduled: 0, inService: 0, completed: 0, valueRon: 0 };
      }

      const buildCount = () =>
        supabase
          .from('service_orders')
          .select('*', { count: 'exact', head: true })
          .eq('dealership_id', dealershipId);
      const now = new Date();
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();

      const [totalRes, scheduledRes, inServiceRes, completedRes, valueRes] = await Promise.all([
        buildCount(),
        buildCount().eq('status', 'scheduled'),
        buildCount().eq('status', 'in_service'),
        buildCount().eq('status', 'completed'),
        supabase
          .from('service_orders')
          .select('total_amount, currency, exchange_rate, reception_date, status')
          .eq('dealership_id', dealershipId)
          .gte('reception_date', monthStart),
      ]);

      // No 5.0 fallback (SVC-PF2). For EUR rows without a rate, count them
      // at face value rather than inventing a number — the operator will fix
      // the rate when they edit the order.
      const valueRon = (valueRes.data || []).reduce((sum, order) => {
        const amount = Number(order.total_amount || 0);
        if (order.currency === 'EUR' && order.exchange_rate && order.exchange_rate > 0) {
          return sum + amount * order.exchange_rate;
        }
        return sum + amount;
      }, 0);

      return {
        total: totalRes.count ?? 0,
        scheduled: scheduledRes.count ?? 0,
        inService: inServiceRes.count ?? 0,
        completed: completedRes.count ?? 0,
        valueRon,
      };
    },
  });

  const { total, scheduled, inService, completed, valueRon } = counts ?? {
    total: 0,
    scheduled: 0,
    inService: 0,
    completed: 0,
    valueRon: 0,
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
      value: formatPrice(valueRon, { sourceCurrency: 'RON', currency: 'RON', decimals: 0 }),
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
