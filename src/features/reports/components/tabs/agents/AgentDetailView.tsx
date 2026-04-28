import { AgentDetailHeader } from './AgentDetailHeader';
import { AgentKPIGrid } from './AgentKPIGrid';
import { AgentMonthlyPerformanceChart } from './AgentMonthlyPerformanceChart';
import { AgentPipelineDealsCard } from './AgentPipelineDealsCard';
import { AgentRecentActivityCard } from './AgentRecentActivityCard';
import { AgentStaleDealsCard } from './AgentStaleDealsCard';
import type {
  AgentRow,
  MonthlyPerformancePoint,
  PipelineDeal,
  RecentActivityItem,
  StaleDealItem,
  TeamAvg,
} from './types';

interface AgentDetailViewProps {
  agent: AgentRow;
  avatarUrl: string | null;
  teamAvg: TeamAvg;
  monthlyPerformance: MonthlyPerformancePoint[];
  staleDeals: StaleDealItem[];
  pipelineDeals: PipelineDeal[];
  recentActivity: RecentActivityItem[];
  onBack: () => void;
}

/** Per-agent drill-down: header + KPI grid + chart + tables. */
export const AgentDetailView = ({
  agent,
  avatarUrl,
  teamAvg,
  monthlyPerformance,
  staleDeals,
  pipelineDeals,
  recentActivity,
  onBack,
}: AgentDetailViewProps) => {
  return (
    <>
      <AgentDetailHeader agentName={agent.agentName} avatarUrl={avatarUrl} onBack={onBack} />
      <AgentKPIGrid agent={agent} teamAvg={teamAvg} />
      <AgentMonthlyPerformanceChart data={monthlyPerformance} />
      <AgentStaleDealsCard staleDeals={staleDeals} />
      <AgentPipelineDealsCard deals={pipelineDeals} />
      <AgentRecentActivityCard items={recentActivity} />
    </>
  );
};
