import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ArrowLeft, ArrowUpDown, Download, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useCurrency, useCurrencyFormat } from '@/contexts/CurrencyContext';
import { useAuth } from '@/hooks/useAuth';
import { type ReportFilters, useAllCars, useProfiles, useSalesReport } from '@/hooks/useReportData';
import { supabase } from '@/integrations/supabase/client';
import { currencyVal, exportToCSV } from '@/lib/csvExport';
import { safeFormatDate } from '@/lib/utils';

// ---------- types ----------

interface AgentReportsProps {
  filters: ReportFilters;
  exportSlotRef?: HTMLDivElement | null;
}

interface AgentRow {
  agentId: string;
  agentName: string;
  avatarUrl: string | null;
  salesCount: number;
  totalRevenue: number;
  totalMargin: number;
  avgMargin: number;
  dealsOpen: number;
  dealsWon: number;
  dealsTotal: number;
  conversionRate: number;
  testDriveCount: number;
  testDriveCompleted: number;
  testDriveInterested: number;
  tasksTotal: number;
  tasksCompleted: number;
  tasksCompletionRate: number;
  avgCloseDays: number;
  weightedPipeline: number;
  staleDeals: number;
  tasksOnTime: number;
  tasksOnTimeRate: number;
  customersAdded: number;
  tdToSaleConversion: number;
}

interface PipelineDeal {
  id: string;
  assigned_to: string | null;
  stage: string;
  expected_price: number | null;
  deal_name: string | null;
  probability_percentage: number | null;
  follow_up_date: string | null;
  created_at: string;
  closed_date: string | null;
  car_id: string | null;
}

interface TestDriveRow {
  id: string;
  assigned_agent_id: string | null;
  status: string | null;
  test_drive_interested: boolean | null;
  test_drive_date: string | null;
  car_id: string | null;
}

interface TaskRow {
  id: string;
  assigned_to: string | null;
  status: string | null;
  due_date: string | null;
  created_at: string;
  completed_at: string | null;
}

type SortKey =
  | 'agentName'
  | 'salesCount'
  | 'totalRevenue'
  | 'totalMargin'
  | 'dealsOpen'
  | 'conversionRate'
  | 'testDriveCount'
  | 'tasksCompleted'
  | 'weightedPipeline'
  | 'customersAdded';

// ---------- helpers ----------

const inRange = (dateStr: string | null | undefined, from: Date | null, to: Date | null) => {
  if (!dateStr) return false; // exclude records with missing dates from filtered metrics
  const d = new Date(dateStr);
  if (from && d < from) return false;
  if (to && d > to) return false;
  return true;
};

const initials = (name: string) =>
  name
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

// ---------- component ----------

