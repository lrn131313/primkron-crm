import { ShieldAlert } from 'lucide-react';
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
import type { CarAtRisk } from '@/hooks/useReportData';
import { RISK_BADGE_STYLES, RISK_LABELS } from './constants';

interface RiskScoringTableProps {
  carsAtRisk: CarAtRisk[];
}

const riskLevelText = (level: CarAtRisk['riskLevel']) =>
  level === 'critical'
    ? 'text-red-600 dark:text-red-400'
    : level === 'high'
      ? 'text-orange-600 dark:text-orange-400'
      : level === 'medium'
        ? 'text-amber-600 dark:text-amber-400'
        : 'text-green-600 dark:text-green-400';

const subScoreText = (value: number, hi: number, mid: number) =>
  value >= hi
    ? 'text-red-600 dark:text-red-400'
    : value >= mid
      ? 'text-amber-600 dark:text-amber-400'
      : 'text-muted-foreground';

export const RiskScoringTable = ({ carsAtRisk }: RiskScoringTableProps) => {
  const fmt = useCurrencyFormat();
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 text-orange-500" />
          Scorare Risc Mașini — {carsAtRisk.length} mașini cu risc {'>'}= 30
        </CardTitle>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        {carsAtRisk.length > 0 ? (
          <Table className="table-fixed w-full">
            <TableHeader className="sticky top-0 z-10 bg-muted/40">
              <TableRow className="[&>th]:py-1.5 [&>th]:text-[12.5px]">
                <TableHead>Mașină</TableHead>
                <TableHead className="text-center">Scor Risc</TableHead>
                <TableHead className="text-center">Nivel</TableHead>
                <TableHead className="">Zile Stoc</TableHead>
                <TableHead className="">Marjă</TableHead>
                <TableHead className="text-center">Vechime</TableHead>
                <TableHead className="text-center">Preț</TableHead>
                <TableHead className="text-center">Marjă</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {carsAtRisk.map((row) => (
                <TableRow key={row.carId} className="hover:bg-muted/50">
                  <TableCell className="font-medium truncate">{row.carLabel}</TableCell>
                  <TableCell className="text-center">
                    <Badge
                      variant="outline"
                      className={`rounded-md font-bold ${RISK_BADGE_STYLES[row.riskLevel]}`}
                    >
                      {row.riskScore}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-center">
                    <span className={`text-xs font-medium ${riskLevelText(row.riskLevel)}`}>
                      {RISK_LABELS[row.riskLevel]}
                    </span>
                  </TableCell>
                  <TableCell className="">{row.daysInStock}</TableCell>
                  <TableCell className="">
                    <span
                      className={
                        row.margin >= 0
                          ? 'text-green-600 dark:text-green-400'
                          : 'text-red-600 dark:text-red-400'
                      }
                    >
                      {/* ⚠️ AMESTEC: margin = list_price (EUR) − total_cost (RON).
                          `'RON'` = termenul dominant, NU o unitate onestă. */}
                      {fmt(row.margin, 'RON')}
                    </span>
                  </TableCell>
                  <TableCell className="text-center">
                    <span className={`text-xs tabular-nums ${subScoreText(row.ageScore, 60, 30)}`}>
                      {row.ageScore}
                    </span>
                  </TableCell>
                  <TableCell className="text-center">
                    <span
                      className={`text-xs tabular-nums ${subScoreText(row.priceScore, 60, 40)}`}
                    >
                      {row.priceScore}
                    </span>
                  </TableCell>
                  <TableCell className="text-center">
                    <span
                      className={`text-xs tabular-nums ${subScoreText(row.marginScore, 70, 40)}`}
                    >
                      {row.marginScore}
                    </span>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <p className="text-muted-foreground text-center py-16">
            Nu există mașini cu scor de risc semnificativ.
          </p>
        )}
      </CardContent>
    </Card>
  );
};
