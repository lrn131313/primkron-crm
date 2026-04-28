import { Package, ShoppingCart, Users } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { DataBar } from '@/features/reports/components/_shared/DataBar';
import { getStatusLabel } from '@/hooks/useSales';
import { formatRON, STATUS_BAR_COLORS } from './utils';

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
  const maxAgentValue = Math.max(...agentSales.map((a) => a.totalValue), 1);
  const maxStatusCount = Math.max(...salesByStatus.map((s) => s.count), 1);

  return (
    <div>
      <h2 className="text-base font-semibold mb-3 flex items-center gap-2">
        <ShoppingCart className="h-4 w-4" />
        Metrici Vânzări
      </h2>

      <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-6 gap-3 mb-4">
        <div className="rounded-lg border bg-card px-3 py-2 shadow-sm">
          <p className="text-xs text-muted-foreground">Total vânzări</p>
          <p className="text-lg font-bold">{totalCount}</p>
        </div>
        <div className="rounded-lg border bg-card px-3 py-2 shadow-sm">
          <p className="text-xs text-muted-foreground">Valoare totală</p>
          <p className="text-lg font-bold">{formatRON(totalValue)}</p>
        </div>
        <div className="rounded-lg border bg-card px-3 py-2 shadow-sm">
          <p className="text-xs text-muted-foreground">Livrate</p>
          <p className="text-lg font-bold">{deliveredCount}</p>
        </div>
        <div className="rounded-lg border bg-card px-3 py-2 shadow-sm">
          <p className="text-xs text-muted-foreground">Anulate</p>
          <p className="text-lg font-bold text-red-600 dark:text-red-400">{cancelledCount}</p>
        </div>
        <div className="rounded-lg border bg-card px-3 py-2 shadow-sm">
          <p className="text-xs text-muted-foreground">Conversie pipeline</p>
          <p className="text-lg font-bold">{conversionRate}%</p>
        </div>
        <div className="rounded-lg border bg-card px-3 py-2 shadow-sm">
          <p className="text-xs text-muted-foreground">Timp mediu livrare</p>
          <p className="text-lg font-bold">{avgDeliveryDays} zile</p>
        </div>
      </div>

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
                      maxAgentValue > 0 ? Math.round((agent.totalValue / maxAgentValue) * 100) : 0;
                    return (
                      <TableRow key={agent.agentId} className="hover:bg-muted/50">
                        <TableCell className="font-medium">{agent.agentName}</TableCell>
                        <TableCell className="text-right">{agent.count}</TableCell>
                        <TableCell className="text-right">{formatRON(agent.totalValue)}</TableCell>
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
            <p className="text-muted-foreground text-center py-8">Nu există date.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
};
