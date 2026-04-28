import { Users } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

interface AgentKPISummaryProps {
  activeAgents: number;
  totalSales: number;
  avgConversion: number;
  tdCompleted: number;
}

/** Team-level KPI row shown above the leaderboard. */
export const AgentKPISummary = ({
  activeAgents,
  totalSales,
  avgConversion,
  tdCompleted,
}: AgentKPISummaryProps) => {
  return (
    <div className="grid gap-3 grid-cols-2 md:grid-cols-4">
      <Card className="rounded-md">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium text-muted-foreground">Agenți activi</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-2xl font-bold flex items-center gap-2">
            <Users className="h-5 w-5 text-muted-foreground" />
            {activeAgents}
          </p>
        </CardContent>
      </Card>
      <Card className="rounded-md">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium text-muted-foreground">Total vânzări</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-2xl font-bold">{totalSales}</p>
        </CardContent>
      </Card>
      <Card className="rounded-md">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium text-muted-foreground">
            Rată conversie medie
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-2xl font-bold">{avgConversion}%</p>
        </CardContent>
      </Card>
      <Card className="rounded-md">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium text-muted-foreground">
            Test drives finalizate
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-2xl font-bold">{tdCompleted}</p>
        </CardContent>
      </Card>
    </div>
  );
};
