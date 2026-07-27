import {
  BarChart3,
  Car,
  Clock,
  Crown,
  Download,
  Euro,
  Percent,
  TrendingUp,
  Users,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { Skeleton } from '@/components/ui/skeleton';
import { useCurrency, useCurrencyFormat } from '@/contexts/CurrencyContext';
import { REPORT_CHART_PALETTE } from '@/features/reports/chartPalette';
import { EmptyState } from '@/features/reports/components/_shared/EmptyState';
import { KpiStrip } from '@/features/reports/components/_shared/KpiStrip';
import { KpiTrendRow } from '@/features/reports/components/_shared/KpiTrendRow';
import {
  useEntrepreneurDashboard,
  useMonthlySalesRPC,
  useTopBrandsRPC,
} from '@/hooks/useReportData';
import { exportToPDF } from '@/lib/pdfExport';

export const DashboardTab = () => {
  const { currency } = useCurrency();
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
  } = useEntrepreneurDashboard();

  const monthlySalesRPC = useMonthlySalesRPC();
  const topBrandsRPC = useTopBrandsRPC();
  const fmt = useCurrencyFormat();

  const handleExportPDF = async () => {
    await exportToPDF({
      title: 'Dashboard Antreprenor',
      subtitle: 'Primkron CRM',
      currency,
      kpis: [
        { label: 'Valoare Stoc', value: fmt(totalStockValue, 'EUR') },
        { label: 'Cost Total Stoc', value: fmt(totalStockCost, 'RON') },
        { label: 'Cash Blocat >90 Zile', value: fmt(cashBlocked90, 'RON') },
        { label: 'Marjă Medie', value: fmt(avgMargin, 'RON') },
        { label: 'Rată Conversie', value: `${conversionRate}%` },
        { label: 'Profit Luna Curentă', value: fmt(monthProfit, 'RON') },
        { label: 'Mașini cu Risc', value: String(carsAtRisk) },
      ],
      tables: [],
    });
  };

  if (isLoading) {
    return (
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {Array.from({ length: 9 }).map((_, i) => (
          <Skeleton key={i} className="h-20 w-full rounded-lg" />
        ))}
      </div>
    );
  }

  const stockMargin = totalStockValue - totalStockCost;
  const stockRiskPct = availableCount > 0 ? Math.round((carsAtRisk / availableCount) * 100) : 0;
  const capitalEfficiencyPct =
    totalStockCost > 0
      ? (((totalStockValue - totalStockCost) / totalStockCost) * 100).toFixed(1)
      : '0.0';
  const monthProfitChange =
    prevMonthProfit > 0
      ? Math.round(((monthProfit - prevMonthProfit) / prevMonthProfit) * 100)
      : null;

  // Top brand from topBrandsRPC
  const topBrand =
    topBrandsRPC.data && topBrandsRPC.data.length > 0 ? topBrandsRPC.data[0].brand : '—';

  // Sparkline data from monthlySalesRPC
  const salesSparkline =
    monthlySalesRPC.data && monthlySalesRPC.data.length >= 2
      ? monthlySalesRPC.data.map((m: { totalSales: number }) => m.totalSales)
      : [];
  const lastMonthSales =
    monthlySalesRPC.data && monthlySalesRPC.data.length > 0
      ? monthlySalesRPC.data[monthlySalesRPC.data.length - 1].totalSales
      : null;
  const prevMonthSales =
    monthlySalesRPC.data && monthlySalesRPC.data.length > 1
      ? monthlySalesRPC.data[monthlySalesRPC.data.length - 2].totalSales
      : null;
  const salesDelta =
    prevMonthSales && prevMonthSales > 0 && lastMonthSales !== null
      ? Math.round(((lastMonthSales - prevMonthSales) / prevMonthSales) * 100)
      : null;

  return (
    <div className="space-y-6">
      <div className="flex justify-end gap-2">
        <Button variant="outline" size="sm" className="rounded-md" onClick={handleExportPDF}>
          <Download className="h-4 w-4 mr-1" /> PDF
        </Button>
      </div>

      {/* KPI Strip — 6 executive cards */}
      <KpiStrip
        cards={[
          {
            icon: TrendingUp,
            iconColor: 'text-blue-600',
            iconBg: 'bg-blue-100 dark:bg-blue-950',
            value: fmt(totalStockValue, 'EUR'),
            label: `Valoare Stoc · ${availableCount}/${totalCars} disp.`,
          },
          {
            icon: Euro,
            iconColor: 'text-emerald-600',
            iconBg: 'bg-emerald-100 dark:bg-emerald-950',
            value: fmt(monthRevenue, 'EUR'),
            label: `Venit luna · ${monthSalesCount} vânzări`,
          },
          {
            icon: Percent,
            iconColor: 'text-amber-600',
            iconBg: 'bg-amber-100 dark:bg-amber-950',
            value: `${conversionRate}%`,
            label: 'Rată conversie lead-uri',
          },
          {
            icon: Clock,
            iconColor: 'text-violet-600',
            iconBg: 'bg-violet-100 dark:bg-violet-950',
            value: fmt(cashBlocked90, 'RON'),
            label: `Cash blocat >90 zile · ${carsAtRisk} mașini`,
          },
          {
            icon: Crown,
            iconColor: 'text-cyan-600',
            iconBg: 'bg-cyan-100 dark:bg-cyan-950',
            value: topBrand,
            label: 'Top marcă vândută',
          },
          {
            icon: Users,
            iconColor: 'text-orange-600',
            iconBg: 'bg-orange-100 dark:bg-orange-950',
            value: String(activeDeals),
            label: `Deal-uri active · pipeline ${fmt(pipelineValue, 'EUR')}`,
          },
        ]}
      />

      {/* KpiTrendRow — 12-month sparklines */}
      {salesSparkline.length >= 2 && (
        <KpiTrendRow
          title="Trend 12 luni"
          cards={[
            {
              label: 'Vânzări luna curentă',
              value: lastMonthSales !== null ? String(lastMonthSales) : '—',
              deltaPct: salesDelta,
              sparkline: salesSparkline,
              sparkColor: REPORT_CHART_PALETTE[0],
            },
            {
              label: 'Profit luna curentă',
              value: fmt(monthProfit, 'RON'),
              deltaPct: monthProfitChange,
              sparkline: salesSparkline, // best available proxy; profit series not in RPC
              sparkColor: REPORT_CHART_PALETTE[3],
            },
            {
              label: 'Lead-uri active',
              value: String(activeLeads),
              deltaPct: null,
              sparkline: salesSparkline,
              sparkColor: REPORT_CHART_PALETTE[4],
            },
          ]}
        />
      )}

      {/* Sumar Rapid */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Car className="h-4 w-4 text-muted-foreground" />
            Sumar Rapid
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="rounded-lg border bg-card px-3 py-2 shadow-sm">
              <p className="text-xs text-muted-foreground">Marjă potențială stoc</p>
              <p className="text-lg font-bold">{fmt(stockMargin, 'RON')}</p>
            </div>
            <div className="rounded-lg border bg-card px-3 py-2 shadow-sm">
              <p className="text-xs text-muted-foreground">% stoc cu risc</p>
              <p className="text-lg font-bold">{stockRiskPct}%</p>
            </div>
            <div className="rounded-lg border bg-card px-3 py-2 shadow-sm">
              <p className="text-xs text-muted-foreground">Eficiență capital</p>
              <p className="text-lg font-bold">{capitalEfficiencyPct}%</p>
            </div>
          </div>
        </CardContent>
      </Card>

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
                config={{ totalSales: { label: 'Vânzări', color: REPORT_CHART_PALETTE[0] } }}
                className="h-[250px] w-full"
              >
                <BarChart data={monthlySalesRPC.data}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="month" />
                  <YAxis />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Bar dataKey="totalSales" fill={REPORT_CHART_PALETTE[0]} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ChartContainer>
            ) : (
              <EmptyState
                icon={BarChart3}
                title="Nu există date de vânzări"
                description="Adaugă vânzări pentru a vedea trendul lunar."
              />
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
                config={{ count: { label: 'Vândute', color: REPORT_CHART_PALETTE[4] } }}
                className="h-[250px] w-full"
              >
                <BarChart data={topBrandsRPC.data} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis type="number" />
                  <YAxis dataKey="brand" type="category" width={100} />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Bar dataKey="count" fill={REPORT_CHART_PALETTE[4]} radius={[0, 4, 4, 0]} />
                </BarChart>
              </ChartContainer>
            ) : (
              <EmptyState
                icon={Crown}
                title="Nu există date despre mărci"
                description="Adaugă vânzări pentru a vedea topul mărcilor."
              />
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default DashboardTab;
