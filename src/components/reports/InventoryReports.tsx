import { AlertTriangle, Download, ShieldAlert } from 'lucide-react';
import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  XAxis,
  YAxis,
} from 'recharts';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { type ReportFilters, type RiskLevel, useInventoryReport } from '@/hooks/useReportData';
import { currencyVal, exportToCSV, exportToPDF, fmtNum } from '@/lib/reportExport';
import { type Currency, formatCurrency } from '@/pages/reports/ReportsIndex';

const COLORS = [
  '#3b82f6',
  '#22c55e',
  '#f59e0b',
  '#ef4444',
  '#8b5cf6',
  '#6b7280',
  '#ec4899',
  '#14b8a6',
  '#f97316',
  '#64748b',
  '#a855f7',
  '#06b6d4',
  '#84cc16',
  '#e11d48',
  '#0ea5e9',
];

type SortKey = 'make' | 'totalCost' | 'margin' | 'marginPct' | 'daysInStock';

const AGE_CHART_CONFIG = { count: { label: 'Mașini', color: '#3b82f6' } };
const ROTATION_CHART_CONFIG = {
  sold: { label: 'Vândute', color: '#22c55e' },
  avgDays: { label: 'Zile medii', color: '#f59e0b' },
};
const COST_BREAKDOWN_CHART_CONFIG = { value: { label: 'Cost' } };

const RISK_BADGE_STYLES: Record<RiskLevel, string> = {
  critical:
    'bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800',
  high: 'bg-orange-100 text-orange-700 border-orange-200 dark:bg-orange-950 dark:text-orange-300 dark:border-orange-800',
  medium:
    'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800',
  low: 'bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800',
};
const RISK_LABELS: Record<RiskLevel, string> = {
  critical: 'Critic',
  high: 'Ridicat',
  medium: 'Mediu',
  low: 'Scăzut',
};

const sortRotation = <T extends Record<string, unknown>>(
  arr: T[],
  key: string,
  dir: 'asc' | 'desc'
): T[] => {
  return [...arr].sort((a, b) => {
    const av = a[key];
    const bv = b[key];
    if (av == null && bv == null) return 0;
    if (av == null) return 1;
    if (bv == null) return -1;
    if (typeof av === 'string' && typeof bv === 'string')
      return dir === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av);
    return dir === 'asc' ? Number(av) - Number(bv) : Number(bv) - Number(av);
  });
};

interface InventoryReportsProps {
  currency: Currency;
  filters: ReportFilters;
  exportSlotRef?: HTMLDivElement | null;
}

type RotSortKey = 'label' | 'avgDays' | 'count';
type SourceSortKey = 'source' | 'avgDays' | 'count';

