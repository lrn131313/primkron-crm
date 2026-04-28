import { AlertTriangle } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { StaleDealItem } from './types';

interface AgentStaleDealsCardProps {
  staleDeals: StaleDealItem[];
}

/** Amber-tinted warning card listing deals with no activity in 14+ days. */
export const AgentStaleDealsCard = ({ staleDeals }: AgentStaleDealsCardProps) => {
  if (staleDeals.length === 0) return null;

  return (
    <Card className="rounded-md border-amber-300 bg-amber-50 dark:bg-amber-950/20 dark:border-amber-700">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
          <AlertTriangle className="h-4 w-4" />
          Deals stagnante ({staleDeals.length})
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="space-y-1">
          {staleDeals.map((d) => (
            <li key={d.id} className="text-sm flex items-center justify-between">
              <span className="font-medium">{d.name}</span>
              <span className="text-muted-foreground">{d.daysSince} zile fără activitate</span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
};
