import { useAuth } from '@/hooks/useAuth';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { LineChart, Line, XAxis, YAxis, CartesianGrid } from 'recharts';
import { Skeleton } from '@/components/ui/skeleton';
import { TrendingUp, BarChart3 } from 'lucide-react';

interface MonthlySales {
  month_label: string;
  total_sales: number;
  total_revenue: number;
}

const chartConfig = {
  total_sales: {
    label: 'Vânzări',
    color: '#FF4500',
  },
};

export function SalesTrendChart() {
  const { dealershipId } = useAuth();

  const { data: salesData, isLoading } = useQuery({
    queryKey: ['monthly-sales', dealershipId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_monthly_sales', {
        p_dealership_id: dealershipId!,
      });
      if (error) throw error;
      return (data as MonthlySales[]) || [];
    },
    enabled: !!dealershipId,
    retry: 2,
  });

  if (isLoading) {
    return (
      <Card className="h-full flex flex-col">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <TrendingUp className="h-5 w-5 text-[#FF4500]" />
            Trend Vânzări (12 Luni)
          </CardTitle>
        </CardHeader>
        <CardContent className="flex-1 overflow-hidden">
          <Skeleton className="h-full w-full" />
        </CardContent>
      </Card>
    );
  }

  const hasData = salesData && salesData.some((d) => d.total_sales > 0);

  if (!hasData) {
    return (
      <Card className="h-full flex flex-col">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <TrendingUp className="h-5 w-5 text-[#FF4500]" />
            Trend Vânzări (12 Luni)
          </CardTitle>
        </CardHeader>
        <CardContent className="flex-1 flex flex-col items-center justify-center text-muted-foreground">
          <BarChart3 className="h-10 w-10 mb-2" />
          <p className="text-sm">Nicio vânzare înregistrată</p>
        </CardContent>
      </Card>
    );
  }

  // Shorten month labels for the X axis (e.g., "Mar 2026" → "Mar")
  const chartData = salesData!.map((d) => ({
    ...d,
    short_label: d.month_label.split(' ')[0],
  }));

  return (
    <Card className="h-full flex flex-col">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <TrendingUp className="h-5 w-5 text-[#FF4500]" />
          Trend Vânzări (12 Luni)
        </CardTitle>
      </CardHeader>
      <CardContent className="flex-1 overflow-hidden">
        <ChartContainer config={chartConfig} className="h-full w-full">
          <LineChart data={chartData} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
            <XAxis
              dataKey="short_label"
              tickLine={false}
              axisLine={false}
              className="text-xs"
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              allowDecimals={false}
              className="text-xs"
            />
            <ChartTooltip
              content={
                <ChartTooltipContent
                  labelFormatter={(_, payload) => {
                    if (payload?.[0]?.payload?.month_label) {
                      return payload[0].payload.month_label;
                    }
                    return '';
                  }}
                  formatter={(value, name, item) => {
                    const revenue = item?.payload?.total_revenue;
                    return (
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center gap-2">
                          <div className="h-2.5 w-2.5 shrink-0 rounded-[2px] bg-[#FF4500]" />
                          <span className="text-muted-foreground">Contracte:</span>
                          <span className="font-mono font-medium tabular-nums">
                            {value}
                          </span>
                        </div>
                        {revenue != null && revenue > 0 && (
                          <div className="flex items-center gap-2">
                            <div className="h-2.5 w-2.5 shrink-0 rounded-[2px] bg-emerald-500" />
                            <span className="text-muted-foreground">Venit:</span>
                            <span className="font-mono font-medium tabular-nums">
                              {new Intl.NumberFormat('ro-RO', {
                                style: 'currency',
                                currency: 'RON',
                                maximumFractionDigits: 0,
                              }).format(revenue)}
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  }}
                />
              }
            />
            <Line
              type="monotone"
              dataKey="total_sales"
              stroke="var(--color-total_sales)"
              strokeWidth={2}
              dot={{ fill: '#FF4500', r: 3 }}
              activeDot={{ r: 5 }}
            />
          </LineChart>
        </ChartContainer>
      </CardContent>
    </Card>
  );
}
