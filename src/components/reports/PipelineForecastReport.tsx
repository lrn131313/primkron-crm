import { ArrowRight, Clock, Download, Target, TrendingUp } from 'lucide-react';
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
import { usePipelineForecast } from '@/hooks/useReportData';
import { currencyVal, exportToPDF, fmtNum } from '@/lib/reportExport';
import { type Currency, formatCurrency } from '@/pages/reports/ReportsIndex';

interface PipelineForecastReportProps {
  currency: Currency;
  exportSlotRef?: HTMLDivElement | null;
}

export const PipelineForecastReport = ({
  currency,
  exportSlotRef,
}: PipelineForecastReportProps) => {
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
  } = usePipelineForecast();

  const fmt = (v: number | null | undefined) => formatCurrency(v, currency);

  if (isLoading) {
    return (
      <div className="space-y-4">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-64 w-full" />
        ))}
      </div>
    );
  }

  const handleExportPDF = () => {
    exportToPDF({
      title: 'Raport Pipeline & Forecast',
      subtitle: 'Primkron CRM',
      currency,
      kpis: [
        { label: 'Valoare Pipeline', value: fmt(totalPipelineValue) },
        { label: 'Valoare Ponderată', value: fmt(totalWeightedValue) },
        { label: 'Rată Câștig', value: `${winRate}%` },
        { label: 'Ciclu Mediu', value: `${avgCycleTimeDays} zile` },
        { label: 'Deal Mediu', value: fmt(avgDealSize) },
      ],
      tables: [
        {
          title: 'Pipeline per Stagiu',
          headers: ['Stagiu', 'Deal-uri', 'Valoare', 'Ponderată', 'Zile Medii', 'Prob.'],
          rows: stageMetrics.map((m) => [
            m.label,
            m.dealCount,
            fmtNum(currencyVal(m.totalValue, currency)),
            fmtNum(currencyVal(m.weightedValue, currency)),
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
    won: { label: 'Câștigate', color: '#22c55e' },
    lost: { label: 'Pierdute', color: '#ef4444' },
    revenue: { label: 'Venit', color: '#3b82f6' },
  };

  const stageChartConfig = {
    totalValue: { label: 'Valoare Totală', color: '#94a3b8' },
    weightedValue: { label: 'Valoare Ponderată', color: '#3b82f6' },
  };

  // Currency-converted datasets for charts
  const cv = (v: number) => currencyVal(v, currency);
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

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <div className="rounded-md border bg-muted/30 px-3 py-2">
          <p className="text-xs text-muted-foreground">Valoare Pipeline</p>
          <p className="text-lg font-bold">{fmt(totalPipelineValue)}</p>
          <p className="text-xs text-muted-foreground">{totalActiveDeals} deal-uri active</p>
        </div>
        <div className="rounded-md border bg-muted/30 px-3 py-2">
          <p className="text-xs text-muted-foreground">Valoare Ponderată</p>
          <p className="text-lg font-bold text-blue-600 dark:text-blue-400">
            {fmt(totalWeightedValue)}
          </p>
          <p className="text-xs text-muted-foreground">Ponderat cu probabilitate</p>
        </div>
        <div className="rounded-md border bg-muted/30 px-3 py-2">
          <p className="text-xs text-muted-foreground">Rată Câștig (12 luni)</p>
          <p
            className={`text-lg font-bold ${winRate >= 30 ? 'text-green-600 dark:text-green-400' : winRate >= 15 ? 'text-amber-600 dark:text-amber-400' : 'text-red-600 dark:text-red-400'}`}
          >
            {winRate}%
          </p>
          <p className="text-xs text-muted-foreground">
            Ultimele 90 zile: {dealsWonLast90} câștigate / {dealsLostLast90} pierdute
          </p>
        </div>
        <div className="rounded-md border bg-muted/30 px-3 py-2">
          <p className="text-xs text-muted-foreground">Ciclu Mediu Vânzare</p>
          <p className="text-lg font-bold">{avgCycleTimeDays} zile</p>
          <p className="text-xs text-muted-foreground">De la creare la câștig</p>
        </div>
        <div className="rounded-md border bg-muted/30 px-3 py-2">
          <p className="text-xs text-muted-foreground">Deal Mediu (câștigat)</p>
          <p className="text-lg font-bold">{fmt(avgDealSize)}</p>
        </div>
      </div>

      {!hasData ? (
        <Card>
          <CardContent className="py-16">
            <div className="text-center">
              <div className="mx-auto w-fit rounded-full bg-muted p-4">
                <TrendingUp className="h-12 w-12 text-muted-foreground" />
              </div>
              <p className="mt-4 text-lg font-semibold">Nu există deal-uri în pipeline</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Adaugă deal-uri în pipeline pentru a vedea previziunile.
              </p>
            </div>
          </CardContent>
        </Card>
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
                  <XAxis
                    dataKey="label"
                    angle={-45}
                    textAnchor="end"
                    height={80}
                    interval={0}
                    tick={{ fontSize: 11 }}
                  />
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
                    <TableHead className="text-right">Deal-uri</TableHead>
                    <TableHead className="text-right">Valoare</TableHead>
                    <TableHead className="text-right">Ponderată</TableHead>
                    <TableHead className="text-right">Zile Medii</TableHead>
                    <TableHead className="text-right">Probabilitate</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {stageMetrics.map((m) => (
                    <TableRow key={m.stage} className="hover:bg-muted/50">
                      <TableCell className="font-medium">{m.label}</TableCell>
                      <TableCell className="text-right">{m.dealCount}</TableCell>
                      <TableCell className="text-right">{fmt(m.totalValue)}</TableCell>
                      <TableCell className="text-right text-blue-600 dark:text-blue-400">
                        {fmt(m.weightedValue)}
                      </TableCell>
                      <TableCell className="text-right">{m.avgDaysInStage}</TableCell>
                      <TableCell className="text-right">
                        <Badge variant="outline" className="rounded-md">
                          {m.probability}%
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                  {stageMetrics.length > 0 && (
                    <TableRow className="font-semibold border-t-2">
                      <TableCell>Total</TableCell>
                      <TableCell className="text-right">{totalActiveDeals}</TableCell>
                      <TableCell className="text-right">{fmt(totalPipelineValue)}</TableCell>
                      <TableCell className="text-right text-blue-600 dark:text-blue-400">
                        {fmt(totalWeightedValue)}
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
                  <XAxis
                    dataKey="month"
                    angle={-45}
                    textAnchor="end"
                    height={80}
                    interval={0}
                    tick={{ fontSize: 11 }}
                  />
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
