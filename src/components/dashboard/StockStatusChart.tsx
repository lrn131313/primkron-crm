import { useQuery } from '@tanstack/react-query';
import { Car, Warehouse } from 'lucide-react';
import { Cell, Label, Pie, PieChart } from 'recharts';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';

interface StatusCount {
  status: string;
  count: number;
}

const STATUS_CONFIG: Record<string, { label: string; color: string }> = {
  available: { label: 'Disponibile', color: '#22c55e' },
  reserved: { label: 'Rezervate', color: '#eab308' },
  sold: { label: 'Vândute', color: '#3b82f6' },
  in_transit: { label: 'În tranzit', color: '#8b5cf6' },
  in_compliance: { label: 'În conformare', color: '#f97316' },
  pending_documents: { label: 'Documente lipsă', color: '#ef4444' },
};

const chartConfig = Object.fromEntries(
  Object.entries(STATUS_CONFIG).map(([key, val]) => [key, { label: val.label, color: val.color }])
);

export function StockStatusChart() {
  const { dealershipId } = useAuth();

  const { data: statusData, isLoading } = useQuery({
    queryKey: ['stock-status', dealershipId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('cars')
        .select('status')
        .eq('dealership_id', dealershipId!)
        .is('deleted_at', null);

      if (error) throw error;

      const counts: Record<string, number> = {};
      for (const car of data || []) {
        const s = car.status || 'available';
        counts[s] = (counts[s] || 0) + 1;
      }

      return Object.entries(counts)
        .map(([status, count]) => ({ status, count }))
        .filter((d) => d.count > 0)
        .sort((a, b) => b.count - a.count) as StatusCount[];
    },
    enabled: !!dealershipId,
    retry: 2,
    refetchInterval: 5 * 60 * 1000,
  });

  if (isLoading) {
    return (
      <Card className="h-full flex flex-col">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Warehouse className="h-5 w-5 text-[#FF4500]" />
            Stoc per Status
          </CardTitle>
        </CardHeader>
        <CardContent className="flex-1 overflow-hidden">
          <Skeleton className="h-[250px] w-full" />
        </CardContent>
      </Card>
    );
  }

  const total = statusData?.reduce((sum, d) => sum + d.count, 0) || 0;

  if (!total) {
    return (
      <Card className="h-full flex flex-col">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Warehouse className="h-5 w-5 text-[#FF4500]" />
            Stoc per Status
          </CardTitle>
        </CardHeader>
        <CardContent className="flex-1 flex items-center justify-center">
          <div className="flex flex-col items-center justify-center py-6 text-center">
            <div className="p-3 bg-muted/50 rounded-full">
              <Car className="h-8 w-8 text-muted-foreground/50" />
            </div>
            <p className="mt-2 text-sm text-muted-foreground">Stoc gol</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="h-full flex flex-col">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Warehouse className="h-5 w-5 text-[#FF4500]" />
          Stoc per Status
        </CardTitle>
      </CardHeader>
      <CardContent className="flex-1 overflow-hidden">
        <div className="flex items-center gap-6 h-full">
          {/* Donut Chart */}
          <div className="shrink-0">
            <ChartContainer config={chartConfig} className="h-[160px] w-[160px]">
              <PieChart>
                <Pie
                  data={statusData}
                  dataKey="count"
                  nameKey="status"
                  cx="50%"
                  cy="50%"
                  innerRadius={50}
                  outerRadius={65}
                  paddingAngle={2}
                  strokeWidth={2}
                  stroke="hsl(var(--background))"
                  className="cursor-pointer"
                >
                  <Label
                    content={() => (
                      <text x="50%" y="50%" textAnchor="middle" dominantBaseline="middle">
                        <tspan x="50%" dy="-6" className="fill-foreground text-xl font-bold">
                          {total}
                        </tspan>
                        <tspan x="50%" dy="16" className="fill-muted-foreground text-[9px]">
                          mașini
                        </tspan>
                      </text>
                    )}
                  />
                  {statusData?.map((entry) => (
                    <Cell
                      key={entry.status}
                      fill={STATUS_CONFIG[entry.status]?.color || '#94a3b8'}
                      className="cursor-pointer"
                    />
                  ))}
                </Pie>
                <ChartTooltip
                  content={
                    <ChartTooltipContent
                      formatter={(value, name) => {
                        const config = STATUS_CONFIG[name as string];
                        return (
                          <div className="flex items-center gap-2">
                            <div
                              className="h-2.5 w-2.5 shrink-0 rounded-[2px]"
                              style={{ backgroundColor: config?.color }}
                            />
                            <span className="text-muted-foreground">{config?.label || name}:</span>
                            <span className="font-mono font-medium tabular-nums">{value}</span>
                          </div>
                        );
                      }}
                      hideLabel
                    />
                  }
                />
              </PieChart>
            </ChartContainer>
          </div>

          {/* Legend */}
          <div className="flex-1 space-y-1">
            {statusData?.map((entry) => {
              const config = STATUS_CONFIG[entry.status];
              const pct = Math.round((entry.count / total) * 100);
              return (
                <div key={entry.status} className="flex items-center justify-between text-xs py-1">
                  <div className="flex items-center gap-1.5">
                    <div
                      className="h-2.5 w-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: config?.color || '#94a3b8' }}
                    />
                    <span className="text-muted-foreground">{config?.label || entry.status}</span>
                  </div>
                  <span className="font-medium tabular-nums">
                    {entry.count} ({pct}%)
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
