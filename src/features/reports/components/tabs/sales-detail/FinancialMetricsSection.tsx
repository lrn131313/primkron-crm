import { Banknote, HandCoins, TrendingUp } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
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
import { formatRON, getMethodLabel, getStatusColor, METHOD_BAR_COLORS } from './utils';

interface PaymentMethodRow {
  method: string;
  total: number;
}

interface TopSaleRow {
  id: string;
  customerName: string;
  carName: string;
  salePrice: number;
  status: string;
}

interface FinancialMetricsSectionProps {
  totalPaid: number;
  totalRemaining: number;
  paymentsByMethod: PaymentMethodRow[];
  top5Sales: TopSaleRow[];
}

export const FinancialMetricsSection = ({
  totalPaid,
  totalRemaining,
  paymentsByMethod,
  top5Sales,
}: FinancialMetricsSectionProps) => {
  const maxPaymentTotal = Math.max(...paymentsByMethod.map((p) => p.total), 1);
  const collectionRate =
    totalPaid + totalRemaining > 0
      ? Math.round((totalPaid / (totalPaid + totalRemaining)) * 100)
      : 0;

  return (
    <div>
      <h2 className="text-base font-semibold mb-3 flex items-center gap-2">
        <Banknote className="h-4 w-4" />
        Metrici Financiare
      </h2>

      <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mb-4">
        <div className="rounded-lg border bg-card px-3 py-2 shadow-sm">
          <p className="text-xs text-muted-foreground">Total încasat</p>
          <p className="text-lg font-bold text-green-600 dark:text-green-400">
            {formatRON(totalPaid)}
          </p>
        </div>
        <div className="rounded-lg border bg-card px-3 py-2 shadow-sm">
          <p className="text-xs text-muted-foreground">Total de încasat</p>
          <p className="text-lg font-bold text-amber-600 dark:text-amber-400">
            {formatRON(totalRemaining)}
          </p>
        </div>
        <div className="rounded-lg border bg-card px-3 py-2 shadow-sm col-span-2 md:col-span-1">
          <p className="text-xs text-muted-foreground">Rata de colectare</p>
          <div className="flex items-center gap-2">
            <p className="text-lg font-bold">{collectionRate}%</p>
            <div className="flex-1 h-3 rounded-md bg-muted overflow-hidden">
              <div
                className="h-full rounded-md bg-green-500 transition-all"
                style={{ width: `${collectionRate}%` }}
              />
            </div>
          </div>
        </div>
      </div>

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
                  color={METHOD_BAR_COLORS[item.method] ?? 'bg-gray-500'}
                  label={getMethodLabel(item.method)}
                  subLabel={formatRON(item.total)}
                />
              ))}
            </div>
          ) : (
            <p className="text-muted-foreground text-center py-8">Nu există plăți înregistrate.</p>
          )}
        </CardContent>
      </Card>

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
  );
};
