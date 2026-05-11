import { useQuery } from '@tanstack/react-query';
import { BadgeCheck, Car, CircleCheck, Clock, Handshake, Truck, Wrench } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';

/**
 * KPI cards for the cars inventory list.
 *
 * Uses separate exact-count queries against Supabase so that KPIs remain
 * accurate regardless of how many rows have been loaded via pagination.
 */
export const CarsKpiCards = () => {
  const { dealershipId } = useAuth();

  const { data: counts } = useQuery({
    queryKey: [...queryKeys.cars, 'kpi-counts', dealershipId],
    staleTime: 5 * 60 * 1000,
    enabled: !!dealershipId,
    queryFn: async () => {
      if (!dealershipId)
        return {
          total: 0,
          available: 0,
          reserved: 0,
          soldPending: 0,
          sold: 0,
          inTransit: 0,
          inCompliance: 0,
        };

      const base = () =>
        supabase
          .from('cars')
          .select('*', { count: 'exact', head: true })
          .eq('dealership_id', dealershipId)
          .is('deleted_at', null);

      const [
        totalRes,
        availableRes,
        reservedRes,
        soldPendingRes,
        soldRes,
        inTransitRes,
        inComplianceRes,
      ] = await Promise.all([
        base(),
        base().eq('status', 'available'),
        base().eq('status', 'reserved'),
        base().eq('status', 'sold_pending'),
        base().eq('status', 'sold'),
        base().eq('status', 'in_transit'),
        base().eq('status', 'in_compliance'),
      ]);

      return {
        total: totalRes.count ?? 0,
        available: availableRes.count ?? 0,
        reserved: reservedRes.count ?? 0,
        soldPending: soldPendingRes.count ?? 0,
        sold: soldRes.count ?? 0,
        inTransit: inTransitRes.count ?? 0,
        inCompliance: inComplianceRes.count ?? 0,
      };
    },
  });

  const { total, available, reserved, soldPending, sold, inTransit, inCompliance } = counts ?? {
    total: 0,
    available: 0,
    reserved: 0,
    soldPending: 0,
    sold: 0,
    inTransit: 0,
    inCompliance: 0,
  };

  const cards = [
    {
      label: 'Total Mașini',
      value: total,
      icon: Car,
      color: 'text-slate-700 dark:text-slate-300',
      bg: 'bg-slate-100 dark:bg-slate-950',
    },
    {
      label: 'Disponibile',
      value: available,
      icon: CircleCheck,
      color: 'text-green-700 dark:text-green-300',
      bg: 'bg-green-100 dark:bg-green-950',
    },
    {
      label: 'Rezervate',
      value: reserved,
      icon: Clock,
      color: 'text-amber-700 dark:text-amber-300',
      bg: 'bg-amber-100 dark:bg-amber-950',
    },
    {
      label: 'Vânzare în curs',
      value: soldPending,
      icon: Handshake,
      color: 'text-amber-700 dark:text-amber-300',
      bg: 'bg-amber-100 dark:bg-amber-950',
    },
    {
      label: 'Vândute',
      value: sold,
      icon: BadgeCheck,
      color: 'text-red-700 dark:text-red-300',
      bg: 'bg-red-100 dark:bg-red-950',
    },
    {
      label: 'Pe Drum',
      value: inTransit,
      icon: Truck,
      color: 'text-purple-700 dark:text-purple-300',
      bg: 'bg-purple-100 dark:bg-purple-950',
    },
    {
      label: 'În Conformizare',
      value: inCompliance,
      icon: Wrench,
      color: 'text-orange-700 dark:text-orange-300',
      bg: 'bg-orange-100 dark:bg-orange-950',
    },
  ];

  return (
    <div className="grid gap-3 grid-cols-2 md:grid-cols-4 lg:grid-cols-7">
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