export const AgentReports = ({ filters, exportSlotRef }: AgentReportsProps) => {
  const { currency } = useCurrency();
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
        .limit(10000);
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
        .limit(10000);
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
        .limit(10000);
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
        .limit(10000);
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

        // Tasks on time — completed_at vs due_date (created_at is meaningless: always ≤ due by definition)
        const completedTasksList = agentTasks.filter((t) => t.status === 'completed');
        const tasksOnTime = completedTasksList.filter((t) => {
          if (!t.due_date) return true; // no deadline = never late
          if (!t.completed_at) return false; // completed but no completion date = data bug, count as late
          const completed = new Date(t.completed_at);
          const due = new Date(t.due_date);
          return completed <= due;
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

        // TD → Sale conversion
        const interestedTDs = agentTDs.filter((t) => t.test_drive_interested === true);
        const tdCarIds = new Set(interestedTDs.map((t) => t.car_id).filter(Boolean));
        const wonCarIds = new Set(
          agentDeals.filter((d) => d.stage === 'castigat' && d.car_id).map((d) => d.car_id)
        );
        const tdConverted = [...tdCarIds].filter((carId) => wonCarIds.has(carId)).length;
        const tdToSaleConversion =
          interestedTDs.length > 0 ? Math.round((tdConverted / interestedTDs.length) * 100) : 0;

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

  const agentPipelineDeals = useMemo(() => {
    if (!selectedAgentId) return [];
    const pipeline = pipelineQ.data || [];
    return pipeline
      .filter(
        (d) => d.assigned_to === selectedAgentId && d.stage !== 'castigat' && d.stage !== 'pierdut'
      )
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  }, [selectedAgentId, pipelineQ.data]);

  // Stale deals detail list for selected agent
  const staleDealsList = useMemo(() => {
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

  const recentActivity = useMemo(() => {
    if (!selectedAgentId) return [];
    const pipeline = pipelineQ.data || [];
    const testDrives = testDrivesQ.data || [];

    const items: { type: string; label: string; date: string }[] = [];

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
  const monthlyPerformance = useMemo(() => {
    if (!selectedAgentId) return [];
    const pipeline = pipelineQ.data || [];
    const months: { month: string; deals: number; testDrives: number }[] = [];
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
        { header: 'Venituri', accessor: (r) => currencyVal(r.totalRevenue, currency) },
        { header: 'Marjă', accessor: (r) => currencyVal(r.totalMargin, currency) },
        { header: 'Deals deschise', accessor: (r) => r.dealsOpen },
        { header: 'Rată conversie %', accessor: (r) => r.conversionRate },
        { header: 'Test drives', accessor: (r) => r.testDriveCount },
        { header: 'Tasks finalizate', accessor: (r) => r.tasksCompleted },
        { header: 'Tasks total', accessor: (r) => r.tasksTotal },
        { header: 'Pipeline ponderat', accessor: (r) => currencyVal(r.weightedPipeline, currency) },
        {
          header: 'Viteză închidere (zile)',
          accessor: (r) => r.avgCloseDays,
        },
        { header: 'Tasks la termen %', accessor: (r) => r.tasksOnTimeRate },
        {
          header: 'Clienți adăugați',
          accessor: (r) => r.customersAdded,
        },
        {
          header: 'Conversie TD→Vânzare %',
          accessor: (r) => r.tdToSaleConversion,
        },
      ],
      'raport_agenti'
    );
  };

  const fmt = useCurrencyFormat();

  if (isLoading) {
    return (
      <div className="space-y-4">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-40 w-full" />
        ))}
      </div>
    );
  }

  // ---------- Comparison indicator ----------
  const CompareIndicator = ({
    value,
    avg,
    suffix = '',
    inverse = false,
  }: {
    value: number;
    avg: number;
    suffix?: string;
    inverse?: boolean;
  }) => {
    if (avg === 0) return null;
    const diff = Math.round(((value - avg) / avg) * 100);
    if (diff === 0) return <span className="text-xs text-muted-foreground ml-1">= medie</span>;
    const isGood = inverse ? diff < 0 : diff > 0;
    return (
      <span className={`text-xs ml-1 ${isGood ? 'text-green-600' : 'text-red-500'}`}>
        {diff > 0 ? '\u2191' : '\u2193'} {Math.abs(diff)}%{suffix}
      </span>
    );
  };

  // ---------- Agent Detail View ----------
  if (selectedAgent && selectedProfile) {
    return (
      <div className="space-y-4">
        {/* Export portal */}
        {exportSlotRef &&
          createPortal(
            <Button variant="outline" size="sm" className="rounded-md" onClick={handleExportCSV}>
              <Download className="h-4 w-4 mr-1.5" />
              CSV
            </Button>,
            exportSlotRef
          )}

        {/* Back button */}
        <Button
          variant="ghost"
          size="sm"
          className="rounded-md"
          onClick={() => setSelectedAgentId(null)}
        >
          <ArrowLeft className="h-4 w-4 mr-1.5" />
          Înapoi la echipă
        </Button>

        {/* Agent header card */}
        <Card className="rounded-md">
          <CardContent className="flex items-center gap-4 pt-6">
            <Avatar className="h-16 w-16">
              {selectedProfile.avatar_url && (
                <AvatarImage src={selectedProfile.avatar_url} alt={selectedAgent.agentName} />
              )}
              <AvatarFallback className="text-lg">
                {initials(selectedAgent.agentName)}
              </AvatarFallback>
            </Avatar>
            <div>
              <h2 className="text-xl font-semibold">{selectedAgent.agentName}</h2>
              <p className="text-sm text-muted-foreground">Agent vânzări</p>
            </div>
          </CardContent>
        </Card>

        {/* 10 KPI cards */}
        <div className="grid gap-3 grid-cols-2 md:grid-cols-5">
          <Card className="rounded-md">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Vânzări</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold">
                {selectedAgent.salesCount}
                <CompareIndicator value={selectedAgent.salesCount} avg={teamAvg.salesCount} />
              </p>
            </CardContent>
          </Card>
          <Card className="rounded-md">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Venituri</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold">
                {fmt(selectedAgent.totalRevenue)}
                <CompareIndicator value={selectedAgent.totalRevenue} avg={teamAvg.totalRevenue} />
              </p>
            </CardContent>
          </Card>
          <Card className="rounded-md">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Marjă medie
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold">
                {fmt(selectedAgent.avgMargin)}
                <CompareIndicator value={selectedAgent.avgMargin} avg={teamAvg.avgMargin} />
              </p>
            </CardContent>
          </Card>
          <Card className="rounded-md">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Rată conversie
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold">
                {selectedAgent.conversionRate}%
                <CompareIndicator
                  value={selectedAgent.conversionRate}
                  avg={teamAvg.conversionRate}
                />
              </p>
            </CardContent>
          </Card>
          <Card className="rounded-md">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Viteză închidere
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold">
                {selectedAgent.avgCloseDays}{' '}
                <span className="text-sm font-normal text-muted-foreground">zile</span>
                <CompareIndicator
                  value={selectedAgent.avgCloseDays}
                  avg={teamAvg.avgCloseDays}
                  inverse
                />
              </p>
            </CardContent>
          </Card>
          <Card className="rounded-md">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Pipeline ponderat
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold">{fmt(selectedAgent.weightedPipeline)}</p>
            </CardContent>
          </Card>
          <Card className="rounded-md">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Test drives
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold">
                {selectedAgent.testDriveCount}
                <CompareIndicator
                  value={selectedAgent.testDriveCount}
                  avg={teamAvg.testDriveCount}
                />
              </p>
            </CardContent>
          </Card>
          <Card className="rounded-md">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Tasks la termen
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold">
                {selectedAgent.tasksOnTimeRate}%{' '}
                <span className="text-sm font-normal text-muted-foreground">
                  ({selectedAgent.tasksOnTime}/{selectedAgent.tasksCompleted})
                </span>
              </p>
            </CardContent>
          </Card>
          <Card className="rounded-md">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Clienți adăugați
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold">
                {selectedAgent.customersAdded}
                <CompareIndicator
                  value={selectedAgent.customersAdded}
                  avg={teamAvg.customersAdded}
                />
              </p>
            </CardContent>
          </Card>
          <Card className="rounded-md">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Deals stagnante
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p
                className={`text-2xl font-bold ${
                  selectedAgent.staleDeals > 3
                    ? 'text-red-500'
                    : selectedAgent.staleDeals > 0
                      ? 'text-amber-500'
                      : ''
                }`}
              >
                {selectedAgent.staleDeals}
              </p>
            </CardContent>
          </Card>
          <Card className="rounded-md">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Conversie TD→Vânzare
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold">
                {selectedAgent.tdToSaleConversion}%
                <CompareIndicator
                  value={selectedAgent.tdToSaleConversion}
                  avg={teamAvg.tdToSaleConversion}
                />
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Performance trend */}
        {monthlyPerformance.length > 0 && (
          <Card className="rounded-md">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Performanță — Ultimele 6 luni</CardTitle>
            </CardHeader>
            <CardContent>
              <ChartContainer
                config={{
                  deals: { label: 'Deals câștigate', color: '#22c55e' },
                  testDrives: { label: 'Test drives', color: '#3b82f6' },
                }}
                className="h-[250px] w-full"
              >
                <BarChart data={monthlyPerformance}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                  <YAxis allowDecimals={false} />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Bar dataKey="deals" fill="#22c55e" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="testDrives" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ChartContainer>
            </CardContent>
          </Card>
        )}

        {/* Stale deals warning */}
        {staleDealsList.length > 0 && (
          <Card className="rounded-md border-amber-300 bg-amber-50 dark:bg-amber-950/20 dark:border-amber-700">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                <AlertTriangle className="h-4 w-4" />
                Deals stagnante ({staleDealsList.length})
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="space-y-1">
                {staleDealsList.map((d) => (
                  <li key={d.id} className="text-sm flex items-center justify-between">
                    <span className="font-medium">{d.name}</span>
                    <span className="text-muted-foreground">
                      {d.daysSince} zile fără activitate
                    </span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}

        {/* Active pipeline table */}
        <Card className="rounded-md">
          <CardHeader>
            <CardTitle className="text-base">Pipeline activ</CardTitle>
          </CardHeader>
          <CardContent>
            {agentPipelineDeals.length === 0 ? (
              <p className="text-sm text-muted-foreground py-4 text-center">
                Niciun deal activ în pipeline.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="bg-muted/40 rounded-md text-sm">Deal</TableHead>
                    <TableHead className="bg-muted/40 rounded-md text-sm">Etapă</TableHead>
                    <TableHead className="bg-muted/40 rounded-md text-sm text-right">
                      Preț estimat
                    </TableHead>
                    <TableHead className="bg-muted/40 rounded-md text-sm text-right">
                      Probabilitate
                    </TableHead>
                    <TableHead className="bg-muted/40 rounded-md text-sm">Follow-up</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {agentPipelineDeals.map((d) => (
                    <TableRow key={d.id}>
                      <TableCell className="text-sm font-medium">
                        {d.deal_name || 'Deal fără nume'}
                      </TableCell>
                      <TableCell className="text-sm">{d.stage}</TableCell>
                      <TableCell className="text-sm text-right">
                        {d.expected_price ? fmt(d.expected_price) : '—'}
                      </TableCell>
                      <TableCell className="text-sm text-right">
                        {d.probability_percentage != null ? `${d.probability_percentage}%` : '—'}
                      </TableCell>
                      <TableCell className="text-sm">
                        {safeFormatDate(d.follow_up_date, 'd MMM yyyy') || '—'}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        {/* Recent activity */}
        <Card className="rounded-md">
          <CardHeader>
            <CardTitle className="text-base">Activitate recentă</CardTitle>
          </CardHeader>
          <CardContent>
            {recentActivity.length === 0 ? (
              <p className="text-sm text-muted-foreground py-4 text-center">
                Nicio activitate recentă.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="bg-muted/40 rounded-md text-sm">Tip</TableHead>
                    <TableHead className="bg-muted/40 rounded-md text-sm">Detalii</TableHead>
                    <TableHead className="bg-muted/40 rounded-md text-sm">Data</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {recentActivity.map((item, i) => (
                    <TableRow key={i}>
                      <TableCell className="text-sm">{item.type}</TableCell>
                      <TableCell className="text-sm">{item.label}</TableCell>
                      <TableCell className="text-sm">
                        {safeFormatDate(item.date, 'd MMM yyyy') || '—'}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  // ---------- Team Overview ----------
  return (
    <div className="space-y-4">
      {/* Export portal */}
      {exportSlotRef &&
        createPortal(
          <Button variant="outline" size="sm" className="rounded-md" onClick={handleExportCSV}>
            <Download className="h-4 w-4 mr-1.5" />
            CSV
          </Button>,
          exportSlotRef
        )}

      {/* KPI cards */}
      <div className="grid gap-3 grid-cols-2 md:grid-cols-4">
        <Card className="rounded-md">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Agenți activi
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold flex items-center gap-2">
              <Users className="h-5 w-5 text-muted-foreground" />
              {totals.activeAgents}
            </p>
          </CardContent>
        </Card>
        <Card className="rounded-md">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Total vânzări
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{totals.totalSales}</p>
          </CardContent>
        </Card>
        <Card className="rounded-md">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Rată conversie medie
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{totals.avgConversion}%</p>
          </CardContent>
        </Card>
        <Card className="rounded-md">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Test drives finalizate
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{totals.tdCompleted}</p>
          </CardContent>
        </Card>
      </div>

      {/* Leaderboard table */}
      <Card className="rounded-md">
        <CardHeader>
          <CardTitle className="text-base">Clasament agenți</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="bg-muted/40 rounded-md text-sm">
                  <button
                    type="button"
                    className="flex items-center gap-1"
                    onClick={() => toggleSort('agentName')}
                  >
                    Agent
                    <ArrowUpDown className="h-3.5 w-3.5" />
                  </button>
                </TableHead>
                <TableHead className="bg-muted/40 rounded-md text-sm text-right">
                  <button
                    type="button"
                    className="flex items-center gap-1 ml-auto"
                    onClick={() => toggleSort('salesCount')}
                  >
                    Vânzări
                    <ArrowUpDown className="h-3.5 w-3.5" />
                  </button>
                </TableHead>
                <TableHead className="bg-muted/40 rounded-md text-sm text-right">
                  <button
                    type="button"
                    className="flex items-center gap-1 ml-auto"
                    onClick={() => toggleSort('totalRevenue')}
                  >
                    Venituri
                    <ArrowUpDown className="h-3.5 w-3.5" />
                  </button>
                </TableHead>
                <TableHead className="bg-muted/40 rounded-md text-sm text-right">
                  <button
                    type="button"
                    className="flex items-center gap-1 ml-auto"
                    onClick={() => toggleSort('totalMargin')}
                  >
                    Marjă
                    <ArrowUpDown className="h-3.5 w-3.5" />
                  </button>
                </TableHead>
                <TableHead className="bg-muted/40 rounded-md text-sm text-right">
                  <button
                    type="button"
                    className="flex items-center gap-1 ml-auto"
                    onClick={() => toggleSort('dealsOpen')}
                  >
                    Deals deschise
                    <ArrowUpDown className="h-3.5 w-3.5" />
                  </button>
                </TableHead>
                <TableHead className="bg-muted/40 rounded-md text-sm text-right">
                  <button
                    type="button"
                    className="flex items-center gap-1 ml-auto"
                    onClick={() => toggleSort('weightedPipeline')}
                  >
                    Pipeline ponderat
                    <ArrowUpDown className="h-3.5 w-3.5" />
                  </button>
                </TableHead>
                <TableHead className="bg-muted/40 rounded-md text-sm text-right">
                  <button
                    type="button"
                    className="flex items-center gap-1 ml-auto"
                    onClick={() => toggleSort('conversionRate')}
                  >
                    Rată conversie
                    <ArrowUpDown className="h-3.5 w-3.5" />
                  </button>
                </TableHead>
                <TableHead className="bg-muted/40 rounded-md text-sm text-right">
                  <button
                    type="button"
                    className="flex items-center gap-1 ml-auto"
                    onClick={() => toggleSort('testDriveCount')}
                  >
                    Test drives
                    <ArrowUpDown className="h-3.5 w-3.5" />
                  </button>
                </TableHead>
                <TableHead className="bg-muted/40 rounded-md text-sm text-right">
                  <button
                    type="button"
                    className="flex items-center gap-1 ml-auto"
                    onClick={() => toggleSort('tasksCompleted')}
                  >
                    Tasks finalizate
                    <ArrowUpDown className="h-3.5 w-3.5" />
                  </button>
                </TableHead>
                <TableHead className="bg-muted/40 rounded-md text-sm text-right">
                  <button
                    type="button"
                    className="flex items-center gap-1 ml-auto"
                    onClick={() => toggleSort('customersAdded')}
                  >
                    Clienți
                    <ArrowUpDown className="h-3.5 w-3.5" />
                  </button>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sortedRows.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={10}
                    className="text-center text-sm text-muted-foreground py-8"
                  >
                    Niciun agent găsit.
                  </TableCell>
                </TableRow>
              ) : (
                sortedRows.map((row) => (
                  <TableRow key={row.agentId} className="cursor-pointer hover:bg-muted/30">
                    <TableCell>
                      <button
                        type="button"
                        className="flex items-center gap-2 text-sm font-medium hover:underline"
                        onClick={() => setSelectedAgentId(row.agentId)}
                      >
                        <Avatar className="h-7 w-7">
                          {row.avatarUrl && <AvatarImage src={row.avatarUrl} alt={row.agentName} />}
                          <AvatarFallback className="text-xs">
                            {initials(row.agentName)}
                          </AvatarFallback>
                        </Avatar>
                        {row.agentName}
                      </button>
                    </TableCell>
                    <TableCell className="text-sm text-right">{row.salesCount}</TableCell>
                    <TableCell className="text-sm text-right">{fmt(row.totalRevenue)}</TableCell>
                    <TableCell className="text-sm text-right">{fmt(row.totalMargin)}</TableCell>
                    <TableCell className="text-sm text-right">{row.dealsOpen}</TableCell>
                    <TableCell className="text-sm text-right">
                      {fmt(row.weightedPipeline)}
                    </TableCell>
                    <TableCell className="text-sm text-right">{row.conversionRate}%</TableCell>
                    <TableCell className="text-sm text-right">{row.testDriveCount}</TableCell>
                    <TableCell className="text-sm text-right">
                      {row.tasksCompleted}/{row.tasksTotal}
                    </TableCell>
                    <TableCell className="text-sm text-right">{row.customersAdded}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
};
