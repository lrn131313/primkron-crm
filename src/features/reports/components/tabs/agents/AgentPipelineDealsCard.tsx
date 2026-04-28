import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useCurrencyFormat } from '@/contexts/CurrencyContext';
import { safeFormatDate } from '@/lib/utils';
import type { PipelineDeal } from './types';

interface AgentPipelineDealsCardProps {
  deals: PipelineDeal[];
}

/** Active (non-castigat/non-pierdut) pipeline deals for the selected agent. */
export const AgentPipelineDealsCard = ({ deals }: AgentPipelineDealsCardProps) => {
  const fmt = useCurrencyFormat();

  return (
    <Card className="rounded-md">
      <CardHeader>
        <CardTitle className="text-base">Pipeline activ</CardTitle>
      </CardHeader>
      <CardContent>
        {deals.length === 0 ? (
          <p className="text-sm text-muted-foreground py-4 text-center">
            Niciun deal activ în pipeline.
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="bg-muted/40 rounded-md text-sm">Deal</TableHead>
                <TableHead className="bg-muted/40 rounded-md text-sm">Etapă</TableHead>
                <TableHead className="bg-muted/40 rounded-md text-sm text-right">
                  Preț estimat
                </TableHead>
                <TableHead className="bg-muted/40 rounded-md text-sm text-right">
                  Probabilitate
                </TableHead>
                <TableHead className="bg-muted/40 rounded-md text-sm">Follow-up</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {deals.map((d) => (
                <TableRow key={d.id}>
                  <TableCell className="text-sm font-medium">
                    {d.deal_name || 'Deal fără nume'}
                  </TableCell>
                  <TableCell className="text-sm">{d.stage}</TableCell>
                  <TableCell className="text-sm text-right">
                    {d.expected_price ? fmt(d.expected_price) : '—'}
                  </TableCell>
                  <TableCell className="text-sm text-right">
                    {d.probability_percentage != null ? `${d.probability_percentage}%` : '—'}
                  </TableCell>
                  <TableCell className="text-sm">
                    {safeFormatDate(d.follow_up_date, 'd MMM yyyy') || '—'}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
};
