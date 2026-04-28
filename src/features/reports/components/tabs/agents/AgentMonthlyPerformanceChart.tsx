import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import type { MonthlyPerformancePoint } from './types';

interface AgentMonthlyPerformanceChartProps {
  data: MonthlyPerformancePoint[];
}

/** 6-month deals-won + test-drives bar chart for the selected agent. */
export const AgentMonthlyPerformanceChart = ({ data }: AgentMonthlyPerformanceChartProps) => {
  if (data.length === 0) return null;

  return (
    <Card className="rounded-md">
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Performanță — Ultimele 6 luni</CardTitle>
      </CardHeader>
      <CardContent>
        <ChartContainer
          config={{
            deals: { label: 'Deals câștigate', color: '#22c55e' },
            testDrives: { label: 'Test drives', color: '#3b82f6' },
          }}
          className="h-[250px] w-full"
        >
          <BarChart data={data}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="month" tick={{ fontSize: 12 }} />
            <YAxis allowDecimals={false} />
            <ChartTooltip content={<ChartTooltipContent />} />
            <Bar dataKey="deals" fill="#22c55e" radius={[4, 4, 0, 0]} />
            <Bar dataKey="testDrives" fill="#3b82f6" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ChartContainer>
      </CardContent>
    </Card>
  );
};
