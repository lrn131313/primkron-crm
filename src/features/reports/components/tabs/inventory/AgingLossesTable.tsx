import { AlertTriangle } from 'lucide-react';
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
import type { AgingLoss } from '@/hooks/useReportData';

interface AgingLossesTableProps {
  agingCars: AgingLoss[];
}

const lossPctBadgeClass = (pct: number) =>
  pct >= 50
    ? 'bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800'
    : pct >= 20
      ? 'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800'
      : 'bg-muted text-muted-foreground border-border';

export const AgingLossesTable = ({ agingCars }: AgingLossesTableProps) => {
  const fmt = useCurrencyFormat();
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-red-500" />
          Pierderi Stoc Îmbătrânit (&gt;120 zile) — {agingCars.length} mașini
        </CardTitle>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        {agingCars.length > 0 ? (
          <Table className="table-fixed w-full">
            <TableHeader className="sticky top-0 z-10 bg-muted/40">
              <TableRow className="[&>th]:py-1.5 [&>th]:text-[12.5px]">
                <TableHead>Mașină</TableHead>
                <TableHead>Nr. Stoc</TableHead>
                <TableHead className="">Zile</TableHead>
                <TableHead className="">Cost Total</TableHead>
                <TableHead className="">Marjă Inițială</TableHead>
                <TableHead className="">Val. Estimată</TableHead>
                <TableHead className="">Marjă Actuală</TableHead>
                <TableHead className="">Pierdere Marjă</TableHead>
                <TableHead className="">% Pierdere</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {agingCars.map((row) => (
                <TableRow key={row.id} className="hover:bg-muted/50">
                  <TableCell className="font-medium truncate">
                    {row.make} {row.model} {row.year}
                  </TableCell>
                  <TableCell>{row.stockNumber}</TableCell>
                  <TableCell className="">
                    <Badge
                      variant="outline"
                      className="rounded-md bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800"
                    >
                      {row.daysInStock}
                    </Badge>
                  </TableCell>
                  <TableCell className="">{fmt(row.totalCost, 'RON')}</TableCell>
                  {/* ⚠️ AMESTEC: initialMargin = list_price (EUR) − total_cost (RON).
                      `'RON'` = termenul dominant (măsurat: 106.244 lei cost vs
                      86.209 € listare), NU o unitate onestă. */}
                  <TableCell className="">{fmt(row.initialMargin, 'RON')}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {fmt(row.currentEstimatedValue, 'EUR')}
                  </TableCell>
                  <TableCell className="">
                    <span
                      className={
                        row.currentMargin >= 0
                          ? 'text-green-600 dark:text-green-400'
                          : 'text-red-600 dark:text-red-400'
                      }
                    >
                      {/* ⚠️ AMESTEC: currentMargin = preț depreciat (EUR) − total_cost (RON). */}
                      {fmt(row.currentMargin, 'RON')}
                    </span>
                  </TableCell>
                  {/* Curat EUR: marginLoss = initialMargin − currentMargin, iar
                      total_cost se simplifică → list_price − preț depreciat. */}
                  <TableCell className="text-red-600 dark:text-red-400 font-medium">
                    {fmt(row.marginLoss, 'EUR')}
                  </TableCell>
                  <TableCell className="">
                    <Badge
                      variant="outline"
                      className={`rounded-md ${lossPctBadgeClass(row.marginLossPct)}`}
                    >
                      {row.marginLossPct}%
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <p className="text-muted-foreground text-center py-16">
            Nu există mașini cu vechime peste 120 de zile.
          </p>
        )}
      </CardContent>
    </Card>
  );
};
