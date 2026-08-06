import { useQuery } from '@tanstack/react-query';
import { Banknote, CalendarClock, CheckCircle, Wrench } from 'lucide-react';
import { useMemo } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { useCurrency, useCurrencyFormat } from '@/contexts/CurrencyContext';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { sumaRandurilorInLei } from '@/lib/money/randCuMoneda';
import { queryKeys } from '@/lib/queryKeys';

/** Rândurile lunii curente, așa cum vin din bază — suma se face în componentă. */
type RandLuna = {
  total_amount: number | null;
  currency: string | null;
  exchange_rate: number | null;
};

/** Referință stabilă: un `[]` scris la fața locului ar fi altul la fiecare randare. */
const FARA_RANDURI: RandLuna[] = [];

export const ServiceKPICards = () => {
  const { dealershipId } = useAuth();
  const { exchangeRate } = useCurrency();
  const fmt = useCurrencyFormat();

  const { data: counts } = useQuery({
    queryKey: [...queryKeys.serviceOrders, 'kpi-counts', dealershipId],
    staleTime: 5 * 60 * 1000,
    enabled: !!dealershipId,
    queryFn: async () => {
      if (!dealershipId) {
        return { total: 0, scheduled: 0, inService: 0, completed: 0, randuri: FARA_RANDURI };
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

      return {
        total: totalRes.count ?? 0,
        scheduled: scheduledRes.count ?? 0,
        inService: inServiceRes.count ?? 0,
        completed: completedRes.count ?? 0,
        randuri: (valueRes.data || []) as RandLuna[],
      };
    },
  });

  const { total, scheduled, inService, completed, randuri } = counts ?? {
    total: 0,
    scheduled: 0,
    inService: 0,
    completed: 0,
    randuri: FARA_RANDURI,
  };

  /**
   * Suma se face aici, nu în `queryFn`, ca să nu intre cursul în cheia de cache:
   * cursul se schimbă zilnic, comenzile nu.
   *
   * Comanda în euro fără niciun curs IESE din total. Înainte era numărată „la
   * valoarea nominală", cu justificarea că e mai onest decât să inventezi un
   * curs — dar a număra 100 € ca 100 lei ESTE un număr inventat, doar că unul
   * de cinci ori mai mic. Aceeași regulă ca în `src/lib/money`: mai bine
   * lipsește din total decât să-l tragă într-o direcție greșită. Ecranul de
   * Rapoarte excludea deja rândul, deci cele două ecrane arătau totaluri
   * diferite peste exact aceleași comenzi.
   */
  const valueRon = useMemo(
    () => sumaRandurilorInLei(randuri, (o) => Number(o.total_amount || 0), exchangeRate),
    [randuri, exchangeRate]
  );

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
      value: fmt(valueRon, 'RON', 0),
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
