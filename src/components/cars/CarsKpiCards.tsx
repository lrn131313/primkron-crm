import { useQuery } from '@tanstack/react-query';
import { BadgeCheck, Car, CircleCheck, Clock, Truck, Wrench } from 'lucide-react';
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
        return { total: 0, available: 0, reserved: 0, sold: 0, inTransit: 0, inCompliance: 0 };

      const base = () =>
        supabase
          .from('cars')
          .select('*', { count: 'exact', head: true })
          .eq('dealership_id', dealershipId)
          .is('deleted_at', null);

      const [totalRes, availableRes, reservedRes, soldRes, inTransitRes, inComplianceRes] =
        await Promise.all([
          base(),
          base().eq('status', 'available'),
          base().eq('status', 'reserved'),
          base().eq('status', 'sold'),
          base().eq('status', 'in_transit'),
          base().eq('status', 'in_compliance'),
        ]);

      return {
        total: totalRes.count ?? 0,
        available: availableRes.count ?? 0,
        reserved: reservedRes.count ?? 0,
        sold: soldRes.count ?? 0,
        inTransit: inTransitRes.count ?? 0,
        inCompliance: inComplianceRes.count ?? 0,
      };
    },
  });

  const { total, available, reserved, sold, inTransit, inCompliance } = counts ?? {
    total: 0,
    available: 0,
    reserved: 0,
    sold: 0,
    inTransit: 0,
    inCompliance: 0,
  };

  const cards = [
    { label: 'Total Mașini', value: total, icon: Car, color: 'text-primary', bg: 'bg-primary/10' },
    {
      label: 'Disponibile',
      value: available,
      icon: CircleCheck,
      color: 'text-green-600 dark:text-green-400',
      bg: 'bg-green-100 dark:bg-green-900/30',
    },
    {
      label: 'Rezervate',
      value: reserved,
      icon: Clock,
      color: 'text-amber-600 dark:text-amber-400',
      bg: 'bg-amber-100 dark:bg-amber-900/30',
    },
    {
      label: 'Vândute',
      value: sold,
      icon: BadgeCheck,
      color: 'text-blue-600 dark:text-blue-400',
      bg: 'bg-blue-100 dark:bg-blue-900/30',
    },
    {
      label: 'Pe Drum',
      value: inTransit,
      icon: Truck,
      color: 'text-purple-600 dark:text-purple-400',
      bg: 'bg-purple-100 dark:bg-purple-900/30',
    },
    {
      label: 'În Conformizare',
      value: inCompliance,
      icon: Wrench,
      color: 'text-orange-600 dark:text-orange-400',
      bg: 'bg-orange-100 dark:bg-orange-900/30',
    },
  ];

  return (
    <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
      {cards.map((card) => (
        <Card key={card.label}>
          <CardContent className="pt-4 pb-4 px-4">
            <div className="flex items-center gap-3">
              <div className={`rounded-md p-2 ${card.bg}`}>
                <card.icon className={`h-5 w-5 ${card.color}`} />
              </div>
              <div>
                <p className="text-lg font-bold">{card.value}</p>
                <p className="text-xs text-muted-foreground">{card.label}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
};
