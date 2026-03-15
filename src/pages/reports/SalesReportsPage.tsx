import {
  Banknote,
  BarChart3,
  HandCoins,
  Package,
  ShoppingCart,
  TrendingUp,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { type PeriodKey, useSalesReportData } from '@/hooks/useReportsSalesData';
import { PAYMENT_METHODS } from '@/hooks/useSalePayments';
import { getStatusLabel, SALE_STATUSES } from '@/hooks/useSales';

const PERIOD_LABELS: Record<PeriodKey, string> = {
  month: 'Luna curentă',
  quarter: 'Trimestrul curent',
  year: 'Anul curent',
  all: 'Total',
};

function getStatusColor(status: string): string {
  return (
    SALE_STATUSES.find((s) => s.value === status)?.color ||
    'bg-gray-100 text-gray-700 border-gray-200 dark:bg-gray-950 dark:text-gray-300 dark:border-gray-800'
  );
}

function getMethodLabel(method: string): string {
  return PAYMENT_METHODS.find((m) => m.value === method)?.label || method;
}

const formatRON = (val: number) =>
  new Intl.NumberFormat('ro-RO', {
    style: 'currency',
    currency: 'RON',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(val);

/** Simple colored bar (percentage width) */
function DataBar({
  value,
  max,
  color,
  label,
  subLabel,
}: {
  value: number;
  max: number;
  color: string;
  label: string;
  subLabel: string;
}) {
  const pct = max > 0 ? Math.round((value / max) * 100) : 0;
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-sm">
        <span className="font-medium truncate">{label}</span>
        <span className="text-muted-foreground ml-2 whitespace-nowrap">{subLabel}</span>
      </div>
      <div className="h-3 w-full rounded-md bg-muted overflow-hidden">
        <div
          className={`h-full rounded-md transition-all ${color}`}
          style={{ width: `${Math.max(pct, 2)}%` }}
        />
      </div>
    </div>
  );
}

export default function SalesReportsPage() {
  const [period, setPeriod] = useState<PeriodKey>('month');

  const {
    isLoading,
    totalCount,
    totalValue,
    cancelledCount,
    agentSales,
    salesByStatus,
    conversionRate,
    avgDeliveryDays,
    deliveredCount,
    totalPaid,
    totalRemaining,
    paymentsByMethod,
    top5Sales,
  } = useSalesReportData(period);

  if (isLoading) {
    return (
      <div className="space-y-4 md:space-y-6">
        <div className="flex items-center gap-3">
          <BarChart3 className="h-6 w-6" />
          <div>
            <h1 className="text-xl sm:text-2xl font-bold">Rapoarte & Analiză</h1>
            <p className="text-sm text-muted-foreground">Analiză vânzări, plăți și performanță</p>
          </div>
        </div>
        <div className="space-y-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-40 w-full" />
          ))}
        </div>
      </div>
    );
  }

  const maxAgentValue = Math.max(...agentSales.map((a) => a.totalValue), 1);
  const maxStatusCount = Math.max(...salesByStatus.map((s) => s.count), 1);
  const maxPaymentTotal = Math.max(...paymentsByMethod.map((p) => p.total), 1);

  const STATUS_BAR_COLORS: Record<string, string> = {
    waiting_payment: 'bg-amber-500',
    preparation: 'bg-blue-500',
    documents: 'bg-purple-500',
    ready: 'bg-cyan-500',
    delivered: 'bg-green-500',
    cancelled: 'bg-red-500',
  };

  const METHOD_BAR_COLORS: Record<string, string> = {
    cash: 'bg-green-500',
    bank_transfer: 'bg-blue-500',
    financing: 'bg-indigo-500',
    leasing: 'bg-purple-500',
    ifn: 'bg-pink-500',
    card: 'bg-cyan-500',
    buy_back: 'bg-amber-500',
  };

  return (
    <div className="space-y-4 md:space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <BarChart3 className="h-6 w-6" />
          <div>
            <h1 className="text-xl sm:text-2xl font-bold">Rapoarte & Analiză</h1>
            <p className="text-sm text-muted-foreground">Analiză vânzări, plăți și performanță</p>
          </div>
        </div>
      </div>

      {/* Period Selector */}
      <div className="flex items-center gap-1 rounded-md border bg-muted/30 p-1 w-fit">
        {(Object.keys(PERIOD_LABELS) as PeriodKey[]).map((key) => (
          <Button
            key={key}
            variant={period === key ? 'default' : 'ghost'}
            size="sm"
            onClick={() => setPeriod(key)}
            className="h-8 px-3 text-sm font-semibold rounded-md"
          >
            {PERIOD_LABELS[key]}
          </Button>
        ))}
      </div>

      {/* === SALES METRICS === */}
      <div>
        <h2 className="text-base font-semibold mb-3 flex items-center gap-2">
          <ShoppingCart className="h-4 w-4" />
          Metrici Vânzări
        </h2>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-6 gap-3 mb-4">
          <div className="rounded-md border bg-muted/30 px-3 py-2">
            <p className="text-xs text-muted-foreground">Total vânzări</p>
            <p className="text-lg font-bold">{totalCount}</p>
          </div>
          <div className="rounded-md border bg-muted/30 px-3 py-2">
            <p className="text-xs text-muted-foreground">Valoare totală</p>
            <p className="text-lg font-bold">{formatRON(totalValue)}</p>
          </div>
          <div className="rounded-md border bg-muted/30 px-3 py-2">
            <p className="text-xs text-muted-foreground">Livrate</p>
            <p className="text-lg font-bold">{deliveredCount}</p>
          </div>
          <div className="rounded-md border bg-muted/30 px-3 py-2">
            <p className="text-xs text-muted-foreground">Anulate</p>
            <p className="text-lg font-bold text-red-600 dark:text-red-400">{cancelledCount}</p>
          </div>
          <div className="rounded-md border bg-muted/30 px-3 py-2">
            <p className="text-xs text-muted-foreground">Conversie pipeline</p>
            <p className="text-lg font-bold">{conversionRate}%</p>
          </div>
          <div className="rounded-md border bg-muted/30 px-3 py-2">
            <p className="text-xs text-muted-foreground">Timp mediu livrare</p>
            <p className="text-lg font-bold">{avgDeliveryDays} zile</p>
          </div>
        </div>

        {/* Sales per Agent */}
        <Card className="mb-4">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Users className="h-4 w-4" />
              Vânzări per Agent
            </CardTitle>
          </CardHeader>
          <CardContent>
            {agentSales.length > 0 ? (
              <div className="overflow-x-auto">
                <Table className="table-fixed w-full">
                  <TableHeader className="sticky top-0 z-10 bg-muted/40">
                    <TableRow className="[&>th]:py-1.5 [&>th]:text-[12.5px]">
                      <TableHead>Agent</TableHead>
                      <TableHead className="text-right">Vânzări</TableHead>
                      <TableHead className="text-right">Valoare totală</TableHead>
                      <TableHead className="text-right">Valoare medie</TableHead>
                      <TableHead className="w-[30%]">Distribuție</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {agentSales.map((agent) => {
                      const pct =
                        maxAgentValue > 0
                          ? Math.round((agent.totalValue / maxAgentValue) * 100)
                          : 0;
                      return (
                        <TableRow key={agent.agentId} className="hover:bg-muted/50">
                          <TableCell className="font-medium">{agent.agentName}</TableCell>
                          <TableCell className="text-right">{agent.count}</TableCell>
                          <TableCell className="text-right">
                            {formatRON(agent.totalValue)}
                          </TableCell>
                          <TableCell className="text-right">{formatRON(agent.avgValue)}</TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <div className="h-2.5 flex-1 rounded-md bg-muted overflow-hidden">
                                <div
                                  className="h-full rounded-md bg-blue-500 transition-all"
                                  style={{ width: `${Math.max(pct, 3)}%` }}
                                />
                              </div>
                              <span className="text-xs text-muted-foreground w-8 text-right">
                                {pct}%
                              </span>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            ) : (
              <p className="text-muted-foreground text-center py-8">
                Nu există vânzări în această perioadă.
              </p>
            )}
          </CardContent>
        </Card>

        {/* Sales by Status */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Package className="h-4 w-4" />
              Vânzări per Status
            </CardTitle>
          </CardHeader>
          <CardContent>
            {salesByStatus.length > 0 ? (
              <div className="space-y-3">
                {salesByStatus.map((item) => (
                  <DataBar
                    key={item.status}
                    value={item.count}
                    max={maxStatusCount}
                    color={STATUS_BAR_COLORS[item.status] || 'bg-gray-500'}
                    label={getStatusLabel(item.status)}
                    subLabel={`${item.count} vânzări`}
                  />
                ))}
              </div>
            ) : (
              <p className="text-muted-foreground text-center py-8">Nu există date.</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* === FINANCIAL METRICS === */}
      <div>
        <h2 className="text-base font-semibold mb-3 flex items-center gap-2">
          <Banknote className="h-4 w-4" />
          Metrici Financiare
        </h2>

        {/* Financial KPIs */}
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mb-4">
          <div className="rounded-md border bg-muted/30 px-3 py-2">
            <p className="text-xs text-muted-foreground">Total încasat</p>
            <p className="text-lg font-bold text-green-600 dark:text-green-400">
              {formatRON(totalPaid)}
            </p>
          </div>
          <div className="rounded-md border bg-muted/30 px-3 py-2">
            <p className="text-xs text-muted-foreground">Total de încasat</p>
            <p className="text-lg font-bold text-amber-600 dark:text-amber-400">
              {formatRON(totalRemaining)}
            </p>
          </div>
          <div className="rounded-md border bg-muted/30 px-3 py-2 col-span-2 md:col-span-1">
            <p className="text-xs text-muted-foreground">Rata de colectare</p>
            <div className="flex items-center gap-2">
              <p className="text-lg font-bold">
                {totalPaid + totalRemaining > 0
                  ? Math.round((totalPaid / (totalPaid + totalRemaining)) * 100)
                  : 0}
                %
              </p>
              <div className="flex-1 h-3 rounded-md bg-muted overflow-hidden">
                <div
                  className="h-full rounded-md bg-green-500 transition-all"
                  style={{
                    width: `${totalPaid + totalRemaining > 0 ? Math.round((totalPaid / (totalPaid + totalRemaining)) * 100) : 0}%`,
                  }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Payments by Method */}
        <Card className="mb-4">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <HandCoins className="h-4 w-4" />
              Plăți per Metodă
            </CardTitle>
          </CardHeader>
          <CardContent>
            {paymentsByMethod.length > 0 ? (
              <div className="space-y-3">
                {paymentsByMethod.map((item) => (
                  <DataBar
                    key={item.method}
                    value={item.total}
                    max={maxPaymentTotal}
                    color={METHOD_BAR_COLORS[item.method] || 'bg-gray-500'}
                    label={getMethodLabel(item.method)}
                    subLabel={formatRON(item.total)}
                  />
                ))}
              </div>
            ) : (
              <p className="text-muted-foreground text-center py-8">
                Nu există plăți înregistrate.
              </p>
            )}
          </CardContent>
        </Card>

        {/* Top 5 Sales */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <TrendingUp className="h-4 w-4" />
              Top 5 Cele Mai Mari Vânzări
            </CardTitle>
          </CardHeader>
          <CardContent>
            {top5Sales.length > 0 ? (
              <div className="overflow-x-auto">
                <Table className="table-fixed w-full">
                  <TableHeader className="sticky top-0 z-10 bg-muted/40">
                    <TableRow className="[&>th]:py-1.5 [&>th]:text-[12.5px]">
                      <TableHead>#</TableHead>
                      <TableHead>Client</TableHead>
                      <TableHead>Mașină</TableHead>
                      <TableHead className="text-right">Preț vânzare</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {top5Sales.map((sale, idx) => (
                      <TableRow key={sale.id} className="hover:bg-muted/50">
                        <TableCell className="font-bold text-muted-foreground">{idx + 1}</TableCell>
                        <TableCell className="font-medium truncate">{sale.customerName}</TableCell>
                        <TableCell className="truncate">{sale.carName}</TableCell>
                        <TableCell className="text-right font-semibold">
                          {formatRON(sale.salePrice)}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={`rounded-md ${getStatusColor(sale.status)}`}
                          >
                            {getStatusLabel(sale.status)}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            ) : (
              <p className="text-muted-foreground text-center py-8">
                Nu există vânzări în această perioadă.
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
