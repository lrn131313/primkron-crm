import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useCurrency } from '@/contexts/CurrencyContext';
import { useAuth } from '@/hooks/useAuth';
import { type ReportFilters, useAllCars, useProfiles, useSalesReport } from '@/hooks/useReportData';
import { supabase } from '@/integrations/supabase/client';
import { currencyVal, exportToCSV } from '@/lib/csvExport';
import { LIMIT_CAP, warnIfCapped } from '@/lib/reportUtils';
import { AgentDetailView } from './AgentDetailView';
import { AgentKPISummary } from './AgentKPISummary';
import { inRange } from './helpers';
import { LeaderboardTable } from './LeaderboardTable';
import type {
  AgentRow,
  MonthlyPerformancePoint,
  PipelineDeal,
  RecentActivityItem,
  SortKey,
  StaleDealItem,
  TaskRow,
  TestDriveRow,
} from './types';

interface AgentsTabProps {
  filters: ReportFilters;
  exportSlotRef?: HTMLDivElement | null;
}

export const AgentsTab = ({ filters, exportSlotRef }: AgentsTabProps) => {
  const { currency, exchangeRate } = useCurrency();
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;
  const profilesQ = useProfiles();
  const profiles = profilesQ.data || [];
  const carsQ = useAllCars();
  const { agentSales, isLoading: salesLoading } = useSalesReport(filters);

  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
  const [sortKey, setSortKey] = useState<SortKey>('salesCount');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  // Fetch pipeline deals
  const pipelineQ = useQuery({
    queryKey: ['report-agent-pipeline', dealershipId],
    queryFn: async () => {
      const { data } = await supabase
        .from('sales_pipeline')
        .select(
          'id, assigned_to, stage, expected_price, deal_name, probability_percentage, follow_up_date, created_at, closed_date, car_id'
        )
        .eq('dealership_id', dealershipId!)
        .is('deleted_at', null)
        .limit(LIMIT_CAP);
      warnIfCapped('sales_pipeline (agent leaderboard)', data);
      return (data || []) as PipelineDeal[];
    },
    enabled: !!dealershipId,
    staleTime: 5 * 60_000,
  });

  // Fetch test drives
  const testDrivesQ = useQuery({
    queryKey: ['report-agent-test-drives', dealershipId],
    queryFn: async () => {
      const { data } = await supabase
        .from('test_drives')
        .select('id, assigned_agent_id, status, test_drive_interested, test_drive_date, car_id')
        .eq('dealership_id', dealershipId!)
        .limit(LIMIT_CAP);
      warnIfCapped('test_drives (agent leaderboard)', data);
      return (data || []) as TestDriveRow[];
    },
    enabled: !!dealershipId,
    staleTime: 5 * 60_000,
  });

  // Fetch tasks
  const tasksQ = useQuery({
    queryKey: ['report-agent-tasks', dealershipId],
    queryFn: async () => {
      const { data } = await supabase
        .from('tasks')
        .select('id, assigned_to, status, due_date, created_at, completed_at')
        .eq('dealership_id', dealershipId!)
        .limit(LIMIT_CAP);
      warnIfCapped('tasks (agent leaderboard)', data);
      return (data || []) as TaskRow[];
    },
    enabled: !!dealershipId,
    staleTime: 5 * 60_000,
  });

  // Fetch customers
  const customersQ = useQuery({
    queryKey: ['report-agent-customers', dealershipId],
    queryFn: async () => {
      const { data } = await supabase
        .from('customers')
        .select('id, added_by, created_at')
        .eq('dealership_id', dealershipId!)
        .is('deleted_at', null)
        .limit(LIMIT_CAP);
      warnIfCapped('customers (agent leaderboard)', data);
      return (data || []) as { id: string; added_by: string | null; created_at: string }[];
    },
    enabled: !!dealershipId,
    staleTime: 5 * 60_000,
  });

  const isLoading =
    salesLoading ||
    profilesQ.isLoading ||
    pipelineQ.isLoading ||
    testDrivesQ.isLoading ||
    tasksQ.isLoading ||
    customersQ.isLoading ||
    carsQ.isLoading;

  // Build agent rows
  const agentRows = useMemo(() => {
    const pipeline = pipelineQ.data || [];
    const testDrives = testDrivesQ.data || [];
    const tasks = tasksQ.data || [];
    const cars = carsQ.data || [];
    const salesMap = new Map(agentSales.map((a) => [a.agentId, a]));
    const carMakeById = new Map(cars.map((c) => [c.id, c.make]));

    // Brand filter applies to anything car-attached (pipeline deals + test
    // drives). Tasks/customers are car-agnostic so brand can't be applied
    // there; date filter still applies as before. Empty filter list = no-op.
    const matchesBrand = (carId: string | null | undefined) => {
      if (filters.brands.length === 0) return true;
      if (!carId) return false;
      const make = carMakeById.get(carId);
      return !!make && filters.brands.includes(make);
    };

    // Filter by date range + brand (where applicable)
    const filteredPipeline = pipeline
      .filter((d) => inRange(d.created_at, filters.from, filters.to))
      .filter((d) => matchesBrand(d.car_id));
    const filteredTestDrives = testDrives
      .filter((t) => inRange(t.test_drive_date, filters.from, filters.to))
      .filter((t) => matchesBrand(t.car_id));
    const filteredTasks = tasks.filter((t) => inRange(t.created_at, filters.from, filters.to));

    // Filter by agentIds
    const agentFilter = filters.agentIds.length > 0 ? filters.agentIds : null;

    const rows: AgentRow[] = profiles
      .filter((p) => !agentFilter || agentFilter.includes(p.id))
      .map((p) => {
        const sales = salesMap.get(p.id);
        const agentDeals = filteredPipeline.filter((d) => d.assigned_to === p.id);
        const agentTDs = filteredTestDrives.filter((t) => t.assigned_agent_id === p.id);
        const agentTasks = filteredTasks.filter((t) => t.assigned_to === p.id);

        const dealsWon = agentDeals.filter((d) => d.stage === 'castigat').length;
        const dealsOpen = agentDeals.filter(
          (d) => d.stage !== 'castigat' && d.stage !== 'pierdut'
        ).length;
        const dealsTotal = agentDeals.length;

        const tdCompleted = agentTDs.filter((t) => t.status === 'completed').length;
        const tdInterested = agentTDs.filter((t) => t.test_drive_interested === true).length;

        const tasksCompleted = agentTasks.filter((t) => t.status === 'completed').length;

        // Avg close days
        const wonDeals = agentDeals.filter((d) => d.stage === 'castigat' && d.closed_date);
        const avgCloseDays =
          wonDeals.length > 0
            ? Math.round(
                wonDeals.reduce((sum, d) => {
                  const created = new Date(d.created_at).getTime();
                  const closed = new Date(d.closed_date!).getTime();
                  return sum + Math.max(0, (closed - created) / 86_400_000);
                }, 0) / wonDeals.length
              )
            : 0;

        // Weighted pipeline
        const openDeals = agentDeals.filter((d) => d.stage !== 'castigat' && d.stage !== 'pierdut');
        const weightedPipeline = openDeals.reduce(
          (sum, d) => sum + (d.expected_price || 0) * ((d.probability_percentage || 0) / 100),
          0
        );

        // Stale deals (no update in 14+ days)
        const now = new Date();
        const staleDeals = openDeals.filter((d) => {
          const refDate = new Date(d.follow_up_date || d.created_at);
          return (now.getTime() - refDate.getTime()) / 86_400_000 > 14;
        }).length;

        // Tasks on time — completed_at vs due_date (created_at is meaningless: always ≤ due by definition).
        // RAPO-Q11: `due_date` is a date-only string ('YYYY-MM-DD'); `new Date(dateOnly)` parses as
        // midnight UTC, so a task completed the same day at 14:00 Bucharest (11:00 UTC) failed the
        // `completed <= due` check and was wrongly marked late. Compare YYYY-MM-DD prefixes instead —
        // both sides are ISO-formatted so lexicographic order matches calendar order.
        const completedTasksList = agentTasks.filter((t) => t.status === 'completed');
        const tasksOnTime = completedTasksList.filter((t) => {
          if (!t.due_date) return true; // no deadline = never late
          if (!t.completed_at) return false; // completed but no completion date = data bug, count as late
          return t.completed_at.slice(0, 10) <= t.due_date;
        }).length;
        const tasksOnTimeRate =
          completedTasksList.length > 0
            ? Math.round((tasksOnTime / completedTasksList.length) * 100)
            : 0;

        // Customers added
        const agentCustomers = (customersQ.data || []).filter((c) => c.added_by === p.id);
        const customersAdded = agentCustomers.filter((c) =>
          inRange(c.created_at, filters.from, filters.to)
        ).length;

        // TD → Sale conversion. RAPO-Q7: numerator counts unique cars (Set), so the denominator
        // must also be unique cars — otherwise a customer with 2 interested test drives on the
        // same car halves their own conversion ("1 win / 2 TDs = 50%" instead of "1 won car / 1
        // interested car = 100%"). Denominator switched from `interestedTDs.length` to `tdCarIds.size`.
        const interestedTDs = agentTDs.filter((t) => t.test_drive_interested === true);
        const tdCarIds = new Set(interestedTDs.map((t) => t.car_id).filter(Boolean));
        const wonCarIds = new Set(
          agentDeals.filter((d) => d.stage === 'castigat' && d.car_id).map((d) => d.car_id)
        );
        const tdConverted = [...tdCarIds].filter((carId) => wonCarIds.has(carId)).length;
        const tdToSaleConversion =
          tdCarIds.size > 0 ? Math.round((tdConverted / tdCarIds.size) * 100) : 0;

        return {
          agentId: p.id,
          agentName: p.full_name || 'Agent',
          avatarUrl: p.avatar_url,
          salesCount: sales?.salesCount || 0,
          totalRevenue: sales?.totalRevenue || 0,
          totalMargin: sales?.totalMargin || 0,
          avgMargin: sales?.avgMargin || 0,
          dealsOpen,
          dealsWon,
          dealsTotal,
          conversionRate: dealsTotal > 0 ? Math.round((dealsWon / dealsTotal) * 100) : 0,
          testDriveCount: agentTDs.length,
          testDriveCompleted: tdCompleted,
          testDriveInterested: tdInterested,
          tasksTotal: agentTasks.length,
          tasksCompleted,
          tasksCompletionRate:
            agentTasks.length > 0 ? Math.round((tasksCompleted / agentTasks.length) * 100) : 0,
          avgCloseDays,
          weightedPipeline,
          staleDeals,
          tasksOnTime,
          tasksOnTimeRate,
          customersAdded,
          tdToSaleConversion,
        };
      });

    return rows;
  }, [
    profiles,
    agentSales,
    pipelineQ.data,
    testDrivesQ.data,
    tasksQ.data,
    customersQ.data,
    carsQ.data,
    filters,
  ]);

  // Sorted rows
  const sortedRows = useMemo(() => {
    const sorted = [...agentRows].sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      if (typeof av === 'string' && typeof bv === 'string') {
        return sortDir === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av);
      }
      const na = typeof av === 'number' ? av : 0;
      const nb = typeof bv === 'number' ? bv : 0;
      return sortDir === 'asc' ? na - nb : nb - na;
    });
    return sorted;
  }, [agentRows, sortKey, sortDir]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('desc');
    }
  };

  // KPI totals
  const totals = useMemo(() => {
    const activeAgents = agentRows.filter(
      (a) => a.salesCount > 0 || a.dealsTotal > 0 || a.testDriveCount > 0 || a.tasksTotal > 0
    ).length;
    const totalSales = agentRows.reduce((s, a) => s + a.salesCount, 0);
    const totalDealsWon = agentRows.reduce((s, a) => s + a.dealsWon, 0);
    const totalDeals = agentRows.reduce((s, a) => s + a.dealsTotal, 0);
    const avgConversion = totalDeals > 0 ? Math.round((totalDealsWon / totalDeals) * 100) : 0;
    const tdCompleted = agentRows.reduce((s, a) => s + a.testDriveCompleted, 0);
    return { activeAgents, totalSales, avgConversion, tdCompleted };
  }, [agentRows]);

  // Team averages for comparison
  const teamAvg = useMemo(() => {
    const count = agentRows.length || 1;
    return {
      salesCount: agentRows.reduce((s, a) => s + a.salesCount, 0) / count,
      totalRevenue: agentRows.reduce((s, a) => s + a.totalRevenue, 0) / count,
      avgMargin: agentRows.reduce((s, a) => s + a.avgMargin, 0) / count,
      conversionRate: agentRows.reduce((s, a) => s + a.conversionRate, 0) / count,
      testDriveCount: agentRows.reduce((s, a) => s + a.testDriveCount, 0) / count,
      tasksCompletionRate: agentRows.reduce((s, a) => s + a.tasksCompletionRate, 0) / count,
      avgCloseDays: agentRows.reduce((s, a) => s + a.avgCloseDays, 0) / count,
      customersAdded: agentRows.reduce((s, a) => s + a.customersAdded, 0) / count,
      tdToSaleConversion: agentRows.reduce((s, a) => s + a.tdToSaleConversion, 0) / count,
    };
  }, [agentRows]);

  // Selected agent detail data
  const selectedAgent = agentRows.find((a) => a.agentId === selectedAgentId) || null;
  const selectedProfile = profiles.find((p) => p.id === selectedAgentId) || null;

  const agentPipelineDeals = useMemo<PipelineDeal[]>(() => {
    if (!selectedAgentId) return [];
    const pipeline = pipelineQ.data || [];
    return pipeline
      .filter(
        (d) => d.assigned_to === selectedAgentId && d.stage !== 'castigat' && d.stage !== 'pierdut'
      )
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  }, [selectedAgentId, pipelineQ.data]);

  // Stale deals detail list for selected agent
  const staleDealsList = useMemo<StaleDealItem[]>(() => {
    if (!selectedAgentId) return [];
    const pipeline = pipelineQ.data || [];
    const now = new Date();
    return pipeline
      .filter((d) => {
        if (d.assigned_to !== selectedAgentId) return false;
        if (d.stage === 'castigat' || d.stage === 'pierdut') return false;
        const refDate = new Date(d.follow_up_date || d.created_at);
        return (now.getTime() - refDate.getTime()) / 86_400_000 > 14;
      })
      .map((d) => {
        const refDate = new Date(d.follow_up_date || d.created_at);
        const daysSince = Math.round((now.getTime() - refDate.getTime()) / 86_400_000);
        return { id: d.id, name: d.deal_name || 'Deal fara nume', daysSince };
      })
      .sort((a, b) => b.daysSince - a.daysSince);
  }, [selectedAgentId, pipelineQ.data]);

  const recentActivity = useMemo<RecentActivityItem[]>(() => {
    if (!selectedAgentId) return [];
    const pipeline = pipelineQ.data || [];
    const testDrives = testDrivesQ.data || [];

    const items: RecentActivityItem[] = [];

    pipeline
      .filter((d) => d.assigned_to === selectedAgentId)
      .forEach((d) => {
        items.push({
          type: 'Deal',
          label: d.deal_name || 'Deal fără nume',
          date: d.closed_date || d.created_at,
        });
      });

    testDrives
      .filter((t) => t.assigned_agent_id === selectedAgentId)
      .forEach((t) => {
        items.push({
          type: 'Test drive',
          label: `Test drive - ${t.status || 'programat'}`,
          date: t.test_drive_date || '',
        });
      });

    return items
      .filter((i) => i.date)
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .slice(0, 10);
  }, [selectedAgentId, pipelineQ.data, testDrivesQ.data]);

  // Monthly performance for chart
  const monthlyPerformance = useMemo<MonthlyPerformancePoint[]>(() => {
    if (!selectedAgentId) return [];
    const pipeline = pipelineQ.data || [];
    const months: MonthlyPerformancePoint[] = [];
    const now = new Date();

    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const monthEnd = new Date(now.getFullYear(), now.getMonth() - i + 1, 0, 23, 59, 59);
      const monthKey = d.toLocaleDateString('ro-RO', { month: 'short', year: '2-digit' });

      const dealsWon = pipeline.filter((deal) => {
        if (deal.assigned_to !== selectedAgentId || deal.stage !== 'castigat' || !deal.closed_date)
          return false;
        const cd = new Date(deal.closed_date);
        return cd >= d && cd <= monthEnd;
      }).length;

      const tds = (testDrivesQ.data || []).filter((t) => {
        if (t.assigned_agent_id !== selectedAgentId || !t.test_drive_date) return false;
        const td = new Date(t.test_drive_date);
        return td >= d && td <= monthEnd;
      }).length;

      months.push({ month: monthKey, deals: dealsWon, testDrives: tds });
    }
    return months;
  }, [selectedAgentId, pipelineQ.data, testDrivesQ.data]);

  // CSV export
  const handleExportCSV = () => {
    exportToCSV(
      sortedRows,
      [
        { header: 'Agent', accessor: (r) => r.agentName },
        { header: 'Vânzări', accessor: (r) => r.salesCount },
        {
          header: 'Venituri',
          accessor: (r) => currencyVal(r.totalRevenue, 'RON', currency, exchangeRate),
        },
        {
          header: 'Marjă',
          accessor: (r) => currencyVal(r.totalMargin, 'RON', currency, exchangeRate),
        },
        { header: 'Deals deschise', accessor: (r) => r.dealsOpen },
        { header: 'Rată conversie %', accessor: (r) => r.conversionRate },
        { header: 'Test drives', accessor: (r) => r.testDriveCount },
        { header: 'Tasks finalizate', accessor: (r) => r.tasksCompleted },
        { header: 'Tasks total', accessor: (r) => r.tasksTotal },
        // `weightedPipeline` vine din `sales_pipeline.expected_price` (EURO), spre
        // deosebire de venit/marjă, care vin din rapoartele aduse în lei.
        {
          header: 'Pipeline ponderat',
          accessor: (r) => currencyVal(r.weightedPipeline, 'EUR', currency, exchangeRate),
        },
        { header: 'Viteză închidere (zile)', accessor: (r) => r.avgCloseDays },
        { header: 'Tasks la termen %', accessor: (r) => r.tasksOnTimeRate },
        { header: 'Clienți adăugați', accessor: (r) => r.customersAdded },
        { header: 'Conversie TD→Vânzare %', accessor: (r) => r.tdToSaleConversion },
      ],
      'raport_agenti'
    );
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-40 w-full" />
        ))}
      </div>
    );
  }

  const exportButton = (
    <Button variant="outline" size="sm" className="rounded-md" onClick={handleExportCSV}>
      <Download className="h-4 w-4 mr-1.5" />
      CSV
    </Button>
  );

  // ---------- Agent Detail View ----------
  if (selectedAgent && selectedProfile) {
    return (
      <div className="space-y-4">
        {exportSlotRef && createPortal(exportButton, exportSlotRef)}
        <AgentDetailView
          agent={selectedAgent}
          avatarUrl={selectedProfile.avatar_url}
          teamAvg={teamAvg}
          monthlyPerformance={monthlyPerformance}
          staleDeals={staleDealsList}
          pipelineDeals={agentPipelineDeals}
          recentActivity={recentActivity}
          onBack={() => setSelectedAgentId(null)}
        />
      </div>
    );
  }

  // ---------- Team Overview ----------
  return (
    <div className="space-y-4">
      {exportSlotRef && createPortal(exportButton, exportSlotRef)}
      <AgentKPISummary
        activeAgents={totals.activeAgents}
        totalSales={totals.totalSales}
        avgConversion={totals.avgConversion}
        tdCompleted={totals.tdCompleted}
      />
      <LeaderboardTable
        rows={sortedRows}
        sortKey={sortKey}
        sortDir={sortDir}
        onToggleSort={toggleSort}
        onSelectAgent={setSelectedAgentId}
      />
    </div>
  );
};
