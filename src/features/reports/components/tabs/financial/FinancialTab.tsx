import { BarChart3, Download, Euro, Percent, TrendingUp, Wallet } from 'lucide-react';
import { createPortal } from 'react-dom';
import { Bar, CartesianGrid, ComposedChart, Line, XAxis, YAxis } from 'recharts';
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
import { REPORT_CHART_PALETTE } from '@/features/reports/chartPalette';
import { EmptyState } from '@/features/reports/components/_shared/EmptyState';
import { KpiStrip } from '@/features/reports/components/_shared/KpiStrip';
import { KpiTrendRow } from '@/features/reports/components/_shared/KpiTrendRow';
import { type ReportFilters, useFinancialReport } from '@/hooks/useReportData';
import { currencyVal, exportToCSV, fmtNum } from '@/lib/csvExport';
import { exportToPDF } from '@/lib/pdfExport';

interface FinancialTabProps {
  filters: ReportFilters;
  exportSlotRef?: HTMLDivElement | null;
}

export const FinancialTab = ({ filters, exportSlotRef }: FinancialTabProps) => {
  const { currency, exchangeRate } = useCurrency();
  const {
    totalRevenue,
    totalCosts,
    totalProfit,
    profitMarginPct,
    avgDealSize,
    totalDeals,
    monthlyData,
    revenueChange,
    profitChange,
    isLoading,
  } = useFinancialReport(filters);

  const fmt = useCurrencyFormat();

  const handleExportCSV = () => {
    exportToCSV(
      monthlyData,
      [
        { header: 'Luna', accessor: (r) => r.month },
        { header: 'Venit', accessor: (r) => currencyVal(r.revenue, 'RON', currency, exchangeRate) },
        { header: 'Costuri', accessor: (r) => currencyVal(r.costs, 'RON', currency, exchangeRate) },
        { header: 'Profit', accessor: (r) => currencyVal(r.profit, 'RON', currency, exchangeRate) },
        { header: 'Tranzacții', accessor: (r) => r.count },
      ],
      'raport_financiar'
    );
  };

  const handleExportPDF = async () => {
    await exportToPDF({
      title: 'Raport Financiar',
      subtitle: 'Primkron CRM',
      currency,
      kpis: [
        { label: 'Venit Total', value: fmt(totalRevenue, 'RON') },
        { label: 'Cost Total', value: fmt(totalCosts, 'RON') },
        { label: 'Profit Net', value: fmt(totalProfit, 'RON') },
        { label: 'Marjă Profit', value: `${profitMarginPct}%` },
        { label: 'Nr. Tranzacții', value: String(totalDeals) },
      ],
      tables: [
        {
          title: 'Detalii Lunare',
          headers: ['Lună', 'Venit', 'Costuri', 'Profit', 'Tranzacții'],
          rows: monthlyData.map((r) => [
            r.month,
            fmtNum(currencyVal(r.revenue, 'RON', currency, exchangeRate)),
            fmtNum(currencyVal(r.costs, 'RON', currency, exchangeRate)),
            fmtNum(currencyVal(r.profit, 'RON', currency, exchangeRate)),
            r.count,
          ]),
        },
      ],
    });
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-64 w-full" />
        ))}
      </div>
    );
  }

  const chartConfig = {
    revenue: { label: 'Venit', color: REPORT_CHART_PALETTE[0] },
    costs: { label: 'Costuri', color: REPORT_CHART_PALETTE[3] },
    profit: { label: 'Profit', color: REPORT_CHART_PALETTE[2] },
  };

  const totals = monthlyData.reduce(
    (acc, r) => ({
      revenue: acc.revenue + r.revenue,
      costs: acc.costs + r.costs,
      profit: acc.profit + r.profit,
      count: acc.count + r.count,
    }),
    { revenue: 0, costs: 0, profit: 0, count: 0 }
  );

  // Delta helpers for KpiTrendRow
  const lastMonth = monthlyData[monthlyData.length - 1];
  const prevMonth = monthlyData[monthlyData.length - 2];
  const revDelta =
    prevMonth && prevMonth.revenue > 0
      ? Math.round(((lastMonth.revenue - prevMonth.revenue) / prevMonth.revenue) * 100)
      : null;
  const profDelta =
    prevMonth && prevMonth.profit !== 0
      ? Math.round(((lastMonth.profit - prevMonth.profit) / Math.abs(prevMonth.profit)) * 100)
      : null;
  const marginDelta =
    prevMonth && prevMonth.revenue > 0
      ? (() => {
          const prevMargin = Math.round((prevMonth.profit / prevMonth.revenue) * 100);
          const lastMargin =
            lastMonth.revenue > 0 ? Math.round((lastMonth.profit / lastMonth.revenue) * 100) : 0;
          return lastMargin - prevMargin;
        })()
      : null;

  const exportButtons = (
    <>
      <Button size="sm" variant="outline" className="rounded-md" onClick={handleExportCSV}>
        <Download className="h-4 w-4 mr-1" /> CSV
      </Button>
      <Button size="sm" variant="outline" className="rounded-md" onClick={handleExportPDF}>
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

      {/* KPI Strip — 5 cards */}
      <KpiStrip
        cards={[
          {
            icon: Euro,
            iconColor: 'text-emerald-600',
            iconBg: 'bg-emerald-100 dark:bg-emerald-950',
            value: fmt(totalRevenue, 'RON'),
            label: `Venit Total${revenueChange !== 0 ? ` (${revenueChange >= 0 ? '+' : ''}${revenueChange}%)` : ''}`,
          },
          {
            icon: Wallet,
            iconColor: 'text-red-600',
            iconBg: 'bg-red-100 dark:bg-red-950',
            value: fmt(totalCosts, 'RON'),
            label: 'Cost Total',
          },
          {
            icon: TrendingUp,
            iconColor: 'text-blue-600',
            iconBg: 'bg-blue-100 dark:bg-blue-950',
            value: fmt(totalProfit, 'RON'),
            label: `Profit Net${profitChange !== 0 ? ` (${profitChange >= 0 ? '+' : ''}${profitChange}%)` : ''}`,
          },
          {
            icon: Percent,
            iconColor: 'text-amber-600',
            iconBg: 'bg-amber-100 dark:bg-amber-950',
            value: `${profitMarginPct}%`,
            label: 'Marjă Profit',
          },
          {
            icon: BarChart3,
            iconColor: 'text-violet-600',
            iconBg: 'bg-violet-100 dark:bg-violet-950',
            value: fmt(avgDealSize, 'RON'),
            label: 'Deal Size Mediu',
          },
        ]}
      />

      {/* KpiTrendRow — 3 sparkline cards when monthly data available */}
      {monthlyData.length >= 2 && (
        <KpiTrendRow
          title="Trend lunar"
          cards={[
            {
              label: 'Venit lunar',
              value: lastMonth ? fmt(lastMonth.revenue, 'RON') : '—',
              deltaPct: revDelta,
              sparkline: monthlyData.map((m) => m.revenue),
              sparkColor: REPORT_CHART_PALETTE[0],
            },
            {
              label: 'Profit lunar',
              value: lastMonth ? fmt(lastMonth.profit, 'RON') : '—',
              deltaPct: profDelta,
              sparkline: monthlyData.map((m) => m.profit),
              sparkColor: REPORT_CHART_PALETTE[2],
            },
            {
              label: 'Marjă lunară',
              value:
                lastMonth && lastMonth.revenue > 0
                  ? `${Math.round((lastMonth.profit / lastMonth.revenue) * 100)}%`
                  : '—',
              deltaPct: marginDelta,
              sparkline: monthlyData.map((m) =>
                m.revenue > 0 ? Math.round((m.profit / m.revenue) * 100) : 0
              ),
              sparkColor: REPORT_CHART_PALETTE[4],
            },
          ]}
        />
      )}

      {/* Revenue vs Cost vs Profit Chart */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Evoluție Venit vs Costuri vs Profit</CardTitle>
        </CardHeader>
        <CardContent>
          {monthlyData.some((r) => r.revenue > 0 || r.costs > 0) ? (
            <ChartContainer config={chartConfig} className="h-[300px] w-full">
              <ComposedChart data={monthlyData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis yAxisId="left" />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Bar
                  yAxisId="left"
                  dataKey="revenue"
                  fill={REPORT_CHART_PALETTE[0]}
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  yAxisId="left"
                  dataKey="costs"
                  fill={REPORT_CHART_PALETTE[3]}
                  radius={[4, 4, 0, 0]}
                />
                <Line
                  yAxisId="left"
                  dataKey="profit"
                  stroke={REPORT_CHART_PALETTE[2]}
                  strokeWidth={2}
                  dot
                />
              </ComposedChart>
            </ChartContainer>
          ) : (
            <EmptyState
              icon={TrendingUp}
              title="Nu există date financiare"
              description="Selectează o altă perioadă sau adaugă vânzări pentru a vedea evoluția."
            />
          )}
        </CardContent>
      </Card>

      {/* Monthly Breakdown Table */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Detalii Lunare</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <Table className="table-fixed w-full">
            <TableHeader className="sticky top-0 z-10 bg-muted/40">
              <TableRow className="[&>th]:py-1.5 [&>th]:text-[12.5px]">
                <TableHead>Lună</TableHead>
                <TableHead className="">Venit</TableHead>
                <TableHead className="">Costuri</TableHead>
                <TableHead className="">Profit</TableHead>
                <TableHead className="">Marjă %</TableHead>
                <TableHead className="">Tranzacții</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {monthlyData.map((row) => {
                const marginPct =
                  row.revenue > 0 ? Math.round((row.profit / row.revenue) * 100) : 0;
                return (
                  <TableRow key={row.month} className="hover:bg-muted/50">
                    <TableCell className="font-medium">{row.month}</TableCell>
                    <TableCell className="">{fmt(row.revenue, 'RON')}</TableCell>
                    <TableCell className="">{fmt(row.costs, 'RON')}</TableCell>
                    <TableCell className="">
                      <span
                        className={
                          row.profit >= 0
                            ? 'text-green-600 dark:text-green-400'
                            : 'text-red-600 dark:text-red-400'
                        }
                      >
                        {fmt(row.profit, 'RON')}
                      </span>
                    </TableCell>
                    <TableCell className="">
                      <Badge
                        variant="outline"
                        className={`rounded-md ${marginPct >= 15 ? 'bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800' : marginPct >= 5 ? 'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800' : 'bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800'}`}
                      >
                        {marginPct}%
                      </Badge>
                    </TableCell>
                    <TableCell className="">{row.count}</TableCell>
                  </TableRow>
                );
              })}
              {monthlyData.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground">
                    Nu există date.
                  </TableCell>
                </TableRow>
              )}
              {monthlyData.length > 0 && (
                <TableRow className="border-t-2 font-bold hover:bg-muted/50">
                  <TableCell>Total</TableCell>
                  <TableCell className="">{fmt(totals.revenue, 'RON')}</TableCell>
                  <TableCell className="">{fmt(totals.costs, 'RON')}</TableCell>
                  <TableCell className="">
                    <span
                      className={
                        totals.profit >= 0
                          ? 'text-green-600 dark:text-green-400'
                          : 'text-red-600 dark:text-red-400'
                      }
                    >
                      {fmt(totals.profit, 'RON')}
                    </span>
                  </TableCell>
                  <TableCell className="">
                    <Badge
                      variant="outline"
                      className={`rounded-md ${profitMarginPct >= 15 ? 'bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800' : profitMarginPct >= 5 ? 'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800' : 'bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800'}`}
                    >
                      {profitMarginPct}%
                    </Badge>
                  </TableCell>
                  <TableCell className="">{totals.count}</TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
};
