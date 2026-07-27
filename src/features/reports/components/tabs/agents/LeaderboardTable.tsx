import { ArrowUpDown } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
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
import { initials } from './helpers';
import type { AgentRow, SortKey } from './types';

interface LeaderboardTableProps {
  rows: AgentRow[];
  sortKey: SortKey;
  sortDir: 'asc' | 'desc';
  onToggleSort: (key: SortKey) => void;
  onSelectAgent: (agentId: string) => void;
}

/** Sortable agent leaderboard. Click a row to drill into the per-agent view. */
export const LeaderboardTable = ({ rows, onToggleSort, onSelectAgent }: LeaderboardTableProps) => {
  const fmt = useCurrencyFormat();

  return (
    <Card className="rounded-md">
      <CardHeader>
        <CardTitle className="text-base">Clasament agenți</CardTitle>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="bg-muted/40 rounded-md text-sm">
                <button
                  type="button"
                  className="flex items-center gap-1"
                  onClick={() => onToggleSort('agentName')}
                >
                  Agent
                  <ArrowUpDown className="h-3.5 w-3.5" />
                </button>
              </TableHead>
              <TableHead className="bg-muted/40 rounded-md text-sm">
                <button
                  type="button"
                  className="flex items-center gap-1"
                  onClick={() => onToggleSort('salesCount')}
                >
                  Vânzări
                  <ArrowUpDown className="h-3.5 w-3.5" />
                </button>
              </TableHead>
              <TableHead className="bg-muted/40 rounded-md text-sm">
                <button
                  type="button"
                  className="flex items-center gap-1"
                  onClick={() => onToggleSort('totalRevenue')}
                >
                  Venituri
                  <ArrowUpDown className="h-3.5 w-3.5" />
                </button>
              </TableHead>
              <TableHead className="bg-muted/40 rounded-md text-sm">
                <button
                  type="button"
                  className="flex items-center gap-1"
                  onClick={() => onToggleSort('totalMargin')}
                >
                  Marjă
                  <ArrowUpDown className="h-3.5 w-3.5" />
                </button>
              </TableHead>
              <TableHead className="bg-muted/40 rounded-md text-sm">
                <button
                  type="button"
                  className="flex items-center gap-1"
                  onClick={() => onToggleSort('dealsOpen')}
                >
                  Deals deschise
                  <ArrowUpDown className="h-3.5 w-3.5" />
                </button>
              </TableHead>
              <TableHead className="bg-muted/40 rounded-md text-sm">
                <button
                  type="button"
                  className="flex items-center gap-1"
                  onClick={() => onToggleSort('weightedPipeline')}
                >
                  Pipeline ponderat
                  <ArrowUpDown className="h-3.5 w-3.5" />
                </button>
              </TableHead>
              <TableHead className="bg-muted/40 rounded-md text-sm">
                <button
                  type="button"
                  className="flex items-center gap-1"
                  onClick={() => onToggleSort('conversionRate')}
                >
                  Rată conversie
                  <ArrowUpDown className="h-3.5 w-3.5" />
                </button>
              </TableHead>
              <TableHead className="bg-muted/40 rounded-md text-sm">
                <button
                  type="button"
                  className="flex items-center gap-1"
                  onClick={() => onToggleSort('testDriveCount')}
                >
                  Test drives
                  <ArrowUpDown className="h-3.5 w-3.5" />
                </button>
              </TableHead>
              <TableHead className="bg-muted/40 rounded-md text-sm">
                <button
                  type="button"
                  className="flex items-center gap-1"
                  onClick={() => onToggleSort('tasksCompleted')}
                >
                  Tasks finalizate
                  <ArrowUpDown className="h-3.5 w-3.5" />
                </button>
              </TableHead>
              <TableHead className="bg-muted/40 rounded-md text-sm">
                <button
                  type="button"
                  className="flex items-center gap-1"
                  onClick={() => onToggleSort('customersAdded')}
                >
                  Clienți
                  <ArrowUpDown className="h-3.5 w-3.5" />
                </button>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={10} className="text-center text-sm text-muted-foreground py-8">
                  Niciun agent găsit.
                </TableCell>
              </TableRow>
            ) : (
              rows.map((row) => (
                <TableRow key={row.agentId} className="cursor-pointer hover:bg-muted/30">
                  <TableCell>
                    <button
                      type="button"
                      className="flex items-center gap-2 text-sm font-medium hover:underline"
                      onClick={() => onSelectAgent(row.agentId)}
                    >
                      <Avatar className="h-7 w-7">
                        {row.avatarUrl && <AvatarImage src={row.avatarUrl} alt={row.agentName} />}
                        <AvatarFallback className="text-xs">
                          {initials(row.agentName)}
                        </AvatarFallback>
                      </Avatar>
                      {row.agentName}
                    </button>
                  </TableCell>
                  <TableCell className="text-sm">{row.salesCount}</TableCell>
                  <TableCell className="text-sm">{fmt(row.totalRevenue, 'EUR')}</TableCell>
                  {/* ⚠️ AMESTEC: totalMargin = Σ(contracts.sale_price EUR −
                      contracts.cost_at_signing RON). `'RON'` = termenul dominant. */}
                  <TableCell className="text-sm">{fmt(row.totalMargin, 'RON')}</TableCell>
                  <TableCell className="text-sm">{row.dealsOpen}</TableCell>
                  <TableCell className="text-sm">{fmt(row.weightedPipeline, 'EUR')}</TableCell>
                  <TableCell className="text-sm">{row.conversionRate}%</TableCell>
                  <TableCell className="text-sm">{row.testDriveCount}</TableCell>
                  <TableCell className="text-sm">
                    {row.tasksCompleted}/{row.tasksTotal}
                  </TableCell>
                  <TableCell className="text-sm">{row.customersAdded}</TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
};
