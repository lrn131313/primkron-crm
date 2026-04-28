import { Cell, Pie, PieChart } from 'recharts';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ChartContainer, ChartTooltip } from '@/components/ui/chart';
import { useCurrencyFormat } from '@/contexts/CurrencyContext';
import { COLORS, COST_BREAKDOWN_CHART_CONFIG } from './constants';

interface CostBreakdownItem {
  name: string;
  value: number;
}

interface CostBreakdownSectionProps {
  costBreakdown: CostBreakdownItem[];
  totalStockCost: number;
  availableCount: number;
}

export const CostBreakdownSection = ({
  costBreakdown,
  totalStockCost,
  availableCount,
}: CostBreakdownSectionProps) => {
  const fmt = useCurrencyFormat();
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">
          Breakdown Costuri Stoc Total: {fmt(totalStockCost)}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {costBreakdown.length > 0 ? (
          <div className="flex flex-col md:flex-row md:items-center gap-6">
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
                  label={({ percent }) => (percent >= 0.08 ? `${(percent * 100).toFixed(0)}%` : '')}
                  labelLine={true}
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
  );
};
