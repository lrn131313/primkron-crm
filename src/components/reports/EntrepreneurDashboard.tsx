import { ArrowDownRight, ArrowUpRight, Car, Download } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { Skeleton } from '@/components/ui/skeleton';
import {
  useEntrepreneurDashboard,
  useMonthlySalesRPC,
  useTopBrandsRPC,
} from '@/hooks/useReportData';
import { exportToPDF } from '@/lib/reportExport';
import { type Currency, formatCurrency } from '@/pages/reports/ReportsIndex';

interface KpiCardProps {
  label: string;
  value: string;
  subtitle?: string;
  color?: string;
  change?: number;
}

const KpiCard = ({ label, value, subtitle, color = 'text-foreground', change }: KpiCardProps) => (
  <div className="rounded-md border bg-muted/30 px-3 py-2">
    <p className="text-xs text-muted-foreground">{label}</p>
    <p className={`text-lg font-bold ${color}`}>{value}</p>
    {change !== undefined && change !== 0 && (
      <div
        className={`flex items-center gap-1 text-xs ${change > 0 ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'}`}
      >
        {change > 0 ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
        {Math.abs(change)}% vs luna trecută
      </div>
    )}
    {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
  </div>
);

interface EntrepreneurDashboardProps {
  currency: Currency;
}

export const EntrepreneurDashboard = ({ currency }: EntrepreneurDashboardProps) => {
  const {
    totalStockValue,
    totalStockCost,
    cashBlocked90,
    avgMargin,
    conversionRate,
    monthProfit,
    monthSalesCount,
    activeLeads,
    activeDeals,
    pipelineValue,
    carsAtRisk,
    availableCount,
    totalCars,
    isLoading,
    monthRevenue,
    prevMonthProfit,
    prevMonthRevenue,
    prevMonthSalesCount,
  } = useEntrepreneurDashboard();

  const monthlySalesRPC = useMonthlySalesRPC();
  const topBrandsRPC = useTopBrandsRPC();

  const fmt = (v: number | null | undefined) => formatCurrency(v, currency);

  const handleExportPDF = () => {
    exportToPDF({
      title: 'Dashboard Antreprenor',
      subtitle: 'Primkron CRM',
      currency,
      kpis: [
        { label: 'Valoare Stoc', value: fmt(totalStockValue) },
        { label: 'Cost Total Stoc', value: fmt(totalStockCost) },
        { label: 'Cash Blocat >90 Zile', value: fmt(cashBlocked90) },
        { label: 'Marjă Medie', value: fmt(avgMargin) },
        { label: 'Rată Conversie', value: `${conversionRate}%` },
        { label: 'Profit Luna Curentă', value: fmt(monthProfit) },
        { label: 'Mașini cu Risc', value: String(carsAtRisk) },
      ],
      tables: [],
    });
  };

  if (isLoading) {
    return (
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {Array.from({ length: 9 }).map((_, i) => (
          <Skeleton key={i} className="h-20 w-full rounded-md" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-end gap-2">
        <Button variant="outline" size="sm" className="rounded-md" onClick={handleExportPDF}>
          <Download className="h-4 w-4 mr-1" /> PDF
        </Button>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <KpiCard
          label="Valoare Stoc (Preț Listare)"
          value={fmt(totalStockValue)}
          subtitle={`${availableCount} mașini disponibile din ${totalCars} total · Venit luna: ${fmt(monthRevenue)}`}
        />

        <KpiCard
          label="Cost Total Stoc"
          value={fmt(totalStockCost)}
          subtitle="Investiție curentă în stoc"
        />

        <KpiCard
          label="Cash Blocat >90 Zile"
          value={fmt(cashBlocked90)}
          subtitle={`${carsAtRisk} mașini cu risc`}
          color={cashBlocked90 > 0 ? 'text-red-600 dark:text-red-400' : 'text-foreground'}
        />

        <KpiCard
          label="Marjă Medie per Mașină"
          value={fmt(avgMargin)}
          subtitle="Diferența medie listare - cost"
          color={
            avgMargin >= 0
              ? 'text-emerald-600 dark:text-emerald-400'
              : 'text-red-600 dark:text-red-400'
          }
        />

        <KpiCard
          label="Rată Conversie Lead-uri"
          value={`${conversionRate}%`}
          subtitle="Leads câștigate din total"
        />

        <KpiCard
          label="Profit Estimat Luna Curentă"
          value={fmt(monthProfit)}
          subtitle={`${monthSalesCount} vânzări luna aceasta`}
          color={
            monthProfit >= 0
              ? 'text-emerald-600 dark:text-emerald-400'
              : 'text-red-600 dark:text-red-400'
          }
          change={
            prevMonthProfit > 0
              ? Math.round(((monthProfit - prevMonthProfit) / prevMonthProfit) * 100)
              : undefined
          }
        />

        <KpiCard
          label="Lead-uri Active"
          value={String(activeLeads)}
          subtitle="Neîncheiate (în curs)"
        />

        <KpiCard
          label="Deal-uri Active Pipeline"
          value={String(activeDeals)}
          subtitle={`Valoare pipeline: ${fmt(pipelineValue)}`}
        />

        <KpiCard
          label="Mașini cu Risc (>90 zile)"
          value={String(carsAtRisk)}
          subtitle="Necesită atenție"
          color={carsAtRisk > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-foreground'}
        />
      </div>

      {/* Summary insight */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Car className="h-4 w-4 text-muted-foreground" />
            Sumar Rapid
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="rounded-md border bg-muted/30 px-3 py-2">
              <p className="text-xs text-muted-foreground">Marjă potențială stoc</p>
              <p className="text-lg font-bold">{fmt(totalStockValue - totalStockCost)}</p>
            </div>
            <div className="rounded-md border bg-muted/30 px-3 py-2">
              <p className="text-xs text-muted-foreground">% stoc cu risc</p>
              <p className="text-lg font-bold">
                {availableCount > 0 ? Math.round((carsAtRisk / availableCount) * 100) : 0}%
              </p>
            </div>
            <div className="rounded-md border bg-muted/30 px-3 py-2">
              <p className="text-xs text-muted-foreground">Eficiență capital</p>
              <p className="text-lg font-bold">
                {totalStockCost > 0
                  ? (((totalStockValue - totalStockCost) / totalStockCost) * 100).toFixed(1)
                  : '0.0'}
                %
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Vânzări Lunare (RPC) */}
      <div className="grid md:grid-cols-2 gap-6">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Trend Vânzări 12 Luni</CardTitle>
          </CardHeader>
          <CardContent>
            {monthlySalesRPC.isLoading ? (
              <Skeleton className="h-[250px] w-full" />
            ) : monthlySalesRPC.data && monthlySalesRPC.data.length > 0 ? (
              <ChartContainer
                config={{ totalSales: { label: 'Vânzări', color: '#3b82f6' } }}
                className="h-[250px] w-full"
              >
                <BarChart data={monthlySalesRPC.data}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis
                    dataKey="month"
                    angle={-45}
                    textAnchor="end"
                    height={80}
                    interval={0}
                    tick={{ fontSize: 11 }}
                  />
                  <YAxis />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Bar dataKey="totalSales" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ChartContainer>
            ) : (
              <p className="text-muted-foreground text-center py-8">Nu există date.</p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Top Mărci Vândute</CardTitle>
          </CardHeader>
          <CardContent>
            {topBrandsRPC.isLoading ? (
              <Skeleton className="h-[250px] w-full" />
            ) : topBrandsRPC.data && topBrandsRPC.data.length > 0 ? (
              <ChartContainer
                config={{ count: { label: 'Vândute', color: '#f59e0b' } }}
                className="h-[250px] w-full"
              >
                <BarChart data={topBrandsRPC.data} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis type="number" />
                  <YAxis dataKey="brand" type="category" width={100} />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Bar dataKey="count" fill="#f59e0b" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ChartContainer>
            ) : (
              <p className="text-muted-foreground text-center py-8">Nu există date.</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
