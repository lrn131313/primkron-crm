import { Award, Crown, TrendingUp, Users } from 'lucide-react';
import { KpiStrip } from '@/features/reports/components/_shared/KpiStrip';

interface AgentKPISummaryProps {
  activeAgents: number;
  totalSales: number;
  avgConversion: number;
  tdCompleted: number;
}

/** Team-level KPI strip shown above the leaderboard. */
export const AgentKPISummary = ({
  activeAgents,
  totalSales,
  avgConversion,
  tdCompleted,
}: AgentKPISummaryProps) => {
  return (
    <KpiStrip
      cards={[
        {
          icon: Users,
          iconColor: 'text-blue-600',
          iconBg: 'bg-blue-100 dark:bg-blue-950',
          value: activeAgents,
          label: 'Agenți activi',
        },
        {
          icon: Crown,
          iconColor: 'text-violet-600',
          iconBg: 'bg-violet-100 dark:bg-violet-950',
          value: totalSales,
          label: 'Total vânzări echipă',
        },
        {
          icon: Award,
          iconColor: 'text-emerald-600',
          iconBg: 'bg-emerald-100 dark:bg-emerald-950',
          value: `${avgConversion}%`,
          label: 'Rată conversie medie',
        },
        {
          icon: TrendingUp,
          iconColor: 'text-amber-600',
          iconBg: 'bg-amber-100 dark:bg-amber-950',
          value: tdCompleted,
          label: 'Test drives finalizate',
        },
      ]}
    />
  );
};
