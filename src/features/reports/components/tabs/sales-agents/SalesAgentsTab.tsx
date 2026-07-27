import { BarChart2, Crown, Download, Euro, Percent, TrendingUp } from 'lucide-react';
import { createPortal } from 'react-dom';
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts';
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
import { type ReportFilters, useSalesReport } from '@/hooks/useReportData';
import { currencyVal, exportToCSV, fmtNum } from '@/lib/csvExport';
import { exportToPDF } from '@/lib/pdfExport';

interface SalesAgentsTabProps {
  filters: ReportFilters;
  exportSlotRef?: HTMLDivElement | null;
}

export const SalesAgentsTab = ({ filters, exportSlotRef }: SalesAgentsTabProps) => {
  const { currency, exchangeRate } = useCurrency();
  const { marginRows, agentSales, isLoading } = useSalesReport(filters);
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

  const totalRevenue = agentSales.reduce((s, a) => s + a.totalRevenue, 0);
  const totalMargin = agentSales.reduce((s, a) => s + a.totalMargin, 0);
  const totalSales = agentSales.reduce((s, a) => s + a.salesCount, 0);

  const handleExportCSV = () => {
    exportToCSV(
      agentSales,
      [
        { header: 'Agent', accessor: (r) => r.agentName },
        { header: 'Vânzări', accessor: (r) => r.salesCount },
        {
          header: 'Venit Total',
          accessor: (r) => currencyVal(r.totalRevenue, 'RON', currency, exchangeRate),
        },
        {
          header: 'Marjă Totală',
          accessor: (r) => currencyVal(r.totalMargin, 'RON', currency, exchangeRate),
        },
        {
          header: 'Marjă Medie',
          accessor: (r) => currencyVal(r.avgMargin, 'RON', currency, exchangeRate),
        },
        { header: 'Marjă %', accessor: (r) => r.marginPct },
        { header: 'Discount Mediu %', accessor: (r) => r.avgDiscountPct },
      ],
      'raport_vanzari'
    );
  };

  const handleExportPDF = async () => {
    await exportToPDF({
      title: 'Raport Vânzări & Agenți',
      subtitle: 'Primkron CRM',
      currency,
      kpis: [
        { label: 'Venit Total', value: fmt(totalRevenue, 'RON') },
        { label: 'Marjă Totală', value: fmt(totalMargin, 'RON') },
        { label: 'Contracte Semnate', value: String(totalSales) },
        {
          label: 'Marjă Medie',
          value: totalSales > 0 ? fmt(totalMargin / totalSales, 'RON') : '0',
        },
      ],
      tables: [
        {
          title: 'Profitabilitate per Agent',
          headers: ['Agent', 'Vânzări', 'Venit', 'Marjă', 'Marjă %'],
          rows: agentSales.map((a) => [
            a.agentName,
            a.salesCount,
            fmtNum(currencyVal(a.totalRevenue, 'RON', currency, exchangeRate)),
            fmtNum(currencyVal(a.totalMargin, 'RON', currency, exchangeRate)),
            `${a.marginPct}%`,
          ]),
        },
        {
          title: 'Marjă per Mașină',
          headers: ['Mașină', 'Preț Vânzare', 'Cost', 'Marjă', '%'],
          rows: marginRows
            .slice(0, 50)
            .map((r) => [
              r.carLabel,
              fmtNum(currencyVal(r.salePriceRon, 'RON', currency, exchangeRate)),
              fmtNum(currencyVal(r.totalCostRon, 'RON', currency, exchangeRate)),
              fmtNum(currencyVal(r.marginRon, 'RON', currency, exchangeRate)),
              r.marginPct == null ? '—' : `${r.marginPct}%`,
            ]),
        },
      ],
    });
  };

  const marginChartConfig = {
    margin: { label: 'Marjă', color: REPORT_SEMANTIC.won },
  };

  const salesChartConfig = {
    salesCount: { label: 'Vânzări', color: pickColor(0) },
    totalRevenue: { label: 'Venit', color: pickColor(3) },
  };

  const exportButtons = (
    <>
      <Button variant="outline" size="sm" className="rounded-md" onClick={handleExportCSV}>
        <Download className="h-4 w-4 mr-1" /> CSV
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
            icon: TrendingUp,
            iconColor: 'text-blue-600',
            iconBg: 'bg-blue-100 dark:bg-blue-950',
            value: String(totalSales),
            label: 'Total vânzări',
          },
          {
            icon: Euro,
            iconColor: 'text-emerald-600',
            iconBg: 'bg-emerald-100 dark:bg-emerald-950',
            value: fmt(totalRevenue, 'RON'),
            label: 'Venit total',
          },
          {
            icon: Percent,
            iconColor: 'text-amber-600',
            iconBg: 'bg-amber-100 dark:bg-amber-950',
            value: totalSales > 0 ? `${((totalMargin / totalRevenue) * 100).toFixed(1)}%` : '0%',
            label: 'Marjă medie %',
          },
          {
            icon: Crown,
            iconColor: 'text-violet-600',
            iconBg: 'bg-violet-100 dark:bg-violet-950',
            value:
              agentSales.length > 0
                ? agentSales.reduce((best, a) => (a.salesCount > best.salesCount ? a : best))
                    .agentName
                : '—',
            label: 'Best agent',
          },
          {
            icon: BarChart2,
            iconColor: 'text-cyan-600',
            iconBg: 'bg-cyan-100 dark:bg-cyan-950',
            value: totalSales > 0 ? fmt(totalRevenue / totalSales, 'RON') : fmt(0, 'RON'),
            label: 'Avg deal size',
          },
        ]}
      />

      {/* Raport 5: Marjă per mașină vândută */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Marjă per Mașină Vândută</CardTitle>
        </CardHeader>
        <CardContent>
          {marginRows.length > 0 ? (
            <ChartContainer config={marginChartConfig} className="h-[300px] w-full">
              <BarChart data={marginRows.slice(0, 20)}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis
                  dataKey="carLabel"
                  angle={-45}
                  textAnchor="end"
                  height={80}
                  tick={{ fontSize: 11 }}
                />
                <YAxis />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Bar dataKey="marginRon" fill={REPORT_SEMANTIC.won} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ChartContainer>
          ) : (
            <EmptyState title="Nu există contracte semnate." />
          )}
          <Table className="table-fixed w-full mt-4">
            <TableHeader className="sticky top-0 z-10 bg-muted/40">
              <TableRow className="[&>th]:py-1.5 [&>th]:text-[12.5px]">
                <TableHead>Mașină</TableHead>
                <TableHead className="">Preț Vânzare</TableHead>
                <TableHead className="">Cost Total</TableHead>
                <TableHead className="">Marjă</TableHead>
                <TableHead className="">%</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {marginRows.slice(0, 20).map((row) => (
                <TableRow key={row.contractId} className="hover:bg-muted/50">
                  <TableCell className="font-medium truncate">{row.carLabel}</TableCell>
                  {/* Ambele în LEI: `useSalesReport` aduce `sale_price` din euro în lei,
                      ca să poată fi scăzut din `cost_at_signing`, care e deja în lei. */}
                  <TableCell className="">{fmt(row.salePriceRon, 'RON')}</TableCell>
                  <TableCell className="">{fmt(row.totalCostRon, 'RON')}</TableCell>
                  <TableCell className="">
                    <span
                      className={
                        (row.marginRon ?? 0) >= 0
                          ? 'text-green-600 dark:text-green-400'
                          : 'text-red-600 dark:text-red-400'
                      }
                    >
                      {fmt(row.marginRon, 'RON')}
                    </span>
                  </TableCell>
                  <TableCell className="">
                    <Badge
                      variant="outline"
                      className={`rounded-md ${row.marginPct == null ? 'bg-muted text-muted-foreground border-border' : row.marginPct >= 10 ? 'bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800' : row.marginPct >= 0 ? 'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800' : 'bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800'}`}
                    >
                      {row.marginPct == null ? '—' : `${row.marginPct}%`}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Raport 6: Vânzări per Agent */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Vânzări per Agent</CardTitle>
        </CardHeader>
        <CardContent>
          {agentSales.length > 0 ? (
            <ChartContainer config={salesChartConfig} className="h-[300px] w-full">
              <BarChart data={agentSales}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="agentName" />
                <YAxis yAxisId="left" />
                <YAxis yAxisId="right" orientation="right" />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Bar
                  yAxisId="left"
                  dataKey="salesCount"
                  fill={pickColor(0)}
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  yAxisId="right"
                  dataKey="totalRevenue"
                  fill={pickColor(3)}
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ChartContainer>
          ) : (
            <EmptyState title="Nu există date." />
          )}
        </CardContent>
      </Card>

      {/* Raport 7: Profitabilitate per Agent */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Profitabilitate per Agent</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <Table className="table-fixed w-full">
            <TableHeader className="sticky top-0 z-10 bg-muted/40">
              <TableRow className="[&>th]:py-1.5 [&>th]:text-[12.5px]">
                <TableHead>Agent</TableHead>
                <TableHead className="">Vânzări</TableHead>
                <TableHead className="">Venit Total</TableHead>
                <TableHead className="">Marjă Totală</TableHead>
                <TableHead className="">Marjă Medie</TableHead>
                <TableHead className="">Marjă %</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {agentSales.map((agent) => (
                <TableRow key={agent.agentId} className="hover:bg-muted/50">
                  <TableCell className="font-medium">{agent.agentName}</TableCell>
                  <TableCell className="">{agent.salesCount}</TableCell>
                  <TableCell className="">{fmt(agent.totalRevenue, 'RON')}</TableCell>
                  <TableCell className="">
                    <span
                      className={
                        agent.totalMargin >= 0
                          ? 'text-green-600 dark:text-green-400'
                          : 'text-red-600 dark:text-red-400'
                      }
                    >
                      {fmt(agent.totalMargin, 'RON')}
                    </span>
                  </TableCell>
                  <TableCell className="">{fmt(agent.avgMargin, 'RON')}</TableCell>
                  <TableCell className="">
                    <Badge
                      variant="outline"
                      className={`rounded-md ${agent.marginPct >= 10 ? 'bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800' : agent.marginPct >= 0 ? 'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800' : 'bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800'}`}
                    >
                      {agent.marginPct}%
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
              {agentSales.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground">
                    Nu există date.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Raport 12: Discount Mediu per Agent */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Discount Mediu per Agent</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <Table className="table-fixed w-full">
            <TableHeader className="sticky top-0 z-10 bg-muted/40">
              <TableRow className="[&>th]:py-1.5 [&>th]:text-[12.5px]">
                <TableHead>Agent</TableHead>
                <TableHead className="">Discount Mediu</TableHead>
                <TableHead className="">Discount %</TableHead>
                <TableHead className="">Impact Total Marjă</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {agentSales.map((agent) => (
                <TableRow key={agent.agentId} className="hover:bg-muted/50">
                  <TableCell className="font-medium">{agent.agentName}</TableCell>
                  <TableCell className="">{fmt(agent.avgDiscount, 'RON')}</TableCell>
                  <TableCell className="">
                    <Badge
                      variant="outline"
                      className={`rounded-md ${agent.avgDiscountPct <= 3 ? 'bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800' : agent.avgDiscountPct <= 7 ? 'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800' : 'bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800'}`}
                    >
                      {agent.avgDiscountPct}%
                    </Badge>
                  </TableCell>
                  <TableCell className="text-red-600 dark:text-red-400">
                    {agent.discountImpact > 0
                      ? `-${fmt(agent.discountImpact, 'RON')}`
                      : fmt(0, 'RON')}
                  </TableCell>
                </TableRow>
              ))}
              {agentSales.length === 0 && (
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
    </div>
  );
};
