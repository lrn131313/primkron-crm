import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { safeFormatDate } from '@/lib/utils';
import type { RecentActivityItem } from './types';

interface AgentRecentActivityCardProps {
  items: RecentActivityItem[];
}

/** Up to 10 most recent deal/test-drive entries for the selected agent. */
export const AgentRecentActivityCard = ({ items }: AgentRecentActivityCardProps) => {
  return (
    <Card className="rounded-md">
      <CardHeader>
        <CardTitle className="text-base">Activitate recentă</CardTitle>
      </CardHeader>
      <CardContent>
        {items.length === 0 ? (
          <p className="text-sm text-muted-foreground py-4 text-center">
            Nicio activitate recentă.
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="bg-muted/40 rounded-md text-sm">Tip</TableHead>
                <TableHead className="bg-muted/40 rounded-md text-sm">Detalii</TableHead>
                <TableHead className="bg-muted/40 rounded-md text-sm">Data</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((item, i) => (
                <TableRow key={i}>
                  <TableCell className="text-sm">{item.type}</TableCell>
                  <TableCell className="text-sm">{item.label}</TableCell>
                  <TableCell className="text-sm">
                    {safeFormatDate(item.date, 'd MMM yyyy') || '—'}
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
