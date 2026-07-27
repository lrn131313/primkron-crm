import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useCurrencyFormat } from '@/contexts/CurrencyContext';
import { CompareIndicator } from './CompareIndicator';
import type { AgentRow, TeamAvg } from './types';

interface AgentKPIGridProps {
  agent: AgentRow;
  teamAvg: TeamAvg;
}

/** 11-card per-agent KPI grid with team-average comparison indicators. */
export const AgentKPIGrid = ({ agent, teamAvg }: AgentKPIGridProps) => {
  const fmt = useCurrencyFormat();

  return (
    <div className="grid gap-3 grid-cols-2 md:grid-cols-5">
      <Card className="rounded-md">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium text-muted-foreground">Vânzări</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-2xl font-bold">
            {agent.salesCount}
            <CompareIndicator value={agent.salesCount} avg={teamAvg.salesCount} />
          </p>
        </CardContent>
      </Card>
      <Card className="rounded-md">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium text-muted-foreground">Venituri</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-2xl font-bold">
            {fmt(agent.totalRevenue, 'EUR')}
            <CompareIndicator value={agent.totalRevenue} avg={teamAvg.totalRevenue} />
          </p>
        </CardContent>
      </Card>
      <Card className="rounded-md">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium text-muted-foreground">Marjă medie</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-2xl font-bold">
            {/* ⚠️ AMESTEC: avgMargin = Σ(contracts.sale_price EUR −
                contracts.cost_at_signing RON) / nr. vânzări. `'RON'` = termenul dominant. */}
            {fmt(agent.avgMargin, 'RON')}
            <CompareIndicator value={agent.avgMargin} avg={teamAvg.avgMargin} />
          </p>
        </CardContent>
      </Card>
      <Card className="rounded-md">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium text-muted-foreground">
            Rată conversie
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-2xl font-bold">
            {agent.conversionRate}%
            <CompareIndicator value={agent.conversionRate} avg={teamAvg.conversionRate} />
          </p>
        </CardContent>
      </Card>
      <Card className="rounded-md">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium text-muted-foreground">
            Viteză închidere
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-2xl font-bold">
            {agent.avgCloseDays}{' '}
            <span className="text-sm font-normal text-muted-foreground">zile</span>
            <CompareIndicator value={agent.avgCloseDays} avg={teamAvg.avgCloseDays} inverse />
          </p>
        </CardContent>
      </Card>
      <Card className="rounded-md">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium text-muted-foreground">
            Pipeline ponderat
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-2xl font-bold">{fmt(agent.weightedPipeline, 'EUR')}</p>
        </CardContent>
      </Card>
      <Card className="rounded-md">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium text-muted-foreground">Test drives</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-2xl font-bold">
            {agent.testDriveCount}
            <CompareIndicator value={agent.testDriveCount} avg={teamAvg.testDriveCount} />
          </p>
        </CardContent>
      </Card>
      <Card className="rounded-md">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium text-muted-foreground">
            Tasks la termen
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-2xl font-bold">
            {agent.tasksOnTimeRate}%{' '}
            <span className="text-sm font-normal text-muted-foreground">
              ({agent.tasksOnTime}/{agent.tasksCompleted})
            </span>
          </p>
        </CardContent>
      </Card>
      <Card className="rounded-md">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium text-muted-foreground">
            Clienți adăugați
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-2xl font-bold">
            {agent.customersAdded}
            <CompareIndicator value={agent.customersAdded} avg={teamAvg.customersAdded} />
          </p>
        </CardContent>
      </Card>
      <Card className="rounded-md">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium text-muted-foreground">
            Deals stagnante
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p
            className={`text-2xl font-bold ${
              agent.staleDeals > 3 ? 'text-red-500' : agent.staleDeals > 0 ? 'text-amber-500' : ''
            }`}
          >
            {agent.staleDeals}
          </p>
        </CardContent>
      </Card>
      <Card className="rounded-md">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium text-muted-foreground">
            Conversie TD→Vânzare
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-2xl font-bold">
            {agent.tdToSaleConversion}%
            <CompareIndicator value={agent.tdToSaleConversion} avg={teamAvg.tdToSaleConversion} />
          </p>
        </CardContent>
      </Card>
    </div>
  );
};
