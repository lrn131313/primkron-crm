import { Download, Wrench } from 'lucide-react';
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
import { type ReportFilters, useServiceReport } from '@/hooks/useReportData';
import { currencyVal, exportToCSV, exportToPDF, fmtNum } from '@/lib/reportExport';
import { type Currency, formatCurrency } from '@/pages/reports/ReportsIndex';

interface ServiceReportsProps {
  currency: Currency;
  filters: ReportFilters;
  exportSlotRef?: HTMLDivElement | null;
}

const revenueChartConfig = {
  orders: { label: 'Comenzi', color: '#3b82f6' },
  revenue: { label: 'Venit', color: '#22c55e' },
};

export const ServiceReports = ({ currency, filters, exportSlotRef }: ServiceReportsProps) => {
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

  const handleExportCSV = () => {
    exportToCSV(
      mechanicStats,
      [
        { header: 'Mecanic', accessor: (r) => r.mechanicName },
        { header: 'Total Comenzi', accessor: (r) => r.totalOrders },
        { header: 'Finalizate', accessor: (r) => r.completedOrders },
        { header: 'Venit Total', accessor: (r) => currencyVal(r.totalRevenue, currency) },
        { header: 'Valoare Medie', accessor: (r) => currencyVal(r.avgOrderValue, currency) },
      ],
      'raport_service'
    );
  };

  const handleExportPDF = () => {
    exportToPDF({
      title: 'Raport Service',
      subtitle: 'Primkron CRM',
      currency,
      kpis: [
        { label: 'Total Comenzi', value: String(totalOrders) },
        { label: 'Finalizate', value: String(completedOrders) },
        { label: 'Active', value: String(activeOrders) },
        { label: 'Venit Total', value: fmt(totalRevenue) },
        { label: 'Valoare Medie Comandă', value: fmt(avgOrderValue) },
      ],
      tables: [
        {
          title: 'Performanță per Mecanic',
          headers: ['Mecanic', 'Comenzi', 'Finalizate', 'Venit', 'Val. Medie'],
          rows: mechanicStats.map((m) => [
            m.mechanicName,
            m.totalOrders,
            m.completedOrders,
            fmtNum(currencyVal(m.totalRevenue, currency)),
            fmtNum(currencyVal(m.avgOrderValue, currency)),
          ]),
        },
        {
          title: 'Per Tip Service',
          headers: ['Tip', 'Comenzi', 'Venit'],
          rows: serviceTypeStats.map((t) => [
            t.type,
            t.count,
            fmtNum(currencyVal(t.revenue, currency)),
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

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="rounded-md border bg-muted/30 px-3 py-2">
          <p className="text-xs text-muted-foreground">Total Comenzi</p>
          <p className="text-lg font-bold">{totalOrders}</p>
        </div>
        <div className="rounded-md border bg-muted/30 px-3 py-2">
          <p className="text-xs text-muted-foreground">Finalizate</p>
          <p className="text-lg font-bold text-green-600 dark:text-green-400">{completedOrders}</p>
        </div>
        <div className="rounded-md border bg-muted/30 px-3 py-2">
          <p className="text-xs text-muted-foreground">Active</p>
          <p className="text-lg font-bold">{activeOrders}</p>
        </div>
        <div className="rounded-md border bg-muted/30 px-3 py-2">
          <p className="text-xs text-muted-foreground">Venit Service</p>
          <p className="text-lg font-bold">{fmt(totalRevenue)}</p>
          <p className="text-xs text-muted-foreground">Val. medie: {fmt(avgOrderValue)}</p>
        </div>
      </div>

      {!hasData ? (
        <Card>
          <CardContent className="py-16">
            <div className="text-center">
              <div className="mx-auto w-fit rounded-full bg-muted p-4">
                <Wrench className="h-12 w-12 text-muted-foreground" />
              </div>
              <p className="mt-4 text-lg font-semibold">Nu există comenzi de service</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Datele vor apărea aici după ce se adaugă comenzi în modulul de service.
              </p>
            </div>
          </CardContent>
        </Card>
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
                          label={({ name, percent }) =>
                            percent >= 0.05 ? `${name} ${(percent * 100).toFixed(0)}%` : ''
                          }
                          labelLine={({ percent }) => percent >= 0.05}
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
                    <span className="font-semibold">{fmt(totalLaborCost)}</span>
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
                    <span className="font-semibold">{fmt(totalPartsCost)}</span>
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
                      {fmt(Math.max(0, totalRevenue - totalLaborCost - totalPartsCost))}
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
                  <Bar yAxisId="left" dataKey="orders" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                  <Bar yAxisId="right" dataKey="revenue" fill="#22c55e" radius={[4, 4, 0, 0]} />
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
                    <TableHead className="text-right">Total Comenzi</TableHead>
                    <TableHead className="text-right">Finalizate</TableHead>
                    <TableHead className="text-right">Venit Total</TableHead>
                    <TableHead className="text-right">Val. Medie</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {mechanicStats.map((m) => (
                    <TableRow key={m.mechanicId} className="hover:bg-muted/50">
                      <TableCell className="font-medium">{m.mechanicName}</TableCell>
                      <TableCell className="text-right">{m.totalOrders}</TableCell>
                      <TableCell className="text-right">{m.completedOrders}</TableCell>
                      <TableCell className="text-right">{fmt(m.totalRevenue)}</TableCell>
                      <TableCell className="text-right">{fmt(m.avgOrderValue)}</TableCell>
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
                    <TableHead className="text-right">Comenzi</TableHead>
                    <TableHead className="text-right">Venit</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {serviceTypeStats.map((t) => (
                    <TableRow key={t.type} className="hover:bg-muted/50">
                      <TableCell className="font-medium">{t.type}</TableCell>
                      <TableCell className="text-right">{t.count}</TableCell>
                      <TableCell className="text-right">{fmt(t.revenue)}</TableCell>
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
