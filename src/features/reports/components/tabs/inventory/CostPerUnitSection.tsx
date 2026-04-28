import { useMemo, useState } from 'react';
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
import type { CarCostRow } from '@/hooks/useReportData';

type SortKey = 'make' | 'totalCost' | 'margin' | 'marginPct' | 'daysInStock';

interface CostPerUnitSectionProps {
  costRows: CarCostRow[];
}

const marginPctBadgeClass = (pct: number) =>
  pct >= 10
    ? 'bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800'
    : pct >= 0
      ? 'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800'
      : 'bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800';

interface SortableHeaderProps {
  active: boolean;
  dir: 'asc' | 'desc';
  onSort: () => void;
  className?: string;
  children: React.ReactNode;
}

const SortableHeader = ({ active, dir, onSort, className, children }: SortableHeaderProps) => (
  <TableHead
    className={`cursor-pointer ${className ?? ''}`}
    role="button"
    tabIndex={0}
    onClick={onSort}
    onKeyDown={(e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onSort();
      }
    }}
  >
    {children} {active ? (dir === 'asc' ? '↑' : '↓') : ''}
  </TableHead>
);

export const CostPerUnitSection = ({ costRows }: CostPerUnitSectionProps) => {
  const fmt = useCurrencyFormat();
  const [sortKey, setSortKey] = useState<SortKey>('daysInStock');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [showAll, setShowAll] = useState(false);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortKey(key);
      setSortDir('desc');
    }
  };

  const sortedCostRows = useMemo(() => {
    return [...costRows].sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      if (av == null && bv == null) return 0;
      if (av == null) return 1;
      if (bv == null) return -1;
      if (typeof av === 'string' && typeof bv === 'string') {
        return sortDir === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av);
      }
      return sortDir === 'asc' ? Number(av) - Number(bv) : Number(bv) - Number(av);
    });
  }, [costRows, sortKey, sortDir]);

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Cost per Unitate</CardTitle>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        <Table className="table-fixed w-full">
          <TableHeader className="sticky top-0 z-10 bg-muted/40">
            <TableRow className="[&>th]:py-1.5 [&>th]:text-[12.5px]">
              <SortableHeader
                active={sortKey === 'make'}
                dir={sortDir}
                onSort={() => handleSort('make')}
              >
                Mașină
              </SortableHeader>
              <TableHead>Nr. Stoc</TableHead>
              <SortableHeader
                active={sortKey === 'totalCost'}
                dir={sortDir}
                onSort={() => handleSort('totalCost')}
                className="text-right"
              >
                Cost Total
              </SortableHeader>
              <TableHead className="text-right">Preț Listare</TableHead>
              <SortableHeader
                active={sortKey === 'margin'}
                dir={sortDir}
                onSort={() => handleSort('margin')}
                className="text-right"
              >
                Marjă
              </SortableHeader>
              <SortableHeader
                active={sortKey === 'marginPct'}
                dir={sortDir}
                onSort={() => handleSort('marginPct')}
                className="text-right"
              >
                %
              </SortableHeader>
              <SortableHeader
                active={sortKey === 'daysInStock'}
                dir={sortDir}
                onSort={() => handleSort('daysInStock')}
                className="text-right"
              >
                Zile
              </SortableHeader>
            </TableRow>
          </TableHeader>
          <TableBody>
            {(showAll ? sortedCostRows : sortedCostRows.slice(0, 50)).map((row) => (
              <TableRow key={row.id} className="hover:bg-muted/50">
                <TableCell className="font-medium truncate">
                  {row.make} {row.model} {row.year}
                </TableCell>
                <TableCell>{row.stockNumber}</TableCell>
                <TableCell className="text-right">{fmt(row.totalCost)}</TableCell>
                <TableCell className="text-right">{fmt(row.listPrice)}</TableCell>
                <TableCell className="text-right">
                  <span
                    className={
                      row.margin >= 0
                        ? 'text-green-600 dark:text-green-400'
                        : 'text-red-600 dark:text-red-400'
                    }
                  >
                    {fmt(row.margin)}
                  </span>
                </TableCell>
                <TableCell className="text-right">
                  <Badge
                    variant="outline"
                    className={`rounded-md ${marginPctBadgeClass(row.marginPct)}`}
                  >
                    {row.marginPct}%
                  </Badge>
                </TableCell>
                <TableCell className="text-right">{row.daysInStock}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {costRows.length > 50 && !showAll && (
          <button
            type="button"
            onClick={() => setShowAll(true)}
            className="text-sm text-primary hover:underline mt-2"
          >
            Se afișează primele 50 din {costRows.length} mașini. Apasă pentru a vedea toate.
          </button>
        )}
        {showAll && costRows.length > 50 && (
          <button
            type="button"
            onClick={() => setShowAll(false)}
            className="text-sm text-primary hover:underline mt-2"
          >
            Afișează doar primele 50
          </button>
        )}
      </CardContent>
    </Card>
  );
};
