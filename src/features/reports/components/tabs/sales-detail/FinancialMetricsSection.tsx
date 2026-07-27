import { Banknote, HandCoins, Percent, TrendingUp } from 'lucide-react';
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
import { useCurrencyFormat } from '@/contexts/CurrencyContext';
import { DataBar } from '@/features/reports/components/_shared/DataBar';
import { EmptyState } from '@/features/reports/components/_shared/EmptyState';
import { KpiStrip } from '@/features/reports/components/_shared/KpiStrip';
import { getStatusLabel } from '@/hooks/useSales';
import { getMethodLabel, getStatusColor, METHOD_BAR_COLORS } from './utils';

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
  const fmt = useCurrencyFormat();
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

      <KpiStrip
        cards={[
          {
            icon: Banknote,
            iconColor: 'text-emerald-600',
            iconBg: 'bg-emerald-100 dark:bg-emerald-950',
            value: fmt(totalPaid, 'EUR'),
            label: 'Total încasat',
          },
          {
            icon: HandCoins,
            iconColor: 'text-amber-600',
            iconBg: 'bg-amber-100 dark:bg-amber-950',
            value: fmt(totalRemaining, 'EUR'),
            label: 'Total de încasat',
          },
          {
            icon: Percent,
            iconColor: 'text-blue-600',
            iconBg: 'bg-blue-100 dark:bg-blue-950',
            value: `${collectionRate}%`,
            label: 'Rată de colectare',
          },
        ]}
      />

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
                  subLabel={fmt(item.total, 'EUR')}
                />
              ))}
            </div>
          ) : (
            <EmptyState title="Nu există plăți înregistrate." />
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
                    <TableHead className="">Preț vânzare</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {top5Sales.map((sale, idx) => (
                    <TableRow key={sale.id} className="hover:bg-muted/50">
                      <TableCell className="font-bold text-muted-foreground">{idx + 1}</TableCell>
                      <TableCell className="font-medium truncate">{sale.customerName}</TableCell>
                      <TableCell className="truncate">{sale.carName}</TableCell>
                      <TableCell className="font-semibold">{fmt(sale.salePrice, 'EUR')}</TableCell>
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
            <EmptyState title="Nu există vânzări în această perioadă." />
          )}
        </CardContent>
      </Card>
    </div>
  );
};
