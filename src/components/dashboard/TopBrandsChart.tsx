import { useQuery } from '@tanstack/react-query';
import { Car, Trophy } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';

interface BrandData {
  brand: string;
  sold_count: number;
}

const chartConfig = {
  sold_count: {
    label: 'Vândute',
    color: '#FF4500',
  },
};

export function TopBrandsChart() {
  const { dealershipId } = useAuth();

  const { data: brandsData, isLoading } = useQuery({
    queryKey: ['top-brands', dealershipId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_top_brands_sold', {
        p_dealership_id: dealershipId!,
      });
      if (error) throw error;
      return (data as BrandData[]) || [];
    },
    enabled: !!dealershipId,
    retry: 2,
  });

  if (isLoading) {
    return (
      <Card className="h-full flex flex-col">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Trophy className="h-5 w-5 text-[#FF4500]" />
            Top Mărci Vândute
          </CardTitle>
        </CardHeader>
        <CardContent className="flex-1 overflow-hidden">
          <Skeleton className="h-full w-full" />
        </CardContent>
      </Card>
    );
  }

  if (!brandsData?.length) {
    return (
      <Card className="h-full flex flex-col">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Trophy className="h-5 w-5 text-[#FF4500]" />
            Top Mărci Vândute
          </CardTitle>
        </CardHeader>
        <CardContent className="flex-1 flex flex-col items-center justify-center text-muted-foreground">
          <Car className="h-10 w-10 mb-2" />
          <p className="text-sm">Nicio vânzare înregistrată</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="h-full flex flex-col">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Trophy className="h-5 w-5 text-[#FF4500]" />
          Top Mărci Vândute
        </CardTitle>
      </CardHeader>
      <CardContent className="flex-1 overflow-hidden">
        <ChartContainer config={chartConfig} className="h-full w-full">
          <BarChart
            data={brandsData}
            layout="vertical"
            margin={{ top: 5, right: 10, left: 0, bottom: 0 }}
          >
            <CartesianGrid strokeDasharray="3 3" className="stroke-muted" horizontal={false} />
            <XAxis
              type="number"
              tickLine={false}
              axisLine={false}
              allowDecimals={false}
              className="text-xs"
            />
            <YAxis
              type="category"
              dataKey="brand"
              tickLine={false}
              axisLine={false}
              width={70}
              className="text-xs"
            />
            <ChartTooltip content={<ChartTooltipContent />} />
            <Bar dataKey="sold_count" fill="var(--color-sold_count)" radius={[0, 4, 4, 0]} />
          </BarChart>
        </ChartContainer>
      </CardContent>
    </Card>
  );
}
