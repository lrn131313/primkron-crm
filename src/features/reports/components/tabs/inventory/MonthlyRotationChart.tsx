import { Bar, CartesianGrid, ComposedChart, Line, XAxis, YAxis } from 'recharts';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { ROTATION_CHART_CONFIG } from './constants';

interface MonthlyRotationRow {
  month: string;
  sold: number;
  avgDays: number;
}

interface MonthlyRotationChartProps {
  monthlyRotation: MonthlyRotationRow[];
}

export const MonthlyRotationChart = ({ monthlyRotation }: MonthlyRotationChartProps) => (
  <Card>
    <CardHeader className="pb-3">
      <CardTitle className="text-base">Rotație Stoc (ultimele 6 luni)</CardTitle>
    </CardHeader>
    <CardContent>
      <ChartContainer config={ROTATION_CHART_CONFIG} className="h-[300px] w-full">
        <ComposedChart data={monthlyRotation}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="month" />
          <YAxis yAxisId="left" />
          <YAxis yAxisId="right" orientation="right" />
          <ChartTooltip content={<ChartTooltipContent />} />
          <Bar yAxisId="left" dataKey="sold" fill="#22c55e" radius={[4, 4, 0, 0]} />
          <Line yAxisId="right" dataKey="avgDays" stroke="#f59e0b" strokeWidth={2} dot />
        </ComposedChart>
      </ChartContainer>
    </CardContent>
  </Card>
);
