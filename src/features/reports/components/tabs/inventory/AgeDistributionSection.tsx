import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useCurrencyFormat } from '@/contexts/CurrencyContext';
import { AGE_CHART_CONFIG } from './constants';

interface AgeDistributionRow {
  range: string;
  count: number;
  value: number;
}

interface AgeDistributionSectionProps {
  ageDistribution: AgeDistributionRow[];
}

export const AgeDistributionSection = ({ ageDistribution }: AgeDistributionSectionProps) => {
  const fmt = useCurrencyFormat();
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Distribuție Vechime Stoc</CardTitle>
      </CardHeader>
      <CardContent>
        <ChartContainer config={AGE_CHART_CONFIG} className="h-[300px] w-full">
          <BarChart data={ageDistribution}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="range" />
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
  );
};
