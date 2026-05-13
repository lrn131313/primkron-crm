import { Download, MessageSquare, Phone, TrendingUp, Trophy, Users } from 'lucide-react';
import { createPortal } from 'react-dom';
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, XAxis, YAxis } from 'recharts';
import { Badge } from '@/components/ui/badge';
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
import { useCurrency } from '@/contexts/CurrencyContext';
import { REPORT_CHART_PALETTE } from '@/features/reports/chartPalette';
import { KpiStrip } from '@/features/reports/components/_shared/KpiStrip';
import { type ReportFilters, useLeadReport } from '@/hooks/useReportData';
import { exportToCSV } from '@/lib/csvExport';
import { exportToPDF } from '@/lib/pdfExport';
import { LeadFunnelSection } from './LeadFunnelSection';

interface LeadsTabProps {
  filters: ReportFilters;
  exportSlotRef?: HTMLDivElement | null;
}

const conversionChartConfig = {
  rate: { label: 'Rată Conversie %', color: REPORT_CHART_PALETTE[0] },
};

export const LeadsTab = ({ filters, exportSlotRef }: LeadsTabProps) => {
  const { currency } = useCurrency();
  const {
    totalLeads,
    converted,
    lost,
    conversionRate,
    conversionPie,
    agentConversion,
    leadSourcePerf,
    isLoading,
  } = useLeadReport(filters);

  if (isLoading) {
    return (
      <div className="space-y-4">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-64 w-full" />
        ))}
      </div>
    );
  }

  const handleExportAgentCSV = () => {
    exportToCSV(
      agentConversion,
      [
        { header: 'Agent', accessor: (r) => r.agentName },
        { header: 'Total Lead-uri', accessor: (r) => r.total },
        { header: 'Convertite', accessor: (r) => r.converted },
        { header: 'Rată Conversie %', accessor: (r) => r.rate },
      ],
      'raport_leaduri_agenti'
    );
  };

  const handleExportSourceCSV = () => {
    exportToCSV(
      leadSourcePerf,
      [
        { header: 'Sursă', accessor: (r) => r.source },
        { header: 'Total Lead-uri', accessor: (r) => r.total },
        { header: 'Convertite', accessor: (r) => r.converted },
        { header: 'Rată Conversie %', accessor: (r) => r.rate },
      ],
      'raport_leaduri_surse'
    );
  };

  const handleExportPDF = async () => {
    await exportToPDF({
      title: 'Raport Lead-uri',
      subtitle: 'Primkron CRM',
      currency,
      kpis: [
        { label: 'Total Lead-uri', value: String(totalLeads) },
        { label: 'Câștigate', value: String(converted) },
        { label: 'Pierdute', value: String(lost) },
        { label: 'Rată Conversie', value: `${conversionRate}%` },
      ],
      tables: [
        {
          title: 'Conversie per Agent',
          headers: ['Agent', 'Total', 'Convertite', 'Rată %'],
          rows: agentConversion.map((r) => [r.agentName, r.total, r.converted, `${r.rate}%`]),
        },
        {
          title: 'Performanță per Sursă',
          headers: ['Sursă', 'Total', 'Convertite', 'Rată %'],
          rows: leadSourcePerf.map((r) => [r.source, r.total, r.converted, `${r.rate}%`]),
        },
      ],
    });
  };

  const exportButtons = (
    <>
      <Button variant="outline" size="sm" className="rounded-md" onClick={handleExportAgentCSV}>
        <Download className="h-4 w-4 mr-1" /> CSV Agenți
      </Button>
      <Button variant="outline" size="sm" className="rounded-md" onClick={handleExportSourceCSV}>
        <Download className="h-4 w-4 mr-1" /> CSV Surse
      </Button>
      <Button variant="outline" size="sm" className="rounded-md" onClick={handleExportPDF}>
        <Download className="h-4 w-4 mr-1" /> PDF
      </Button>
    </>
  );

  return (
    <div className="space-y-6">
      {exportSlotRef ? (
        createPortal(exportButtons, exportSlotRef)
      ) : (
        <div className="flex justify-end gap-2">{exportButtons}</div>
      )}
      {/* KPI Summary */}
      <KpiStrip
        cards={[
          {
            icon: Users,
            iconBg: 'bg-blue-100 dark:bg-blue-950',
            iconColor: 'text-blue-700 dark:text-blue-300',
            value: totalLeads,
            label: 'Total lead-uri',
          },
          {
            icon: Phone,
            iconBg: 'bg-emerald-100 dark:bg-emerald-950',
            iconColor: 'text-emerald-700 dark:text-emerald-300',
            value: converted,
            label: 'Câștigate',
          },
          {
            icon: TrendingUp,
            iconBg: 'bg-violet-100 dark:bg-violet-950',
            iconColor: 'text-violet-700 dark:text-violet-300',
            value: `${conversionRate}%`,
            label: 'Rată conversie',
          },
          {
            icon: Trophy,
            iconBg: 'bg-amber-100 dark:bg-amber-950',
            iconColor: 'text-amber-700 dark:text-amber-300',
            value: lost,
            label: 'Pierdute',
          },
          {
            icon: MessageSquare,
            iconBg: 'bg-pink-100 dark:bg-pink-950',
            iconColor: 'text-pink-700 dark:text-pink-300',
            value: totalLeads - converted - lost,
            label: 'În curs',
          },
        ]}
      />

      {/* Raport 4: Conversie Lead — PieChart */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Distribuție Conversie Lead-uri</CardTitle>
        </CardHeader>
        <CardContent>
          {conversionPie.length > 0 ? (
            <>
              <ChartContainer
                config={{ value: { label: 'Lead-uri' } }}
                className="h-[300px] w-full mx-auto max-w-md"
              >
                <PieChart>
                  <Pie
                    data={conversionPie}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={100}
                    label={({ name, percent }) =>
                      percent >= 0.05 ? `${name} ${(percent * 100).toFixed(0)}%` : ''
                    }
                    labelLine={true}
                  >
                    {conversionPie.map((entry, i) => (
                      <Cell key={i} fill={entry.fill} />
                    ))}
                  </Pie>
                  <ChartTooltip
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const entry = payload[0];
                      return (
                        <div className="rounded-md border bg-background px-3 py-2 shadow-sm">
                          <p className="text-sm font-medium">{entry.name}</p>
                          <p className="text-sm text-muted-foreground">{entry.value} lead-uri</p>
                        </div>
                      );
                    }}
                  />
                </PieChart>
              </ChartContainer>
              <div className="flex flex-wrap justify-center gap-x-4 gap-y-1.5 mt-2">
                {conversionPie.map((item) => (
                  <div
                    key={item.name}
                    className="flex items-center gap-1.5 text-xs text-muted-foreground"
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: item.fill }}
                    />
                    {item.name}: {item.value}
                  </div>
                ))}
              </div>
            </>
          ) : (
            <p className="text-muted-foreground text-center py-8">Nu există lead-uri.</p>
          )}
        </CardContent>
      </Card>

      {/* Raport 8: Conversie per Agent */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Rată Conversie per Agent</CardTitle>
        </CardHeader>
        <CardContent>
          {agentConversion.length > 0 ? (
            <ChartContainer config={conversionChartConfig} className="h-[300px] w-full">
              <BarChart data={agentConversion}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="agentName" />
                <YAxis domain={[0, 100]} />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Bar dataKey="rate" fill={REPORT_CHART_PALETTE[0]} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ChartContainer>
          ) : (
            <p className="text-muted-foreground text-center py-16">Nu există date.</p>
          )}
          <Table className="table-fixed w-full mt-4">
            <TableHeader className="sticky top-0 z-10 bg-muted/40">
              <TableRow className="[&>th]:py-1.5 [&>th]:text-[12.5px]">
                <TableHead>Agent</TableHead>
                <TableHead className="text-right">Total Lead-uri</TableHead>
                <TableHead className="text-right">Convertite</TableHead>
                <TableHead className="text-right">Rată %</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {agentConversion.map((row) => {
                const rate = row.rate ?? 0;
                return (
                  <TableRow key={row.agentId} className="hover:bg-muted/50">
                    <TableCell className="font-medium">{row.agentName}</TableCell>
                    <TableCell className="text-right">{row.total}</TableCell>
                    <TableCell className="text-right">{row.converted}</TableCell>
                    <TableCell className="text-right">
                      <Badge
                        variant="outline"
                        className={`rounded-md ${rate >= 20 ? 'bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800' : rate >= 10 ? 'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800' : 'bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800'}`}
                      >
                        {rate}%
                      </Badge>
                    </TableCell>
                  </TableRow>
                );
              })}
              {agentConversion.length === 0 && (
                <TableRow>
                  <TableCell colSpan={4} className="text-center text-muted-foreground">
                    Nu există date.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Raport 11: Performanță Sursă Lead */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Performanță per Sursă Lead</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <Table className="table-fixed w-full">
            <TableHeader className="sticky top-0 z-10 bg-muted/40">
              <TableRow className="[&>th]:py-1.5 [&>th]:text-[12.5px]">
                <TableHead>Sursă</TableHead>
                <TableHead className="text-right">Total Lead-uri</TableHead>
                <TableHead className="text-right">Convertite</TableHead>
                <TableHead className="text-right">Rată Conversie</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {leadSourcePerf.map((row) => {
                const rate = row.rate ?? 0;
                return (
                  <TableRow key={row.source} className="hover:bg-muted/50">
                    <TableCell className="font-medium">{row.source}</TableCell>
                    <TableCell className="text-right">{row.total}</TableCell>
                    <TableCell className="text-right">{row.converted}</TableCell>
                    <TableCell className="text-right">
                      <Badge
                        variant="outline"
                        className={`rounded-md ${rate >= 20 ? 'bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800' : rate >= 10 ? 'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800' : 'bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800'}`}
                      >
                        {rate}%
                      </Badge>
                    </TableCell>
                  </TableRow>
                );
              })}
              {leadSourcePerf.length === 0 && (
                <TableRow>
                  <TableCell colSpan={4} className="text-center text-muted-foreground">
                    Nu există date.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Lead Funnel Section */}
      <LeadFunnelSection filters={filters} />
    </div>
  );
};
