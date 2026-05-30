import { Building2, CheckCircle2, Crown, Gem, Medal } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { type DealerWithAccess, useAdminStats } from '@/hooks/useAdminData';

interface AdminDealersKpiCardsProps {
  dealers: DealerWithAccess[];
}

/**
 * KPI strip for the dealers index — mirrors CustomersKpiCards.
 *
 * Totals come from the exact admin_dashboard_stats RPC (useAdminStats, shared
 * cache with the dashboard); per-tier counts are derived client-side from the
 * full (non-paged) dealer list AdminDealers already fetches via useAdminDealers.
 * No new query.
 */
export function AdminDealersKpiCards({ dealers }: AdminDealersKpiCardsProps) {
  const { data: stats } = useAdminStats();

  const tier = dealers.reduce(
    (acc, d) => {
      const code = d.subscription?.plan_code;
      if (code === 'basic') acc.silver += 1;
      else if (code === 'premium') acc.gold += 1;
      else if (code === 'enterprise') acc.platinum += 1;
      return acc;
    },
    { silver: 0, gold: 0, platinum: 0 }
  );

  const cards = [
    {
      label: 'Total dealeri',
      value: stats?.totalDealerships ?? dealers.length,
      icon: Building2,
      color: 'text-slate-700 dark:text-slate-300',
      bg: 'bg-slate-100 dark:bg-slate-950',
    },
    {
      label: 'Activi',
      value: stats?.activeDealerships ?? 0,
      icon: CheckCircle2,
      color: 'text-green-700 dark:text-green-300',
      bg: 'bg-green-100 dark:bg-green-950',
    },
    {
      label: 'Silver',
      value: tier.silver,
      icon: Medal,
      color: 'text-slate-700 dark:text-slate-300',
      bg: 'bg-slate-100 dark:bg-slate-900',
    },
    {
      label: 'Gold',
      value: tier.gold,
      icon: Gem,
      color: 'text-amber-700 dark:text-amber-300',
      bg: 'bg-amber-100 dark:bg-amber-950',
    },
    {
      label: 'Platinum',
      value: tier.platinum,
      icon: Crown,
      color: 'text-purple-700 dark:text-purple-300',
      bg: 'bg-purple-100 dark:bg-purple-950',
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
