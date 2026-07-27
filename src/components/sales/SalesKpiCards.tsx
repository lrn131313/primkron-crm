import { useQuery } from '@tanstack/react-query';
import { Banknote, CheckCircle2, Handshake, Truck } from 'lucide-react';
import { useCurrentBranch } from '@/components/layout/BranchSelector';
import { Card, CardContent } from '@/components/ui/card';
import { useCurrencyFormat } from '@/contexts/CurrencyContext';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';

/**
 * KPI cards for the sales index page.
 *
 * Each KPI is its own count/sum query against Supabase so the numbers stay
 * accurate regardless of which page of the paginated list is loaded.
 *
 * The 4 KPI choices are tailored for *day-to-day* sales work — month-over-
 * month trends and agent performance live in the Reports module.
 */
export function SalesKpiCards() {
  const { dealershipId, role, profile } = useAuth();
  const branchId = useCurrentBranch();
  const fmt = useCurrencyFormat();

  const { data } = useQuery({
    queryKey: queryKeys.salesKpis(
      dealershipId ?? undefined,
      role ?? undefined,
      profile?.id,
      branchId
    ),
    staleTime: 5 * 60 * 1000,
    enabled: !!dealershipId,
    queryFn: async () => {
      if (!dealershipId)
        return { negotiating: 0, deliveredThisMonth: 0, toDeliver: 0, unpaidTotal: 0 };

      // Helper that builds a base count query and applies the same role +
      // branch scoping as the SalesIndex list (otherwise an agent would see
      // a list of "their" sales next to a KPI counting the whole dealership).
      const buildCountBase = () => {
        let q = supabase
          .from('sales')
          .select('*', { count: 'exact', head: true })
          .eq('dealership_id', dealershipId)
          .is('deleted_at', null);
        if (branchId) q = q.eq('branch_id', branchId);
        if (role === 'agent' && profile?.id) q = q.eq('agent_id', profile.id);
        return q;
      };

      const buildUnpaidBase = () => {
        let q = supabase
          .from('sales')
          .select('remaining_amount')
          .eq('dealership_id', dealershipId)
          .is('deleted_at', null);
        if (branchId) q = q.eq('branch_id', branchId);
        if (role === 'agent' && profile?.id) q = q.eq('agent_id', profile.id);
        return q;
      };

      const now = new Date();
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();

      const [negotiatingRes, deliveredRes, toDeliverRes, unpaidRes] = await Promise.all([
        // În negociere — toate stadiile pre-decizie
        buildCountBase().in('status', ['prospect', 'calificat', 'oferta', 'negociere']),
        // Livrate luna curentă — actual_delivery_date >= prima zi a lunii
        buildCountBase().eq('status', 'livrat').gte('actual_delivery_date', monthStart),
        // De livrat — în pregătire
        buildCountBase().eq('status', 'pregatire_livrare'),
        // Neîncasat total — sum of remaining_amount peste vânzările active
        buildUnpaidBase().not('status', 'in', '("livrat","pierdut")'),
      ]);

      const unpaidRows = unpaidRes.data ?? [];
      const unpaidTotal = unpaidRows.reduce(
        (sum, row) => sum + Math.max(row.remaining_amount ?? 0, 0),
        0
      );

      return {
        negotiating: negotiatingRes.count ?? 0,
        deliveredThisMonth: deliveredRes.count ?? 0,
        toDeliver: toDeliverRes.count ?? 0,
        unpaidTotal,
      };
    },
  });

  const { negotiating, deliveredThisMonth, toDeliver, unpaidTotal } = data ?? {
    negotiating: 0,
    deliveredThisMonth: 0,
    toDeliver: 0,
    unpaidTotal: 0,
  };

  const cards = [
    {
      label: 'În negociere',
      value: negotiating,
      icon: Handshake,
      color: 'text-blue-700 dark:text-blue-300',
      bg: 'bg-blue-100 dark:bg-blue-950',
    },
    {
      label: 'Livrate luna curentă',
      value: deliveredThisMonth,
      icon: CheckCircle2,
      color: 'text-green-700 dark:text-green-300',
      bg: 'bg-green-100 dark:bg-green-950',
    },
    {
      label: 'De livrat',
      value: toDeliver,
      icon: Truck,
      color: 'text-teal-700 dark:text-teal-300',
      bg: 'bg-teal-100 dark:bg-teal-950',
    },
    {
      label: 'Neîncasat total',
      // sumă de sales.remaining_amount — euro
      value: fmt(unpaidTotal, 'EUR'),
      icon: Banknote,
      color: 'text-amber-700 dark:text-amber-300',
      bg: 'bg-amber-100 dark:bg-amber-950',
    },
  ];

  return (
    <div className="grid gap-3 grid-cols-2 md:grid-cols-4">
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
}
