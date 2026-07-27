import { CheckCircle2, Download, Euro, Loader, TrendingUp, Wrench } from 'lucide-react';
import { createPortal } from 'react-dom';
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, XAxis, YAxis } from 'recharts';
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
import { type ReportFilters, useServiceReport } from '@/hooks/useReportData';
import { currencyVal, exportToCSV, fmtNum } from '@/lib/csvExport';
import { exportToPDF } from '@/lib/pdfExport';

interface ServiceTabProps {
  filters: ReportFilters;
  exportSlotRef?: HTMLDivElement | null;
}

const revenueChartConfig = {
  orders: { label: 'Comenzi', color: REPORT_CHART_PALETTE[0] },
  revenue: { label: 'Venit', color: REPORT_CHART_PALETTE[3] },
};

export const ServiceTab = ({ filters, exportSlotRef }: ServiceTabProps) => {
  const { currency, exchangeRate } = useCurrency();
  const {
    totalOrders,
    completedOrders,
    activeOrders,
    cancelledOrders,
    totalRevenue,
    totalLaborCost,
    totalPartsCost,
    avgOrderValue,
    mechanicStats,
    serviceTypeStats,
    statusPie,
    monthlyServiceData,
    isLoading,
  } = useServiceReport(filters);

  const fmt = useCurrencyFormat();

  // ⚠️ MONEDĂ AMESTECATĂ — toate sumele de mai jos vin din `useServiceReport`,
  // care adună `service_orders.total_amount` / `labor_total` / `parts_total`
  // FĂRĂ să citească `service_orders.currency`. Coloanele sunt declarate
  // `{ perRow: 'currency' }` în `currencyRegistry`, iar baza chiar are ambele
  // monede (măsurat 2026-07-27: 15 comenzi RON + 2 comenzi EUR), deci
  // agregatele sunt lei adunați cu euro. `'RON'` de mai jos descrie termenul
  // dominant, NU o unitate onestă. Reparația cere ca hook-ul să convertească
  // pe rând, la `exchange_rate`, înainte de însumare.
  if (isLoading) {
    return (
      <div className="space-y-4">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-64 w-full" />
        ))}
      </div>
    );
  }

  const handleExportCSV = () => {
    exportToCSV(
      mechanicStats,
      [
        { header: 'Mecanic', accessor: (r) => r.mechanicName },
        { header: 'Total Comenzi', accessor: (r) => r.totalOrders },
        { header: 'Finalizate', accessor: (r) => r.completedOrders },
        {
          header: 'Venit Total',
          accessor: (r) => currencyVal(r.totalRevenue, 'RON', currency, exchangeRate),
        },
        {
          header: 'Valoare Medie',
          accessor: (r) => currencyVal(r.avgOrderValue, 'RON', currency, exchangeRate),
        },
      ],
      'raport_service'
    );
  };

  const handleExportPDF = async () => {
    await exportToPDF({
      title: 'Raport Service',
      subtitle: 'Primkron CRM',
      currency,
      kpis: [
        { label: 'Total Comenzi', value: String(totalOrders) },
        { label: 'Finalizate', value: String(completedOrders) },
        { label: 'Active', value: String(activeOrders) },
        { label: 'Venit Total', value: fmt(totalRevenue, 'RON') },
        { label: 'Valoare Medie Comandă', value: fmt(avgOrderValue, 'RON') },
      ],
      tables: [
        {
          title: 'Performanță per Mecanic',
          headers: ['Mecanic', 'Comenzi', 'Finalizate', 'Venit', 'Val. Medie'],
          rows: mechanicStats.map((m) => [
            m.mechanicName,
            m.totalOrders,
            m.completedOrders,
            fmtNum(currencyVal(m.totalRevenue, 'RON', currency, exchangeRate)),
            fmtNum(currencyVal(m.avgOrderValue, 'RON', currency, exchangeRate)),
          ]),
        },
        {
          title: 'Per Tip Service',
          headers: ['Tip', 'Comenzi', 'Venit'],
          rows: serviceTypeStats.map((t) => [
            t.type,
            t.count,
            fmtNum(currencyVal(t.revenue, 'RON', currency, exchangeRate)),
          ]),
        },
      ],
    });
  };

  const hasData = totalOrders > 0;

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

      <KpiStrip
        cards={[
          {
            icon: Wrench,
            iconBg: 'bg-blue-100 dark:bg-blue-950',
            iconColor: 'text-blue-700 dark:text-blue-300',
            value: totalOrders,
            label: 'Total comenzi',
          },
          {
            icon: CheckCircle2,
            iconBg: 'bg-emerald-100 dark:bg-emerald-950',
            iconColor: 'text-emerald-700 dark:text-emerald-300',
            value: completedOrders,
            label: 'Comenzi finalizate',
          },
          {
            icon: Loader,
            iconBg: 'bg-amber-100 dark:bg-amber-950',
            iconColor: 'text-amber-700 dark:text-amber-300',
            value: activeOrders,
            label: 'Comenzi active',
          },
          {
            icon: Euro,
            iconBg: 'bg-violet-100 dark:bg-violet-950',
            iconColor: 'text-violet-700 dark:text-violet-300',
            value: fmt(totalRevenue, 'RON'),
            label: 'Venit service',
          },
          {
            icon: TrendingUp,
            iconBg: 'bg-cyan-100 dark:bg-cyan-950',
            iconColor: 'text-cyan-700 dark:text-cyan-300',
            value: fmt(avgOrderValue, 'RON'),
            label: 'Valoare medie comandă',
          },
        ]}
      />

      {!hasData ? (
        <EmptyState
          icon={Wrench}
          title="Nu există comenzi de service"
          description="Datele vor apărea aici după ce se adaugă comenzi în modulul de service."
        />
      ) : (
        <>
          {/* Status Distribution + Cost Breakdown */}
          <div className="grid md:grid-cols-2 gap-6">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Distribuție Status Comenzi</CardTitle>
              </CardHeader>
              <CardContent>
                {statusPie.length > 0 ? (
                  <>
                    <ChartContainer
                      config={{ value: { label: 'Comenzi' } }}
                      className="h-[250px] w-full mx-auto max-w-sm"
                    >
                      <PieChart>
                        <Pie
                          data={statusPie}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          outerRadius={90}
                        >
                          {statusPie.map((entry, i) => (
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
                                <p className="text-sm text-muted-foreground">
                                  {entry.value} comenzi
                                </p>
                              </div>
                            );
                          }}
                        />
                      </PieChart>
                    </ChartContainer>
                    <div className="flex flex-wrap justify-center gap-x-4 gap-y-1.5 mt-2">
                      {statusPie.map((item) => (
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
                  <p className="text-muted-foreground text-center py-8">Nu există date.</p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Breakdown Costuri</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4 pt-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">Manoperă</span>
                    <span className="font-semibold">{fmt(totalLaborCost, 'RON')}</span>
                  </div>
                  <div className="w-full bg-muted rounded-md h-2">
                    <div
                      className="bg-blue-500 dark:bg-blue-400 h-2 rounded-md"
                      style={{
                        width:
                          totalRevenue > 0 ? `${(totalLaborCost / totalRevenue) * 100}%` : '0%',
                      }}
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">Piese</span>
                    <span className="font-semibold">{fmt(totalPartsCost, 'RON')}</span>
                  </div>
                  <div className="w-full bg-muted rounded-md h-2">
                    <div
                      className="bg-amber-500 dark:bg-amber-400 h-2 rounded-md"
                      style={{
                        width:
                          totalRevenue > 0 ? `${(totalPartsCost / totalRevenue) * 100}%` : '0%',
                      }}
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">Alte Costuri</span>
                    <span className="font-semibold">
                      {fmt(Math.max(0, totalRevenue - totalLaborCost - totalPartsCost), 'RON')}
                    </span>
                  </div>
                  <div className="w-full bg-muted rounded-md h-2">
                    <div
                      className="bg-gray-500 dark:bg-gray-400 h-2 rounded-md"
                      style={{
                        width:
                          totalRevenue > 0
                            ? `${(Math.max(0, totalRevenue - totalLaborCost - totalPartsCost) / totalRevenue) * 100}%`
                            : '0%',
                      }}
                    />
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Monthly Trend */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Trend Service (ultimele 6 luni)</CardTitle>
            </CardHeader>
            <CardContent>
              <ChartContainer config={revenueChartConfig} className="h-[300px] w-full">
                <BarChart data={monthlyServiceData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="month" />
                  <YAxis yAxisId="left" />
                  <YAxis yAxisId="right" orientation="right" />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Bar
                    yAxisId="left"
                    dataKey="orders"
                    fill={REPORT_CHART_PALETTE[0]}
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    yAxisId="right"
                    dataKey="revenue"
                    fill={REPORT_CHART_PALETTE[3]}
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ChartContainer>
            </CardContent>
          </Card>

          {/* Per Mechanic Table */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Performanță per Mecanic</CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <Table className="table-fixed w-full">
                <TableHeader className="sticky top-0 z-10 bg-muted/40">
                  <TableRow className="[&>th]:py-1.5 [&>th]:text-[12.5px]">
                    <TableHead>Mecanic</TableHead>
                    <TableHead className="">Total Comenzi</TableHead>
                    <TableHead className="">Finalizate</TableHead>
                    <TableHead className="">Venit Total</TableHead>
                    <TableHead className="">Val. Medie</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {mechanicStats.map((m) => (
                    <TableRow key={m.mechanicId} className="hover:bg-muted/50">
                      <TableCell className="font-medium">{m.mechanicName}</TableCell>
                      <TableCell className="">{m.totalOrders}</TableCell>
                      <TableCell className="">{m.completedOrders}</TableCell>
                      <TableCell className="">{fmt(m.totalRevenue, 'RON')}</TableCell>
                      <TableCell className="">{fmt(m.avgOrderValue, 'RON')}</TableCell>
                    </TableRow>
                  ))}
                  {mechanicStats.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center text-muted-foreground">
                        Nu există date.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          {/* Per Type Table */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Comenzi per Tip Service</CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <Table className="table-fixed w-full">
                <TableHeader className="sticky top-0 z-10 bg-muted/40">
                  <TableRow className="[&>th]:py-1.5 [&>th]:text-[12.5px]">
                    <TableHead>Tip</TableHead>
                    <TableHead className="">Comenzi</TableHead>
                    <TableHead className="">Venit</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {serviceTypeStats.map((t) => (
                    <TableRow key={t.type} className="hover:bg-muted/50">
                      <TableCell className="font-medium">{t.type}</TableCell>
                      <TableCell className="">{t.count}</TableCell>
                      <TableCell className="">{fmt(t.revenue, 'RON')}</TableCell>
                    </TableRow>
                  ))}
                  {serviceTypeStats.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={3} className="text-center text-muted-foreground">
                        Nu există date.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
};
