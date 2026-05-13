import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { pickColor, REPORT_SEMANTIC } from '@/features/reports/chartPalette';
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
            deals: { label: 'Deals câștigate', color: REPORT_SEMANTIC.won },
            testDrives: { label: 'Test drives', color: pickColor(0) },
          }}
          className="h-[250px] w-full"
        >
          <BarChart data={data}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="month" tick={{ fontSize: 12 }} />
            <YAxis allowDecimals={false} />
            <ChartTooltip content={<ChartTooltipContent />} />
            <Bar dataKey="deals" fill={REPORT_SEMANTIC.won} radius={[4, 4, 0, 0]} />
            <Bar dataKey="testDrives" fill={pickColor(0)} radius={[4, 4, 0, 0]} />
          </BarChart>
        </ChartContainer>
      </CardContent>
    </Card>
  );
};
