import { useQuery } from '@tanstack/react-query';
import { ShieldAlert, ShieldX, XCircle, XOctagon } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';

export const AlertsKpiCards = () => {
  const { dealershipId } = useAuth();

  const { data: counts } = useQuery({
    queryKey: queryKeys.alertsKpi(dealershipId),
    staleTime: 5 * 60 * 1000,
    enabled: !!dealershipId,
    queryFn: async () => {
      if (!dealershipId) return { total: 0, itpExpired: 0, rcaExpired: 0, bothExpired: 0 };

      const today = new Date().toISOString().split('T')[0];
      const in30 = new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0];

      const base = (q: ReturnType<typeof supabase.from>) =>
        q.eq('dealership_id', dealershipId).is('deleted_at', null);

      const [totalRes, itpExpRes, rcaExpRes, bothExpRes] = await Promise.all([
        // Total: any doc ≤30 days
        base(supabase.from('cars').select('*', { count: 'exact', head: true })).or(
          `itp_expiry_date.lte.${in30},rca_expiry_date.lte.${in30}`
        ),
        // ITP expired (≤ today) — regardless of RCA
        base(supabase.from('cars').select('*', { count: 'exact', head: true })).lte(
          'itp_expiry_date',
          today
        ),
        // RCA expired (≤ today) — regardless of ITP
        base(supabase.from('cars').select('*', { count: 'exact', head: true })).lte(
          'rca_expiry_date',
          today
        ),
        // Both ITP + RCA expired
        base(supabase.from('cars').select('*', { count: 'exact', head: true }))
          .lte('itp_expiry_date', today)
          .lte('rca_expiry_date', today),
      ]);

      return {
        total: totalRes.count ?? 0,
        itpExpired: itpExpRes.count ?? 0,
        rcaExpired: rcaExpRes.count ?? 0,
        bothExpired: bothExpRes.count ?? 0,
      };
    },
  });

  const { total, itpExpired, rcaExpired, bothExpired } = counts ?? {
    total: 0,
    itpExpired: 0,
    rcaExpired: 0,
    bothExpired: 0,
  };

  const cards = [
    {
      label: 'Total Alerte',
      value: total,
      icon: ShieldAlert,
      color: 'text-slate-700 dark:text-slate-300',
      bg: 'bg-slate-100 dark:bg-slate-950',
    },
    {
      label: 'ITP Expirate',
      value: itpExpired,
      icon: XCircle,
      color: 'text-red-700 dark:text-red-300',
      bg: 'bg-red-100 dark:bg-red-950',
    },
    {
      label: 'RCA Expirate',
      value: rcaExpired,
      icon: ShieldX,
      color: 'text-orange-700 dark:text-orange-300',
      bg: 'bg-orange-100 dark:bg-orange-950',
    },
    {
      label: 'ITP + RCA Expirate',
      value: bothExpired,
      icon: XOctagon,
      color: 'text-purple-700 dark:text-purple-300',
      bg: 'bg-purple-100 dark:bg-purple-950',
    },
  ];

  return (
    <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
      {cards.map((card) => (
        <Card key={card.label}>
          <CardContent className="pt-4 pb-4 px-4">
            <div className="flex items-center gap-3">
              <div className={`rounded-md p-2 ${card.bg}`}>
                <card.icon className={`h-5 w-5 ${card.color}`} />
              </div>
              <div>
                <p className="text-base font-bold leading-tight tabular-nums">{card.value}</p>
                <p className="text-xs text-muted-foreground leading-tight">{card.label}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
};
