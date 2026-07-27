import { Clock, Package, ShoppingCart, TrendingUp, Users, XCircle } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useCurrencyFormat } from '@/contexts/CurrencyContext';
import { DataBar } from '@/features/reports/components/_shared/DataBar';
import { EmptyState } from '@/features/reports/components/_shared/EmptyState';
import { KpiStrip } from '@/features/reports/components/_shared/KpiStrip';
import { getStatusLabel } from '@/hooks/useSales';
import { STATUS_BAR_COLORS } from './utils';

interface AgentSalesRow {
  agentId: string;
  agentName: string;
  count: number;
  totalValue: number;
  avgValue: number;
}

interface StatusRow {
  status: string;
  count: number;
}

interface SalesMetricsSectionProps {
  totalCount: number;
  totalValue: number;
  cancelledCount: number;
  conversionRate: number;
  avgDeliveryDays: number;
  deliveredCount: number;
  agentSales: AgentSalesRow[];
  salesByStatus: StatusRow[];
}

export const SalesMetricsSection = ({
  totalCount,
  totalValue,
  cancelledCount,
  conversionRate,
  avgDeliveryDays,
  deliveredCount,
  agentSales,
  salesByStatus,
}: SalesMetricsSectionProps) => {
  const fmt = useCurrencyFormat();
  const maxAgentValue = Math.max(...agentSales.map((a) => a.totalValue), 1);
  const maxStatusCount = Math.max(...salesByStatus.map((s) => s.count), 1);

  return (
    <div>
      <h2 className="text-base font-semibold mb-3 flex items-center gap-2">
        <ShoppingCart className="h-4 w-4" />
        Metrici Vânzări
      </h2>

      <KpiStrip
        cards={[
          {
            icon: ShoppingCart,
            iconColor: 'text-blue-600',
            iconBg: 'bg-blue-100 dark:bg-blue-950',
            value: totalCount,
            label: 'Total vânzări',
          },
          {
            icon: TrendingUp,
            iconColor: 'text-emerald-600',
            iconBg: 'bg-emerald-100 dark:bg-emerald-950',
            value: fmt(totalValue, 'EUR'),
            label: 'Valoare totală',
          },
          {
            icon: Users,
            iconColor: 'text-violet-600',
            iconBg: 'bg-violet-100 dark:bg-violet-950',
            value: deliveredCount,
            label: 'Livrate',
          },
          {
            icon: XCircle,
            iconColor: 'text-red-600',
            iconBg: 'bg-red-100 dark:bg-red-950',
            value: cancelledCount,
            label: 'Anulate',
          },
          {
            icon: Package,
            iconColor: 'text-amber-600',
            iconBg: 'bg-amber-100 dark:bg-amber-950',
            value: `${conversionRate}%`,
            label: 'Conversie pipeline',
          },
          {
            icon: Clock,
            iconColor: 'text-cyan-600',
            iconBg: 'bg-cyan-100 dark:bg-cyan-950',
            value: `${avgDeliveryDays} zile`,
            label: 'Timp mediu livrare',
          },
        ]}
      />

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
                    <TableHead className="">Vânzări</TableHead>
                    <TableHead className="">Valoare totală</TableHead>
                    <TableHead className="">Valoare medie</TableHead>
                    <TableHead className="w-[30%]">Distribuție</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {agentSales.map((agent) => {
                    const pct =
                      maxAgentValue > 0 ? Math.round((agent.totalValue / maxAgentValue) * 100) : 0;
                    return (
                      <TableRow key={agent.agentId} className="hover:bg-muted/50">
                        <TableCell className="font-medium">{agent.agentName}</TableCell>
                        <TableCell className="">{agent.count}</TableCell>
                        <TableCell className="">{fmt(agent.totalValue, 'EUR')}</TableCell>
                        <TableCell className="">{fmt(agent.avgValue, 'EUR')}</TableCell>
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
            <EmptyState title="Nu există vânzări în această perioadă." />
          )}
        </CardContent>
      </Card>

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
                  color={STATUS_BAR_COLORS[item.status] ?? 'bg-gray-500'}
                  label={getStatusLabel(item.status)}
                  subLabel={`${item.count} vânzări`}
                />
              ))}
            </div>
          ) : (
            <EmptyState title="Nu există date." />
          )}
        </CardContent>
      </Card>
    </div>
  );
};
