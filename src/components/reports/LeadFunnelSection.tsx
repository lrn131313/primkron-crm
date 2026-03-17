import { Clock, Users } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { type ReportFilters, useLeadFunnel } from '@/hooks/useReportData';

interface LeadFunnelSectionProps {
  filters: ReportFilters;
}

const getRateBadgeClass = (rate: number) =>
  rate >= 20
    ? 'bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800'
    : rate >= 10
      ? 'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800'
      : 'bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800';

const cohortConfig = {
  total: { label: 'Total', color: '#3b82f6' },
  contacted: { label: 'Contactați', color: '#8b5cf6' },
  testDrive: { label: 'Test Drive', color: '#f59e0b' },
  converted: { label: 'Convertiți', color: '#22c55e' },
};

export const LeadFunnelSection = ({ filters }: LeadFunnelSectionProps) => {
  const {
    totalLeads,
    contactedCount,
    contactedRate,
    testDriveCount,
    testDriveRate,
    convertedCount,
    convertedRate,
    avgCycleTimeDays,
    avgFirstContactDays,
    cohorts,
    funnelSteps,
    sourceConversion,
    isLoading,
  } = useLeadFunnel(filters);

  if (isLoading) {
    return (
      <div className="space-y-4">
        {Array.from({ length: 2 }).map((_, i) => (
          <Skeleton key={i} className="h-48 w-full" />
        ))}
      </div>
    );
  }

  if (totalLeads === 0) return null;

  return (
    <div className="space-y-6">
      {/* Funnel KPIs */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Users className="h-4 w-4 text-muted-foreground" />
            Funnel Lead-uri
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
            <div className="rounded-md border bg-muted/30 px-3 py-2">
              <p className="text-xs text-muted-foreground">Lead-uri Noi</p>
              <p className="text-lg font-bold">{totalLeads}</p>
            </div>
            <div className="rounded-md border bg-muted/30 px-3 py-2">
              <p className="text-xs text-muted-foreground">Contactați</p>
              <p className="text-lg font-bold text-purple-600 dark:text-purple-400">
                {contactedCount}
              </p>
              <p className="text-xs text-muted-foreground">{contactedRate}% din total</p>
            </div>
            <div className="rounded-md border bg-muted/30 px-3 py-2">
              <p className="text-xs text-muted-foreground">Test Drive</p>
              <p className="text-lg font-bold text-amber-600 dark:text-amber-400">
                {testDriveCount}
              </p>
              <p className="text-xs text-muted-foreground">{testDriveRate}% din total</p>
            </div>
            <div className="rounded-md border bg-muted/30 px-3 py-2">
              <p className="text-xs text-muted-foreground">Convertiți (Client)</p>
              <p className="text-lg font-bold text-green-600 dark:text-green-400">
                {convertedCount}
              </p>
              <p className="text-xs text-muted-foreground">{convertedRate}% din total</p>
            </div>
          </div>

          {/* Visual Funnel */}
          <div className="space-y-1">
            {funnelSteps.map((step, i) => {
              const rawPct = totalLeads > 0 ? (step.value / totalLeads) * 100 : 0;
              const widthPct = step.value > 0 ? Math.min(Math.max(rawPct, 4), 100) : 0;
              const dropoff = i > 0 ? funnelSteps[i - 1].value - step.value : 0;
              return (
                <div key={step.name}>
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-medium w-28 shrink-0 text-right">
                      {step.name}
                    </span>
                    <div className="flex-1 relative">
                      <div
                        className="h-8 rounded-md flex items-center px-3 transition-all"
                        style={{
                          width: `${widthPct}%`,
                          backgroundColor: step.fill,
                          minWidth: step.value > 0 ? '40px' : undefined,
                        }}
                        aria-label={`${step.name}: ${step.value}`}
                      >
                        <span className="text-white text-sm font-semibold drop-shadow-[0_1px_2px_rgba(0,0,0,0.5)]">
                          {step.value}
                        </span>
                      </div>
                    </div>
                    {i > 0 && dropoff > 0 && (
                      <span
                        className="text-xs text-muted-foreground w-16 shrink-0"
                        aria-hidden="true"
                      >
                        -{dropoff} (
                        {funnelSteps[i - 1].value > 0
                          ? Math.round((dropoff / funnelSteps[i - 1].value) * 100)
                          : 0}
                        %)
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Timing KPIs */}
      <div className="grid md:grid-cols-2 gap-3">
        <div className="rounded-md border bg-muted/30 px-4 py-3 flex items-center gap-3">
          <Clock className="h-5 w-5 text-muted-foreground" />
          <div>
            <p className="text-xs text-muted-foreground">Timp Mediu Prim Contact</p>
            <p className="text-lg font-bold">{avgFirstContactDays} zile</p>
            <p className="text-xs text-muted-foreground">
              De la crearea lead-ului la prima activitate
            </p>
          </div>
        </div>
        <div className="rounded-md border bg-muted/30 px-4 py-3 flex items-center gap-3">
          <Clock className="h-5 w-5 text-muted-foreground" />
          <div>
            <p className="text-xs text-muted-foreground">Ciclu Lead → Vânzare</p>
            <p className="text-lg font-bold">{avgCycleTimeDays} zile</p>
            <p className="text-xs text-muted-foreground">De la lead nou la contract semnat</p>
          </div>
        </div>
      </div>

      {/* Cohort Analysis */}
      {cohorts.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Conversie per Cohortă (luna intrării)</CardTitle>
          </CardHeader>
          <CardContent>
            <ChartContainer config={cohortConfig} className="h-[300px] w-full">
              <BarChart data={cohorts}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis
                  dataKey="cohort"
                  angle={-45}
                  textAnchor="end"
                  height={80}
                  interval={0}
                  tick={{ fontSize: 11 }}
                />
                <YAxis />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Bar dataKey="total" fill="var(--color-total)" radius={[4, 4, 0, 0]} />
                <Bar dataKey="contacted" fill="var(--color-contacted)" radius={[4, 4, 0, 0]} />
                <Bar dataKey="testDrive" fill="var(--color-testDrive)" radius={[4, 4, 0, 0]} />
                <Bar dataKey="converted" fill="var(--color-converted)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ChartContainer>

            <div className="overflow-x-auto mt-4">
              <Table className="w-full min-w-[600px]">
                <TableHeader className="sticky top-0 z-10 bg-muted/40">
                  <TableRow className="[&>th]:py-1.5 [&>th]:text-[12.5px]">
                    <TableHead>Cohortă</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                    <TableHead className="text-right">Contactați</TableHead>
                    <TableHead className="text-right">Test Drive</TableHead>
                    <TableHead className="text-right">Convertiți</TableHead>
                    <TableHead className="text-right">Rată</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {cohorts.map((c) => (
                    <TableRow key={c.cohort} className="hover:bg-muted/50">
                      <TableCell className="font-medium">{c.cohort}</TableCell>
                      <TableCell className="text-right">{c.total}</TableCell>
                      <TableCell className="text-right">{c.contacted}</TableCell>
                      <TableCell className="text-right">{c.testDrive}</TableCell>
                      <TableCell className="text-right">{c.converted}</TableCell>
                      <TableCell className="text-right">
                        <Badge
                          variant="outline"
                          className={`rounded-md ${getRateBadgeClass(c.conversionRate)}`}
                        >
                          {c.conversionRate}%
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Source Funnel */}
      {sourceConversion.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Funnel per Sursă Lead</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <Table className="w-full">
              <TableHeader className="sticky top-0 z-10 bg-muted/40">
                <TableRow className="[&>th]:py-1.5 [&>th]:text-[12.5px]">
                  <TableHead>Sursă</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead className="text-right">Contactați</TableHead>
                  <TableHead className="text-right">Test Drive</TableHead>
                  <TableHead className="text-right">Convertiți</TableHead>
                  <TableHead className="text-right">Rată Conversie</TableHead>
                  <TableHead className="text-right">Revenue</TableHead>
                  <TableHead className="text-right">Marja</TableHead>
                  <TableHead className="text-right">Revenue / Lead</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sourceConversion.map((s) => (
                  <TableRow key={s.source} className="hover:bg-muted/50">
                    <TableCell className="font-medium">{s.source}</TableCell>
                    <TableCell className="text-right">{s.total}</TableCell>
                    <TableCell className="text-right">{s.contacted}</TableCell>
                    <TableCell className="text-right">{s.testDrive}</TableCell>
                    <TableCell className="text-right">{s.converted}</TableCell>
                    <TableCell className="text-right">
                      <Badge
                        variant="outline"
                        className={`rounded-md ${getRateBadgeClass(s.rate)}`}
                      >
                        {s.rate}%
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right font-medium">
                      {s.totalRevenue.toLocaleString('ro-RO')} €
                    </TableCell>
                    <TableCell className="text-right font-medium">
                      {s.totalMargin.toLocaleString('ro-RO')} €
                    </TableCell>
                    <TableCell className="text-right">
                      {s.avgRevenuePerLead.toLocaleString('ro-RO')} €
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
};
