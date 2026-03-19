import { ArrowLeft, ArrowUpDown, Download, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useQuery } from '@tanstack/react-query';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useAuth } from '@/hooks/useAuth';
import { type ReportFilters, useProfiles, useSalesReport } from '@/hooks/useReportData';
import { supabase } from '@/integrations/supabase/client';
import { currencyVal, exportToCSV } from '@/lib/reportExport';
import { safeFormatDate } from '@/lib/utils';
import { type Currency, formatCurrency } from '@/pages/reports/ReportsIndex';

// ---------- types ----------

interface AgentReportsProps {
  currency: Currency;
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
}

interface TestDriveRow {
  id: string;
  assigned_agent_id: string | null;
  status: string | null;
  test_drive_interested: boolean | null;
  test_drive_date: string | null;
}

interface TaskRow {
  id: string;
  assigned_to: string | null;
  status: string | null;
  due_date: string | null;
  created_at: string;
}

type SortKey =
  | 'agentName'
  | 'salesCount'
  | 'totalRevenue'
  | 'totalMargin'
  | 'dealsOpen'
  | 'conversionRate'
  | 'testDriveCount'
  | 'tasksCompleted';

// ---------- helpers ----------

const inRange = (dateStr: string | null | undefined, from: Date | null, to: Date | null) => {
  if (!dateStr) return true; // include if no date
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

export const AgentReports = ({ currency, filters, exportSlotRef }: AgentReportsProps) => {
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;
  const profilesQ = useProfiles();
  const profiles = profilesQ.data || [];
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
          'id, assigned_to, stage, expected_price, deal_name, probability_percentage, follow_up_date, created_at, closed_date'
        )
        .eq('dealership_id', dealershipId!)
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
        .select('id, assigned_agent_id, status, test_drive_interested, test_drive_date')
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
        .select('id, assigned_to, status, due_date, created_at')
        .eq('dealership_id', dealershipId!)
        .limit(10000);
      return (data || []) as TaskRow[];
    },
    enabled: !!dealershipId,
    staleTime: 5 * 60_000,
  });

  const isLoading =
    salesLoading ||
    profilesQ.isLoading ||
    pipelineQ.isLoading ||
    testDrivesQ.isLoading ||
    tasksQ.isLoading;

  // Build agent rows
  const agentRows = useMemo(() => {
    const pipeline = pipelineQ.data || [];
    const testDrives = testDrivesQ.data || [];
    const tasks = tasksQ.data || [];
    const salesMap = new Map(agentSales.map((a) => [a.agentId, a]));

    // Filter by date range
    const filteredPipeline = pipeline.filter((d) =>
      inRange(d.created_at, filters.from, filters.to)
    );
    const filteredTestDrives = testDrives.filter((t) =>
      inRange(t.test_drive_date, filters.from, filters.to)
    );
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
        };
      });

    return rows;
  }, [profiles, agentSales, pipelineQ.data, testDrivesQ.data, tasksQ.data, filters]);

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
      ],
      'raport_agenti'
    );
  };

  const fmt = (v: number | null | undefined) => formatCurrency(v, currency);

  if (isLoading) {
    return (
      <div className="space-y-4">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-40 w-full" />
        ))}
      </div>
    );
  }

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

        {/* 6 KPI cards */}
        <div className="grid gap-3 grid-cols-2 md:grid-cols-3 lg:grid-cols-6">
          <Card className="rounded-md">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Vânzări</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold">{selectedAgent.salesCount}</p>
            </CardContent>
          </Card>
          <Card className="rounded-md">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Venituri</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold">{fmt(selectedAgent.totalRevenue)}</p>
            </CardContent>
          </Card>
          <Card className="rounded-md">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Marjă medie
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold">{fmt(selectedAgent.avgMargin)}</p>
            </CardContent>
          </Card>
          <Card className="rounded-md">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Deals activi
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold">{selectedAgent.dealsOpen}</p>
            </CardContent>
          </Card>
          <Card className="rounded-md">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Test drives
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold">{selectedAgent.testDriveCount}</p>
            </CardContent>
          </Card>
          <Card className="rounded-md">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Tasks completate
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold">
                {selectedAgent.tasksCompleted}/{selectedAgent.tasksTotal}
              </p>
            </CardContent>
          </Card>
        </div>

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
              </TableRow>
            </TableHeader>
            <TableBody>
              {sortedRows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-center text-sm text-muted-foreground py-8">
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
                    <TableCell className="text-sm text-right">{row.conversionRate}%</TableCell>
                    <TableCell className="text-sm text-right">{row.testDriveCount}</TableCell>
                    <TableCell className="text-sm text-right">
                      {row.tasksCompleted}/{row.tasksTotal}
                    </TableCell>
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
