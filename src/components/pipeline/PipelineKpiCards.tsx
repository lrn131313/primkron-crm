import { useQuery } from '@tanstack/react-query';
import { CircleDot, PhoneCall, Target, Trophy, XCircle } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';

export const PipelineKpiCards = () => {
  const { dealershipId } = useAuth();

  const { data: counts } = useQuery({
    queryKey: [...queryKeys.pipeline, 'kpi-counts', dealershipId],
    staleTime: 5 * 60 * 1000,
    enabled: !!dealershipId,
    queryFn: async () => {
      if (!dealershipId) {
        return { total: 0, newLeads: 0, active: 0, won: 0, lost: 0 };
      }

      const baseFilter = (q: ReturnType<typeof supabase.from>) =>
        q.eq('dealership_id', dealershipId).is('deleted_at', null);

      const [totalRes, newRes, activeRes, wonRes, lostRes] = await Promise.all([
        baseFilter(supabase.from('sales_pipeline').select('*', { count: 'exact', head: true })),
        baseFilter(supabase.from('sales_pipeline').select('*', { count: 'exact', head: true })).eq(
          'stage',
          'nou'
        ),
        baseFilter(supabase.from('sales_pipeline').select('*', { count: 'exact', head: true })).not(
          'stage',
          'in',
          '("castigat","pierdut")'
        ),
        baseFilter(supabase.from('sales_pipeline').select('*', { count: 'exact', head: true })).eq(
          'stage',
          'castigat'
        ),
        baseFilter(supabase.from('sales_pipeline').select('*', { count: 'exact', head: true })).eq(
          'stage',
          'pierdut'
        ),
      ]);

      return {
        total: totalRes.count ?? 0,
        newLeads: newRes.count ?? 0,
        active: activeRes.count ?? 0,
        won: wonRes.count ?? 0,
        lost: lostRes.count ?? 0,
      };
    },
  });

  const { total, newLeads, active, won, lost } = counts ?? {
    total: 0,
    newLeads: 0,
    active: 0,
    won: 0,
    lost: 0,
  };

  const cards = [
    {
      label: 'Total Lead-uri',
      value: total,
      icon: Target,
      color: 'text-slate-700 dark:text-slate-300',
      bg: 'bg-slate-100 dark:bg-slate-950',
    },
    {
      label: 'Lead-uri Noi',
      value: newLeads,
      icon: CircleDot,
      color: 'text-blue-700 dark:text-blue-300',
      bg: 'bg-blue-100 dark:bg-blue-950',
    },
    {
      label: 'În Lucru',
      value: active,
      icon: PhoneCall,
      color: 'text-amber-700 dark:text-amber-300',
      bg: 'bg-amber-100 dark:bg-amber-950',
    },
    {
      label: 'Câștigate',
      value: won,
      icon: Trophy,
      color: 'text-green-700 dark:text-green-300',
      bg: 'bg-green-100 dark:bg-green-950',
    },
    {
      label: 'Pierdute',
      value: lost,
      icon: XCircle,
      color: 'text-red-700 dark:text-red-300',
      bg: 'bg-red-100 dark:bg-red-950',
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
