import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { differenceInCalendarDays, parseISO } from 'date-fns';
import { AlertTriangle, Clock, TrendingDown } from 'lucide-react';
import { useMemo } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { cn } from '@/lib/utils';

const STOCK_STATUSES = ['available', 'reserved', 'in_transit', 'in_compliance'] as const;
const OLD_STOCK_THRESHOLD_DAYS = 90;

interface AgeRange {
  label: string;
  min: number;
  max: number;
  colorClass: string;
  bgClass: string;
}

const AGE_RANGES: AgeRange[] = [
  { label: '0-30 zile', min: 0, max: 30, colorClass: 'bg-green-500', bgClass: 'bg-green-100' },
  { label: '31-60 zile', min: 31, max: 60, colorClass: 'bg-yellow-500', bgClass: 'bg-yellow-100' },
  { label: '61-90 zile', min: 61, max: 90, colorClass: 'bg-orange-500', bgClass: 'bg-orange-100' },
  { label: '91-120 zile', min: 91, max: 120, colorClass: 'bg-red-400', bgClass: 'bg-red-100' },
  {
    label: '121+ zile',
    min: 121,
    max: Number.POSITIVE_INFINITY,
    colorClass: 'bg-red-600',
    bgClass: 'bg-red-100',
  },
];

function daysInStock(invoiceDate: string): number {
  const parsed = parseISO(invoiceDate);
  if (Number.isNaN(parsed.getTime())) return 0;
  const days = differenceInCalendarDays(new Date(), parsed);
  return days < 0 ? 0 : days;
}

export function InventoryAgeCard() {
  const { dealershipId } = useAuth();

  const {
    data: rows = [],
    isLoading,
    isError,
  } = useQuery({
    queryKey: ['inventory-age', dealershipId],
    queryFn: async () => {
      if (!dealershipId) return [];
      // Lean projection: only invoice_date is needed for age bucketing.
      // Filtering null invoice_date here keeps the metric consistent with
      // CarsIndex (`ageRange` filter excludes them) and avoids skewing 0-30.
      const { data, error } = await supabase
        .from('cars')
        .select('id, invoice_date')
        .eq('dealership_id', dealershipId)
        .is('deleted_at', null)
        .in('status', STOCK_STATUSES as unknown as string[])
        .not('invoice_date', 'is', null);
      if (error) throw error;
      return (data ?? []) as { id: string; invoice_date: string }[];
    },
    enabled: !!dealershipId,
    staleTime: 5 * 60 * 1000,
    placeholderData: keepPreviousData,
  });

  const stats = useMemo(() => {
    if (!rows.length) return null;
    const counts = AGE_RANGES.map(() => 0);
    let oldStockCount = 0;
    for (const car of rows) {
      const days = daysInStock(car.invoice_date);
      if (days > OLD_STOCK_THRESHOLD_DAYS) oldStockCount++;
      const idx = AGE_RANGES.findIndex((r) => days >= r.min && days <= r.max);
      if (idx !== -1) counts[idx]++;
    }
    const total = rows.length;
    const distribution = AGE_RANGES.map((range, i) => ({ ...range, count: counts[i] }));
    return {
      distribution,
      total,
      oldStockCount,
      oldStockPercentage: Math.round((oldStockCount / total) * 100),
    };
  }, [rows]);

  if (isLoading) {
    return (
      <Card className="h-full flex flex-col">
        <CardHeader>
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-4 w-64 mt-1" />
        </CardHeader>
        <CardContent className="space-y-3">
          {[1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-6 w-full" />
          ))}
        </CardContent>
      </Card>
    );
  }

  if (isError) {
    return (
      <Card className="h-full flex flex-col">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm">
            <Clock className="h-4 w-4 text-[#FF4500]" />
            Distribuție Vechime Stoc
          </CardTitle>
          <CardDescription>Nu s-au putut încărca datele de inventar</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  if (!stats) {
    return (
      <Card className="h-full flex flex-col">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm">
            <Clock className="h-4 w-4 text-[#FF4500]" />
            Distribuție Vechime Stoc
          </CardTitle>
          <CardDescription>Nu există mașini în inventar</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <Card className="h-full flex flex-col">
      <CardHeader className="pb-3 shrink-0">
        <CardTitle className="flex items-center gap-2 text-sm">
          <TrendingDown className="h-4 w-4 text-[#FF4500]" />
          Distribuție Vechime Stoc
        </CardTitle>
        <CardDescription>Analiza duratei mașinilor în inventar</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 flex-1 overflow-y-auto">
        {stats.distribution.map((range) => {
          const percentage = Math.round((range.count / stats.total) * 100);
          return (
            <div key={range.label} className="space-y-1">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">{range.label}</span>
                <span className="font-medium">
                  {range.count} mașini ({percentage}%)
                </span>
              </div>
              <div
                role="progressbar"
                aria-label={`${range.label}: ${range.count} mașini, ${percentage}%`}
                aria-valuenow={percentage}
                aria-valuemin={0}
                aria-valuemax={100}
                className={cn(
                  'h-2 rounded-full overflow-hidden',
                  percentage > 0 ? range.bgClass : 'bg-muted'
                )}
              >
                <div
                  className={cn('h-full rounded-full', range.colorClass)}
                  style={{ width: `${percentage}%` }}
                />
              </div>
            </div>
          );
        })}

        {stats.oldStockCount > 0 && (
          <div className="mt-4 flex items-start gap-2 rounded-md bg-destructive/10 p-3 text-sm">
            <AlertTriangle className="h-4 w-4 text-destructive mt-0.5 flex-shrink-0" />
            <span>
              <strong>{stats.oldStockCount} mașini</strong> peste {OLD_STOCK_THRESHOLD_DAYS} zile (
              {stats.oldStockPercentage}% din inventar)
            </span>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