export const InventoryReports = ({ currency, filters, exportSlotRef }: InventoryReportsProps) => {
  const {
    ageDistribution,
    costRows,
    totalStockCost,
    costBreakdown,
    avgDaysToSell,
    monthlyRotation,
    rotationByBrand,
    rotationByModel,
    rotationBySource,
    agingCars,
    carsAtRisk,
    availableCount,
    soldCount,
    isLoading,
  } = useInventoryReport(filters);

  const fmt = (v: number | null | undefined) => formatCurrency(v, currency);

  const [sortKey, setSortKey] = useState<SortKey>('daysInStock');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [showAll, setShowAll] = useState(false);

  const [brandSort, setBrandSort] = useState<{ key: RotSortKey; dir: 'asc' | 'desc' }>({
    key: 'avgDays',
    dir: 'asc',
  });
  const [modelSort, setModelSort] = useState<{ key: RotSortKey; dir: 'asc' | 'desc' }>({
    key: 'avgDays',
    dir: 'asc',
  });
  const [sourceSort, setSourceSort] = useState<{ key: SourceSortKey; dir: 'asc' | 'desc' }>({
    key: 'avgDays',
    dir: 'asc',
  });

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

  const sortedBrand = useMemo(
    () => sortRotation(rotationByBrand, brandSort.key, brandSort.dir),
    [rotationByBrand, brandSort]
  );
  const sortedModel = useMemo(
    () => sortRotation(rotationByModel, modelSort.key, modelSort.dir),
    [rotationByModel, modelSort]
  );
  const sortedSource = useMemo(
    () => sortRotation(rotationBySource, sourceSort.key, sourceSort.dir),
    [rotationBySource, sourceSort]
  );

  const maxBrandDays = useMemo(
    () => Math.max(...rotationByBrand.map((r) => r.avgDays), 1),
    [rotationByBrand]
  );
  const maxModelDays = useMemo(
    () => Math.max(...rotationByModel.map((r) => r.avgDays), 1),
    [rotationByModel]
  );
  const maxSourceDays = useMemo(
    () => Math.max(...rotationBySource.map((r) => r.avgDays), 1),
    [rotationBySource]
  );

  const toggleRotSort = <K extends string>(
    current: { key: K; dir: 'asc' | 'desc' },
    setter: (v: { key: K; dir: 'asc' | 'desc' }) => void,
    key: K
  ) => {
    if (current.key === key) setter({ key, dir: current.dir === 'asc' ? 'desc' : 'asc' });
    else setter({ key, dir: key === 'avgDays' ? 'asc' : 'desc' });
  };

  const sortArrow = (active: boolean, dir: 'asc' | 'desc') =>
    active ? (dir === 'asc' ? ' ↑' : ' ↓') : '';

  const handleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortKey(key);
      setSortDir('desc');
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-64 w-full" />
        ))}
      </div>
    );
  }

  const handleExportCSV = () => {
    exportToCSV(
      sortedCostRows,
      [
        { header: 'Mașină', accessor: (r) => `${r.make} ${r.model} ${r.year}` },
        { header: 'Nr. Stoc', accessor: (r) => r.stockNumber },
        { header: 'Cost Total', accessor: (r) => currencyVal(r.totalCost, currency) },
        { header: 'Preț Listare', accessor: (r) => currencyVal(r.listPrice, currency) },
        { header: 'Marjă', accessor: (r) => currencyVal(r.margin, currency) },
        { header: 'Marjă %', accessor: (r) => r.marginPct },
        { header: 'Zile în Stoc', accessor: (r) => r.daysInStock },
      ],
      'raport_inventar'
    );
  };

  const handleExportPDF = () => {
    exportToPDF({
      title: 'Raport Inventar',
      subtitle: 'Primkron CRM',
      currency,
      kpis: [
        { label: 'Stoc Disponibil', value: `${availableCount} mașini` },
        {
          label: 'Valoare Cost Stoc',
          value:
            fmtNum(currencyVal(totalStockCost, currency)) + (currency === 'RON' ? ' RON' : ' €'),
        },
        { label: 'Zile Medii Vânzare', value: `${avgDaysToSell} zile` },
        { label: 'Mașini Vândute', value: String(soldCount) },
      ],
      tables: [
        {
          title: 'Cost per Unitate',
          headers: ['Mașină', 'Nr. Stoc', 'Cost Total', 'Preț Listare', 'Marjă', '%', 'Zile'],
          rows: costRows
            .slice(0, 100)
            .map((r) => [
              `${r.make} ${r.model} ${r.year}`,
              r.stockNumber,
              fmtNum(currencyVal(r.totalCost, currency)),
              fmtNum(currencyVal(r.listPrice, currency)),
              fmtNum(currencyVal(r.margin, currency)),
              `${r.marginPct}%`,
              r.daysInStock,
            ]),
        },
      ],
    });
  };

  const exportButtons = (
    <>
      <Button variant="outline" size="sm" className="rounded-md" onClick={handleExportCSV}>
        <Download className="h-4 w-4 mr-1" /> CSV
      </Button>
      <Button variant="outline" size="sm" className="rounded-md" onClick={handleExportPDF}>
        <Download className="h-4 w-4 mr-1" /> PDF
      </Button>
    </>
  );

  return (
    <div className="space-y-6">
      {exportSlotRef ? (
        createPortal(exportButtons, exportSlotRef)
      ) : (
        <div className="flex justify-end gap-2">{exportButtons}</div>
      )}
      {/* KPI Summary */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="rounded-md border bg-muted/30 px-3 py-2">
          <p className="text-xs text-muted-foreground">Stoc Disponibil</p>
          <p className="text-lg font-bold">{availableCount} mașini</p>
        </div>
        <div className="rounded-md border bg-muted/30 px-3 py-2">
          <p className="text-xs text-muted-foreground">Valoare Stoc Cost</p>
          <p className="text-lg font-bold">{fmt(totalStockCost)}</p>
        </div>
        <div className="rounded-md border bg-muted/30 px-3 py-2">
          <p className="text-xs text-muted-foreground">Zile Medii Vânzare</p>
          <p className="text-lg font-bold">{avgDaysToSell} zile</p>
        </div>
        <div className="rounded-md border bg-muted/30 px-3 py-2">
          <p className="text-xs text-muted-foreground">Mașini Vândute</p>
          <p className="text-lg font-bold">{soldCount}</p>
        </div>
      </div>

      {/* Raport 1: Vechime Stoc */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Distribuție Vechime Stoc</CardTitle>
        </CardHeader>
        <CardContent>
          <ChartContainer config={AGE_CHART_CONFIG} className="h-[300px] w-full">
            <BarChart data={ageDistribution}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis
                dataKey="range"
                angle={-45}
                textAnchor="end"
                height={80}
                interval={0}
                tick={{ fontSize: 11 }}
              />
              <YAxis />
              <ChartTooltip content={<ChartTooltipContent />} />
              <Bar dataKey="count" fill="#3b82f6" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ChartContainer>
          <Table className="table-fixed w-full mt-4">
            <TableHeader className="sticky top-0 z-10 bg-muted/40">
              <TableRow className="[&>th]:py-1.5 [&>th]:text-[12.5px]">
                <TableHead>Interval</TableHead>
                <TableHead className="text-right">Mașini</TableHead>
                <TableHead className="text-right">Valoare Cost</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {ageDistribution.map((row) => (
                <TableRow key={row.range} className="hover:bg-muted/50">
                  <TableCell>{row.range}</TableCell>
                  <TableCell className="text-right">{row.count}</TableCell>
                  <TableCell className="text-right">{fmt(row.value)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Raport 2: Cost per Unitate */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Cost per Unitate</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <Table className="table-fixed w-full">
            <TableHeader className="sticky top-0 z-10 bg-muted/40">
              <TableRow className="[&>th]:py-1.5 [&>th]:text-[12.5px]">
                <TableHead
                  className="cursor-pointer"
                  role="button"
                  tabIndex={0}
                  onClick={() => handleSort('make')}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleSort('make');
                    }
                  }}
                >
                  Mașină {sortKey === 'make' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                </TableHead>
                <TableHead>Nr. Stoc</TableHead>
                <TableHead
                  className="text-right cursor-pointer"
                  role="button"
                  tabIndex={0}
                  onClick={() => handleSort('totalCost')}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleSort('totalCost');
                    }
                  }}
                >
                  Cost Total {sortKey === 'totalCost' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                </TableHead>
                <TableHead className="text-right">Preț Listare</TableHead>
                <TableHead
                  className="text-right cursor-pointer"
                  role="button"
                  tabIndex={0}
                  onClick={() => handleSort('margin')}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleSort('margin');
                    }
                  }}
                >
                  Marjă {sortKey === 'margin' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                </TableHead>
                <TableHead
                  className="text-right cursor-pointer"
                  role="button"
                  tabIndex={0}
                  onClick={() => handleSort('marginPct')}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleSort('marginPct');
                    }
                  }}
                >
                  % {sortKey === 'marginPct' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                </TableHead>
                <TableHead
                  className="text-right cursor-pointer"
                  role="button"
                  tabIndex={0}
                  onClick={() => handleSort('daysInStock')}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleSort('daysInStock');
                    }
                  }}
                >
                  Zile {sortKey === 'daysInStock' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                </TableHead>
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
                      className={`rounded-md ${row.marginPct >= 10 ? 'bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800' : row.marginPct >= 0 ? 'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800' : 'bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800'}`}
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
              onClick={() => setShowAll(true)}
              className="text-sm text-primary hover:underline mt-2"
            >
              Se afișează primele 50 din {costRows.length} mașini. Apasă pentru a vedea toate.
            </button>
          )}
          {showAll && costRows.length > 50 && (
            <button
              onClick={() => setShowAll(false)}
              className="text-sm text-primary hover:underline mt-2"
            >
              Afișează doar primele 50
            </button>
          )}
        </CardContent>
      </Card>

      {/* Raport 3: Cost Ansamblu Stoc */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">
            Breakdown Costuri Stoc Total: {fmt(totalStockCost)}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {costBreakdown.length > 0 ? (
            <div className="flex flex-col md:flex-row md:items-center gap-6">
              {/* Pie Chart */}
              <ChartContainer
                config={COST_BREAKDOWN_CHART_CONFIG}
                className="h-[300px] w-full md:w-1/2 shrink-0"
              >
                <PieChart>
                  <Pie
                    data={costBreakdown}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={100}
                    label={({ name, percent }) =>
                      percent >= 0.08 ? `${(percent * 100).toFixed(0)}%` : ''
                    }
                    labelLine={({ percent }) => percent >= 0.08}
                  >
                    {costBreakdown.map((_, i) => (
                      <Cell key={i} fill={COLORS[i % COLORS.length]} />
                    ))}
                  </Pie>
                  <ChartTooltip
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const entry = payload[0];
                      const pct =
                        totalStockCost > 0
                          ? (((entry.value as number) / totalStockCost) * 100).toFixed(1)
                          : '0';
                      return (
                        <div className="rounded-md border bg-background px-3 py-2 shadow-sm">
                          <p className="text-sm font-medium">{entry.name}</p>
                          <p className="text-sm text-muted-foreground">
                            {fmt(entry.value as number)} ({pct}%)
                          </p>
                        </div>
                      );
                    }}
                  />
                </PieChart>
              </ChartContainer>
              {/* Legend — lateral pe desktop, sub chart pe mobile */}
              <div className="flex flex-wrap md:flex-col gap-2 md:gap-1.5 justify-center md:justify-start">
                {costBreakdown.map((item, i) => {
                  const pct =
                    totalStockCost > 0 ? ((item.value / totalStockCost) * 100).toFixed(1) : '0';
                  return (
                    <div key={item.name} className="flex items-center gap-2 text-sm">
                      <span
                        className="h-3 w-3 rounded-full shrink-0"
                        style={{ backgroundColor: COLORS[i % COLORS.length] }}
                      />
                      <span className="text-foreground font-medium">{item.name}</span>
                      <span className="text-muted-foreground">
                        {fmt(item.value)} ({pct}%)
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <p className="text-muted-foreground text-center py-8">
              {availableCount === 0 ? 'Nu există mașini în stoc.' : 'Nu există date de costuri.'}
            </p>
          )}
        </CardContent>
      </Card>

      {/* Raport 9: Rotație Stoc */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Rotație Stoc (ultimele 6 luni)</CardTitle>
        </CardHeader>
        <CardContent>
          <ChartContainer config={ROTATION_CHART_CONFIG} className="h-[300px] w-full">
            <ComposedChart data={monthlyRotation}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis
                dataKey="month"
                angle={-45}
                textAnchor="end"
                height={80}
                interval={0}
                tick={{ fontSize: 11 }}
              />
              <YAxis yAxisId="left" />
              <YAxis yAxisId="right" orientation="right" />
              <ChartTooltip content={<ChartTooltipContent />} />
              <Bar yAxisId="left" dataKey="sold" fill="#22c55e" radius={[4, 4, 0, 0]} />
              <Line yAxisId="right" dataKey="avgDays" stroke="#f59e0b" strokeWidth={2} dot />
            </ComposedChart>
          </ChartContainer>
        </CardContent>
      </Card>

      {/* Raport 9b: Rotație per Brand */}
      <div className="grid md:grid-cols-2 gap-6">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Rotație per Brand</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <Table className="table-fixed w-full">
              <TableHeader className="sticky top-0 z-10 bg-muted/40">
                <TableRow className="[&>th]:py-1.5 [&>th]:text-[12.5px]">
                  <TableHead
                    className="cursor-pointer select-none"
                    role="button"
                    tabIndex={0}
                    onClick={() => toggleRotSort(brandSort, setBrandSort, 'label')}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        toggleRotSort(brandSort, setBrandSort, 'label');
                      }
                    }}
                  >
                    Brand{sortArrow(brandSort.key === 'label', brandSort.dir)}
                  </TableHead>
                  <TableHead
                    className="text-right cursor-pointer select-none w-[80px]"
                    role="button"
                    tabIndex={0}
                    onClick={() => toggleRotSort(brandSort, setBrandSort, 'count')}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        toggleRotSort(brandSort, setBrandSort, 'count');
                      }
                    }}
                  >
                    Vândute{sortArrow(brandSort.key === 'count', brandSort.dir)}
                  </TableHead>
                  <TableHead
                    className="text-right cursor-pointer select-none w-[90px]"
                    role="button"
                    tabIndex={0}
                    onClick={() => toggleRotSort(brandSort, setBrandSort, 'avgDays')}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        toggleRotSort(brandSort, setBrandSort, 'avgDays');
                      }
                    }}
                  >
                    Zile Medii{sortArrow(brandSort.key === 'avgDays', brandSort.dir)}
                  </TableHead>
                  <TableHead className="w-[120px]">Viteză</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sortedBrand.map((row) => (
                  <TableRow key={row.label} className="hover:bg-muted/50">
                    <TableCell className="font-medium">{row.label}</TableCell>
                    <TableCell className="text-right">{row.count}</TableCell>
                    <TableCell className="text-right">{row.avgDays}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1.5">
                        <div className="h-2 rounded-md flex-1 bg-muted overflow-hidden">
                          <div
                            className="h-full rounded-md transition-all"
                            style={{
                              width: `${Math.max(4, maxBrandDays > 0 ? Math.min(100, (1 - row.avgDays / maxBrandDays) * 100) : 0)}%`,
                              backgroundColor:
                                row.avgDays <= maxBrandDays * 0.33
                                  ? '#22c55e'
                                  : row.avgDays <= maxBrandDays * 0.66
                                    ? '#f59e0b'
                                    : '#ef4444',
                            }}
                          />
                        </div>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
                {rotationByBrand.length === 0 && (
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

        {/* Raport 9c: Rotație per Model */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Rotație per Model</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <Table className="table-fixed w-full">
              <TableHeader className="sticky top-0 z-10 bg-muted/40">
                <TableRow className="[&>th]:py-1.5 [&>th]:text-[12.5px]">
                  <TableHead
                    className="cursor-pointer select-none"
                    role="button"
                    tabIndex={0}
                    onClick={() => toggleRotSort(modelSort, setModelSort, 'label')}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        toggleRotSort(modelSort, setModelSort, 'label');
                      }
                    }}
                  >
                    Model{sortArrow(modelSort.key === 'label', modelSort.dir)}
                  </TableHead>
                  <TableHead
                    className="text-right cursor-pointer select-none w-[80px]"
                    role="button"
                    tabIndex={0}
                    onClick={() => toggleRotSort(modelSort, setModelSort, 'count')}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        toggleRotSort(modelSort, setModelSort, 'count');
                      }
                    }}
                  >
                    Vândute{sortArrow(modelSort.key === 'count', modelSort.dir)}
                  </TableHead>
                  <TableHead
                    className="text-right cursor-pointer select-none w-[90px]"
                    role="button"
                    tabIndex={0}
                    onClick={() => toggleRotSort(modelSort, setModelSort, 'avgDays')}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        toggleRotSort(modelSort, setModelSort, 'avgDays');
                      }
                    }}
                  >
                    Zile Medii{sortArrow(modelSort.key === 'avgDays', modelSort.dir)}
                  </TableHead>
                  <TableHead className="w-[120px]">Viteză</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sortedModel.slice(0, 20).map((row) => (
                  <TableRow key={row.label} className="hover:bg-muted/50">
                    <TableCell className="font-medium">{row.label}</TableCell>
                    <TableCell className="text-right">{row.count}</TableCell>
                    <TableCell className="text-right">{row.avgDays}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1.5">
                        <div className="h-2 rounded-md flex-1 bg-muted overflow-hidden">
                          <div
                            className="h-full rounded-md transition-all"
                            style={{
                              width: `${Math.max(4, maxModelDays > 0 ? Math.min(100, (1 - row.avgDays / maxModelDays) * 100) : 0)}%`,
                              backgroundColor:
                                row.avgDays <= maxModelDays * 0.33
                                  ? '#22c55e'
                                  : row.avgDays <= maxModelDays * 0.66
                                    ? '#f59e0b'
                                    : '#ef4444',
                            }}
                          />
                        </div>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
                {rotationByModel.length === 0 && (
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
      </div>

      {/* Raport 10: Rotație per Sursă Lead */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Rotație per Sursă Lead</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <Table className="table-fixed w-full">
            <TableHeader className="sticky top-0 z-10 bg-muted/40">
              <TableRow className="[&>th]:py-1.5 [&>th]:text-[12.5px]">
                <TableHead
                  className="cursor-pointer select-none"
                  role="button"
                  tabIndex={0}
                  onClick={() =>
                    toggleRotSort(sourceSort, setSourceSort, 'source' as SourceSortKey)
                  }
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      toggleRotSort(sourceSort, setSourceSort, 'source' as SourceSortKey);
                    }
                  }}
                >
                  Sursă Lead{sortArrow(sourceSort.key === 'source', sourceSort.dir)}
                </TableHead>
                <TableHead
                  className="text-right cursor-pointer select-none w-[80px]"
                  role="button"
                  tabIndex={0}
                  onClick={() => toggleRotSort(sourceSort, setSourceSort, 'count' as SourceSortKey)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      toggleRotSort(sourceSort, setSourceSort, 'count' as SourceSortKey);
                    }
                  }}
                >
                  Vândute{sortArrow(sourceSort.key === 'count', sourceSort.dir)}
                </TableHead>
                <TableHead
                  className="text-right cursor-pointer select-none w-[100px]"
                  role="button"
                  tabIndex={0}
                  onClick={() =>
                    toggleRotSort(sourceSort, setSourceSort, 'avgDays' as SourceSortKey)
                  }
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      toggleRotSort(sourceSort, setSourceSort, 'avgDays' as SourceSortKey);
                    }
                  }}
                >
                  Zile Medii{sortArrow(sourceSort.key === 'avgDays', sourceSort.dir)}
                </TableHead>
                <TableHead className="w-[200px]">Viteză Relativă</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sortedSource.map((row) => (
                <TableRow key={row.source} className="hover:bg-muted/50">
                  <TableCell className="font-medium">{row.source}</TableCell>
                  <TableCell className="text-right">{row.count}</TableCell>
                  <TableCell className="text-right">{row.avgDays}</TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1.5">
                      <div className="h-2 rounded-md flex-1 bg-muted overflow-hidden">
                        <div
                          className="h-full rounded-md transition-all"
                          style={{
                            width: `${Math.max(4, maxSourceDays > 0 ? Math.min(100, (1 - row.avgDays / maxSourceDays) * 100) : 0)}%`,
                            backgroundColor:
                              row.avgDays <= maxSourceDays * 0.33
                                ? '#22c55e'
                                : row.avgDays <= maxSourceDays * 0.66
                                  ? '#f59e0b'
                                  : '#ef4444',
                          }}
                        />
                      </div>
                      <span className="text-xs text-muted-foreground w-[32px] text-right shrink-0">
                        {row.avgDays}z
                      </span>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
              {rotationBySource.length === 0 && (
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

      {/* Raport 13: Pierderi Stoc Îmbătrânit */}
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
                  <TableHead className="text-right">Zile</TableHead>
                  <TableHead className="text-right">Cost Total</TableHead>
                  <TableHead className="text-right">Marjă Inițială</TableHead>
                  <TableHead className="text-right">Val. Estimată</TableHead>
                  <TableHead className="text-right">Marjă Actuală</TableHead>
                  <TableHead className="text-right">Pierdere Marjă</TableHead>
                  <TableHead className="text-right">% Pierdere</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {agingCars.map((row) => (
                  <TableRow key={row.id} className="hover:bg-muted/50">
                    <TableCell className="font-medium truncate">
                      {row.make} {row.model} {row.year}
                    </TableCell>
                    <TableCell>{row.stockNumber}</TableCell>
                    <TableCell className="text-right">
                      <Badge
                        variant="outline"
                        className="rounded-md bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800"
                      >
                        {row.daysInStock}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">{fmt(row.totalCost)}</TableCell>
                    <TableCell className="text-right">{fmt(row.initialMargin)}</TableCell>
                    <TableCell className="text-right text-muted-foreground">
                      {fmt(row.currentEstimatedValue)}
                    </TableCell>
                    <TableCell className="text-right">
                      <span
                        className={
                          row.currentMargin >= 0
                            ? 'text-green-600 dark:text-green-400'
                            : 'text-red-600 dark:text-red-400'
                        }
                      >
                        {fmt(row.currentMargin)}
                      </span>
                    </TableCell>
                    <TableCell className="text-right text-red-600 dark:text-red-400 font-medium">
                      {fmt(row.marginLoss)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Badge
                        variant="outline"
                        className={`rounded-md ${row.marginLossPct >= 50 ? 'bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800' : row.marginLossPct >= 20 ? 'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800' : 'bg-muted text-muted-foreground border-border'}`}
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

      {/* Raport 14: Scorare Risc Mașini */}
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
                  <TableHead className="text-right">Zile Stoc</TableHead>
                  <TableHead className="text-right">Marjă</TableHead>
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
                      <span
                        className={`text-xs font-medium ${row.riskLevel === 'critical' ? 'text-red-600 dark:text-red-400' : row.riskLevel === 'high' ? 'text-orange-600 dark:text-orange-400' : row.riskLevel === 'medium' ? 'text-amber-600 dark:text-amber-400' : 'text-green-600 dark:text-green-400'}`}
                      >
                        {RISK_LABELS[row.riskLevel]}
                      </span>
                    </TableCell>
                    <TableCell className="text-right">{row.daysInStock}</TableCell>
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
                    <TableCell className="text-center">
                      <span
                        className={`text-xs tabular-nums ${row.ageScore >= 60 ? 'text-red-600 dark:text-red-400' : row.ageScore >= 30 ? 'text-amber-600 dark:text-amber-400' : 'text-muted-foreground'}`}
                      >
                        {row.ageScore}
                      </span>
                    </TableCell>
                    <TableCell className="text-center">
                      <span
                        className={`text-xs tabular-nums ${row.priceScore >= 60 ? 'text-red-600 dark:text-red-400' : row.priceScore >= 40 ? 'text-amber-600 dark:text-amber-400' : 'text-muted-foreground'}`}
                      >
                        {row.priceScore}
                      </span>
                    </TableCell>
                    <TableCell className="text-center">
                      <span
                        className={`text-xs tabular-nums ${row.marginScore >= 70 ? 'text-red-600 dark:text-red-400' : row.marginScore >= 40 ? 'text-amber-600 dark:text-amber-400' : 'text-muted-foreground'}`}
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
    </div>
  );
};
