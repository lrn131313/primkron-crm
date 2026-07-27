import {
  ArrowRight,
  Clock,
  Download,
  Euro,
  Percent,
  Target,
  TrendingUp,
  Users,
} from 'lucide-react';
import { createPortal } from 'react-dom';
import { Bar, BarChart, CartesianGrid, ComposedChart, Line, XAxis, YAxis } from 'recharts';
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
import { useCurrency, useCurrencyFormat } from '@/contexts/CurrencyContext';
import { pickColor, REPORT_SEMANTIC } from '@/features/reports/chartPalette';
import { EmptyState } from '@/features/reports/components/_shared/EmptyState';
import { KpiStrip } from '@/features/reports/components/_shared/KpiStrip';
import { type ReportFilters, usePipelineForecast } from '@/hooks/useReportData';
import { currencyVal, fmtNum } from '@/lib/csvExport';
import { exportToPDF } from '@/lib/pdfExport';

interface PipelineForecastTabProps {
  filters?: ReportFilters;
  exportSlotRef?: HTMLDivElement | null;
}

export const PipelineForecastTab = ({ filters, exportSlotRef }: PipelineForecastTabProps) => {
  const { currency, exchangeRate } = useCurrency();
  const {
    stageMetrics,
    conversions,
    totalPipelineValue,
    totalWeightedValue,
    avgCycleTimeDays,
    winRate,
    dealsWonLast90,
    dealsLostLast90,
    avgDealSize,
    monthlyVelocity,
    isLoading,
  } = usePipelineForecast(filters);

  const fmt = useCurrencyFormat();

  if (isLoading) {
    return (
      <div className="space-y-4">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-64 w-full" />
        ))}
      </div>
    );
  }

  const handleExportPDF = async () => {
    await exportToPDF({
      title: 'Raport Pipeline & Forecast',
      subtitle: 'Primkron CRM',
      currency,
      kpis: [
        { label: 'Valoare Pipeline', value: fmt(totalPipelineValue, 'EUR') },
        { label: 'Valoare Ponderată', value: fmt(totalWeightedValue, 'EUR') },
        { label: 'Rată Câștig', value: `${winRate}%` },
        { label: 'Ciclu Mediu', value: `${avgCycleTimeDays} zile` },
        { label: 'Deal Mediu', value: fmt(avgDealSize, 'EUR') },
      ],
      tables: [
        {
          title: 'Pipeline per Stagiu',
          headers: ['Stagiu', 'Deal-uri', 'Valoare', 'Ponderată', 'Zile Medii', 'Prob.'],
          rows: stageMetrics.map((m) => [
            m.label,
            m.dealCount,
            fmtNum(currencyVal(m.totalValue, 'EUR', currency, exchangeRate)),
            fmtNum(currencyVal(m.weightedValue, 'EUR', currency, exchangeRate)),
            m.avgDaysInStage,
            `${m.probability}%`,
          ]),
        },
        {
          title: 'Rata Conversie per Stagiu',
          headers: ['Din', 'Către', 'Conversii', 'Total', 'Rată'],
          rows: conversions.map((c) => [
            c.fromLabel,
            c.toLabel,
            c.count,
            c.totalFromStage,
            `${c.rate}%`,
          ]),
        },
      ],
    });
  };

  const totalActiveDeals = stageMetrics.reduce((s, m) => s + m.dealCount, 0);
  const hasData = totalActiveDeals > 0 || dealsWonLast90 > 0 || dealsLostLast90 > 0;

  const velocityConfig = {
    won: { label: 'Câștigate', color: REPORT_SEMANTIC.won },
    lost: { label: 'Pierdute', color: REPORT_SEMANTIC.lost },
    revenue: { label: 'Venit', color: pickColor(0) },
  };

  const stageChartConfig = {
    totalValue: { label: 'Valoare Totală', color: REPORT_SEMANTIC.neutral },
    weightedValue: { label: 'Valoare Ponderată', color: pickColor(0) },
  };

  // Currency-converted datasets for charts
  const cv = (v: number) => currencyVal(v, 'EUR', currency, exchangeRate);
  const stageChartData = stageMetrics.map((m) => ({
    ...m,
    totalValue: cv(m.totalValue),
    weightedValue: cv(m.weightedValue),
  }));
  const velocityChartData = monthlyVelocity.map((m) => ({
    ...m,
    revenue: cv(m.revenue),
  }));

  const exportButtons = (
    <Button variant="outline" size="sm" className="rounded-md" onClick={handleExportPDF}>
      <Download className="h-4 w-4 mr-1" /> PDF
    </Button>
  );

  return (
    <div className="space-y-6">
      {exportSlotRef ? (
        createPortal(exportButtons, exportSlotRef)
      ) : (
        <div className="flex justify-end gap-2">{exportButtons}</div>
      )}

      {/* KPI Strip */}
      <KpiStrip
        cards={[
          {
            icon: Users,
            iconColor: 'text-blue-600',
            iconBg: 'bg-blue-100 dark:bg-blue-950',
            value: totalActiveDeals,
            label: 'Deal-uri active',
          },
          {
            icon: Euro,
            iconColor: 'text-emerald-600',
            iconBg: 'bg-emerald-100 dark:bg-emerald-950',
            value: fmt(totalWeightedValue, 'EUR'),
            label: 'Valoare așteptată',
          },
          {
            icon: Percent,
            iconColor: 'text-amber-600',
            iconBg: 'bg-amber-100 dark:bg-amber-950',
            value: `${winRate}%`,
            label: 'Rată câștig',
          },
          {
            icon: Clock,
            iconColor: 'text-violet-600',
            iconBg: 'bg-violet-100 dark:bg-violet-950',
            value: `${avgCycleTimeDays} zile`,
            label: 'Ciclu mediu',
          },
        ]}
      />

      {!hasData ? (
        <EmptyState
          icon={TrendingUp}
          title="Nu există deal-uri în pipeline"
          description="Adaugă deal-uri în pipeline pentru a vedea previziunile."
        />
      ) : (
        <>
          {/* Pipeline per Stage Chart */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <Target className="h-4 w-4 text-muted-foreground" />
                Pipeline per Stagiu
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ChartContainer config={stageChartConfig} className="h-[300px] w-full">
                <BarChart data={stageChartData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="label" />
                  <YAxis />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Bar
                    dataKey="totalValue"
                    fill="var(--color-totalValue)"
                    radius={[4, 4, 0, 0]}
                    name="Valoare Totală"
                  />
                  <Bar
                    dataKey="weightedValue"
                    fill="var(--color-weightedValue)"
                    radius={[4, 4, 0, 0]}
                    name="Valoare Ponderată"
                  />
                </BarChart>
              </ChartContainer>
            </CardContent>
          </Card>

          {/* Stage Details Table */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Detalii per Stagiu</CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <Table className="table-fixed w-full">
                <TableHeader className="sticky top-0 z-10 bg-muted/40">
                  <TableRow className="[&>th]:py-1.5 [&>th]:text-[12.5px]">
                    <TableHead>Stagiu</TableHead>
                    <TableHead className="">Deal-uri</TableHead>
                    <TableHead className="">Valoare</TableHead>
                    <TableHead className="">Ponderată</TableHead>
                    <TableHead className="">Zile Medii</TableHead>
                    <TableHead className="">Probabilitate</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {stageMetrics.map((m) => (
                    <TableRow key={m.stage} className="hover:bg-muted/50">
                      <TableCell className="font-medium">{m.label}</TableCell>
                      <TableCell className="">{m.dealCount}</TableCell>
                      <TableCell className="">{fmt(m.totalValue, 'EUR')}</TableCell>
                      <TableCell className="text-blue-600 dark:text-blue-400">
                        {fmt(m.weightedValue, 'EUR')}
                      </TableCell>
                      <TableCell className="">{m.avgDaysInStage}</TableCell>
                      <TableCell className="">
                        <Badge variant="outline" className="rounded-md">
                          {m.probability}%
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                  {stageMetrics.length > 0 && (
                    <TableRow className="font-semibold border-t-2">
                      <TableCell>Total</TableCell>
                      <TableCell className="">{totalActiveDeals}</TableCell>
                      <TableCell className="">{fmt(totalPipelineValue, 'EUR')}</TableCell>
                      <TableCell className="text-blue-600 dark:text-blue-400">
                        {fmt(totalWeightedValue, 'EUR')}
                      </TableCell>
                      <TableCell />
                      <TableCell />
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          {/* Stage Conversion Funnel */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <ArrowRight className="h-4 w-4 text-muted-foreground" />
                Rata Conversie între Stagii
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {conversions.map((c) => (
                  <div key={`${c.fromStage}-${c.toStage}`} className="flex items-center gap-3">
                    <div className="flex items-center gap-2 min-w-[200px] sm:min-w-[260px]">
                      <span className="text-sm font-medium">{c.fromLabel}</span>
                      <ArrowRight className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                      <span className="text-sm font-medium">{c.toLabel}</span>
                    </div>
                    <div className="flex-1 flex items-center gap-2">
                      <div className="bg-muted rounded-md h-5 flex-1 overflow-hidden">
                        <div
                          className="bg-blue-500 dark:bg-blue-400 h-5 rounded-md transition-all"
                          style={{ width: `${Math.min(c.rate, 100)}%` }}
                        />
                      </div>
                      <span className="text-xs font-medium whitespace-nowrap w-24 text-right">
                        {c.rate}% ({c.count}/{c.totalFromStage})
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Monthly Velocity */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <Clock className="h-4 w-4 text-muted-foreground" />
                Viteză Pipeline (ultimele 6 luni)
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ChartContainer config={velocityConfig} className="h-[300px] w-full">
                <ComposedChart data={velocityChartData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="month" />
                  <YAxis yAxisId="left" />
                  <YAxis yAxisId="right" orientation="right" />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Bar
                    yAxisId="left"
                    dataKey="won"
                    fill="var(--color-won)"
                    radius={[4, 4, 0, 0]}
                    name="Câștigate"
                  />
                  <Bar
                    yAxisId="left"
                    dataKey="lost"
                    fill="var(--color-lost)"
                    radius={[4, 4, 0, 0]}
                    name="Pierdute"
                  />
                  <Line
                    yAxisId="right"
                    type="monotone"
                    dataKey="revenue"
                    stroke="var(--color-revenue)"
                    strokeWidth={2}
                    dot={{ r: 3 }}
                    name="Venit"
                  />
                </ComposedChart>
              </ChartContainer>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
};
