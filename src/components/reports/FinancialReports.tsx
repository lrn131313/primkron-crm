import { ArrowDownRight, ArrowUpRight, Download } from 'lucide-react';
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
import { type ReportFilters, useFinancialReport } from '@/hooks/useReportData';
import { currencyVal, exportToCSV, exportToPDF, fmtNum } from '@/lib/reportExport';
import { type Currency, formatCurrency } from '@/pages/reports/ReportsIndex';

interface FinancialReportsProps {
  currency: Currency;
  filters: ReportFilters;
  exportSlotRef?: HTMLDivElement | null;
}

export const FinancialReports = ({ currency, filters, exportSlotRef }: FinancialReportsProps) => {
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

  const fmt = (v: number | null | undefined) => formatCurrency(v, currency);

  const handleExportCSV = () => {
    exportToCSV(
      monthlyData,
      [
        { header: 'Luna', accessor: (r) => r.month },
        { header: 'Venit', accessor: (r) => currencyVal(r.revenue, currency) },
        { header: 'Costuri', accessor: (r) => currencyVal(r.costs, currency) },
        { header: 'Profit', accessor: (r) => currencyVal(r.profit, currency) },
        { header: 'Tranzacții', accessor: (r) => r.count },
      ],
      'raport_financiar'
    );
  };

  const handleExportPDF = () => {
    exportToPDF({
      title: 'Raport Financiar',
      subtitle: 'Primkron CRM',
      currency,
      kpis: [
        { label: 'Venit Total', value: fmt(totalRevenue) },
        { label: 'Cost Total', value: fmt(totalCosts) },
        { label: 'Profit Net', value: fmt(totalProfit) },
        { label: 'Marjă Profit', value: `${profitMarginPct}%` },
        { label: 'Nr. Tranzacții', value: String(totalDeals) },
      ],
      tables: [
        {
          title: 'Detalii Lunare',
          headers: ['Lună', 'Venit', 'Costuri', 'Profit', 'Tranzacții'],
          rows: monthlyData.map((r) => [
            r.month,
            fmtNum(currencyVal(r.revenue, currency)),
            fmtNum(currencyVal(r.costs, currency)),
            fmtNum(currencyVal(r.profit, currency)),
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
    revenue: { label: 'Venit', color: '#3b82f6' },
    costs: { label: 'Costuri', color: '#ef4444' },
    profit: { label: 'Profit', color: '#22c55e' },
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

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="rounded-md border bg-muted/30 px-3 py-2">
          <p className="text-xs text-muted-foreground">Venit Total</p>
          <p className="text-lg font-bold">{fmt(totalRevenue)}</p>
          <div className="flex items-center gap-1 text-xs">
            {revenueChange >= 0 ? (
              <ArrowUpRight className="h-3 w-3 text-green-600 dark:text-green-400" />
            ) : (
              <ArrowDownRight className="h-3 w-3 text-red-600 dark:text-red-400" />
            )}
            <span
              className={
                revenueChange >= 0
                  ? 'text-green-600 dark:text-green-400'
                  : 'text-red-600 dark:text-red-400'
              }
            >
              {revenueChange >= 0 ? '+' : ''}
              {revenueChange}%
            </span>
          </div>
        </div>

        <div className="rounded-md border bg-muted/30 px-3 py-2">
          <p className="text-xs text-muted-foreground">Cost Total</p>
          <p className="text-lg font-bold">{fmt(totalCosts)}</p>
        </div>

        <div className="rounded-md border bg-muted/30 px-3 py-2">
          <p className="text-xs text-muted-foreground">Profit Net</p>
          <p
            className={`text-lg font-bold ${totalProfit >= 0 ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'}`}
          >
            {fmt(totalProfit)}
          </p>
          <div className="flex items-center gap-1 text-xs">
            {profitChange >= 0 ? (
              <ArrowUpRight className="h-3 w-3 text-green-600 dark:text-green-400" />
            ) : (
              <ArrowDownRight className="h-3 w-3 text-red-600 dark:text-red-400" />
            )}
            <span
              className={
                profitChange >= 0
                  ? 'text-green-600 dark:text-green-400'
                  : 'text-red-600 dark:text-red-400'
              }
            >
              {profitChange >= 0 ? '+' : ''}
              {profitChange}%
            </span>
          </div>
        </div>

        <div className="rounded-md border bg-muted/30 px-3 py-2">
          <p className="text-xs text-muted-foreground">Marjă Profit</p>
          <p className="text-lg font-bold">{profitMarginPct}%</p>
          <p className="text-xs text-muted-foreground">Deal size mediu: {fmt(avgDealSize)}</p>
        </div>
      </div>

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
                <XAxis
                  dataKey="month"
                  tick={{ fontSize: 11 }}
                  angle={-45}
                  textAnchor="end"
                  height={80}
                  interval={0}
                />
                <YAxis yAxisId="left" />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Bar yAxisId="left" dataKey="revenue" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                <Bar yAxisId="left" dataKey="costs" fill="#ef4444" radius={[4, 4, 0, 0]} />
                <Line yAxisId="left" dataKey="profit" stroke="#22c55e" strokeWidth={2} dot />
              </ComposedChart>
            </ChartContainer>
          ) : (
            <p className="text-muted-foreground text-center py-8">Nu există date financiare.</p>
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
                <TableHead className="text-right">Venit</TableHead>
                <TableHead className="text-right">Costuri</TableHead>
                <TableHead className="text-right">Profit</TableHead>
                <TableHead className="text-right">Marjă %</TableHead>
                <TableHead className="text-right">Tranzacții</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {monthlyData.map((row) => {
                const marginPct =
                  row.revenue > 0 ? Math.round((row.profit / row.revenue) * 100) : 0;
                return (
                  <TableRow key={row.month} className="hover:bg-muted/50">
                    <TableCell className="font-medium">{row.month}</TableCell>
                    <TableCell className="text-right">{fmt(row.revenue)}</TableCell>
                    <TableCell className="text-right">{fmt(row.costs)}</TableCell>
                    <TableCell className="text-right">
                      <span
                        className={
                          row.profit >= 0
                            ? 'text-green-600 dark:text-green-400'
                            : 'text-red-600 dark:text-red-400'
                        }
                      >
                        {fmt(row.profit)}
                      </span>
                    </TableCell>
                    <TableCell className="text-right">
                      <Badge
                        variant="outline"
                        className={`rounded-md ${marginPct >= 15 ? 'bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800' : marginPct >= 5 ? 'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800' : 'bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800'}`}
                      >
                        {marginPct}%
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">{row.count}</TableCell>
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
                  <TableCell className="text-right">{fmt(totals.revenue)}</TableCell>
                  <TableCell className="text-right">{fmt(totals.costs)}</TableCell>
                  <TableCell className="text-right">
                    <span
                      className={
                        totals.profit >= 0
                          ? 'text-green-600 dark:text-green-400'
                          : 'text-red-600 dark:text-red-400'
                      }
                    >
                      {fmt(totals.profit)}
                    </span>
                  </TableCell>
                  <TableCell className="text-right">
                    <Badge
                      variant="outline"
                      className={`rounded-md ${profitMarginPct >= 15 ? 'bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800' : profitMarginPct >= 5 ? 'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800' : 'bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800'}`}
                    >
                      {profitMarginPct}%
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">{totals.count}</TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
};
