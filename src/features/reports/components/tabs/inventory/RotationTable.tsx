import { useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { sortArrow, sortRotation } from './helpers';

/**
 * Generic rotation table — used three times on the Inventory tab to show
 * "vândute / zile medii" cohorts (per brand, per model, per lead source).
 * The three callers share the same shape (label + count + avgDays); the
 * label key differs (`label` vs `source`) so the prop `labelKey` exposes it.
 */
type BaseRotationRow = { count: number; avgDays: number };

interface RotationTableProps<TRow extends BaseRotationRow> {
  title: string;
  rows: TRow[];
  labelKey: keyof TRow & string;
  labelHeader: string;
  /** Truncate the rendered list (e.g. top-20 for models). */
  topN?: number;
  /** Renders an extra "Xz" suffix in the velocity bar cell — used by the source variant. */
  showAvgDaysBadge?: boolean;
  velocityHeader?: string;
}

export const RotationTable = <TRow extends BaseRotationRow>({
  title,
  rows,
  labelKey,
  labelHeader,
  topN,
  showAvgDaysBadge = false,
  velocityHeader = 'Viteză',
}: RotationTableProps<TRow>) => {
  type SortKey = (keyof TRow & string) | 'avgDays' | 'count';
  const [sort, setSort] = useState<{ key: SortKey; dir: 'asc' | 'desc' }>({
    key: 'avgDays',
    dir: 'asc',
  });

  const toggleSort = (key: SortKey) => {
    if (sort.key === key) setSort({ key, dir: sort.dir === 'asc' ? 'desc' : 'asc' });
    else setSort({ key, dir: key === 'avgDays' ? 'asc' : 'desc' });
  };

  const sortedRows = useMemo(
    () => sortRotation(rows, sort.key as keyof TRow & string, sort.dir),
    [rows, sort]
  );

  const visibleRows = topN ? sortedRows.slice(0, topN) : sortedRows;
  const maxDays = useMemo(() => Math.max(...rows.map((r) => r.avgDays), 1), [rows]);

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        <Table className="table-fixed w-full">
          <TableHeader className="sticky top-0 z-10 bg-muted/40">
            <TableRow className="[&>th]:py-1.5 [&>th]:text-[12.5px]">
              <TableHead
                className="cursor-pointer select-none"
                role="button"
                tabIndex={0}
                onClick={() => toggleSort(labelKey as SortKey)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    toggleSort(labelKey as SortKey);
                  }
                }}
              >
                {labelHeader}
                {sortArrow(sort.key === labelKey, sort.dir)}
              </TableHead>
              <TableHead
                className="text-right cursor-pointer select-none w-[80px]"
                role="button"
                tabIndex={0}
                onClick={() => toggleSort('count')}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    toggleSort('count');
                  }
                }}
              >
                Vândute{sortArrow(sort.key === 'count', sort.dir)}
              </TableHead>
              <TableHead
                className="text-right cursor-pointer select-none w-[100px]"
                role="button"
                tabIndex={0}
                onClick={() => toggleSort('avgDays')}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    toggleSort('avgDays');
                  }
                }}
              >
                Zile Medii{sortArrow(sort.key === 'avgDays', sort.dir)}
              </TableHead>
              <TableHead className={showAvgDaysBadge ? 'w-[200px]' : 'w-[120px]'}>
                {velocityHeader}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visibleRows.map((row) => {
              const label = String(row[labelKey] ?? '');
              const widthPct = Math.max(
                4,
                maxDays > 0 ? Math.min(100, (1 - row.avgDays / maxDays) * 100) : 0
              );
              const barColor =
                row.avgDays <= maxDays * 0.33
                  ? '#22c55e'
                  : row.avgDays <= maxDays * 0.66
                    ? '#f59e0b'
                    : '#ef4444';
              return (
                <TableRow key={label} className="hover:bg-muted/50">
                  <TableCell className="font-medium">{label}</TableCell>
                  <TableCell className="text-right">{row.count}</TableCell>
                  <TableCell className="text-right">{row.avgDays}</TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1.5">
                      <div className="h-2 rounded-md flex-1 bg-muted overflow-hidden">
                        <div
                          className="h-full rounded-md transition-all"
                          style={{
                            width: `${widthPct}%`,
                            backgroundColor: barColor,
                          }}
                        />
                      </div>
                      {showAvgDaysBadge && (
                        <span className="text-xs text-muted-foreground w-[32px] text-right shrink-0">
                          {row.avgDays}z
                        </span>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
            {rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={4} className="text-center text-muted-foreground">
                  Nu există date.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
};
