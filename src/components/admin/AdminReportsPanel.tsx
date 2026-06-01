import { useMemo } from 'react';
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import { AdminStateBlock } from '@/components/admin/AdminStateBlock';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { useAdminReportData } from '@/hooks/useAdminData';
import { useSubscriptionPlans } from '@/hooks/useSubscriptionPlans';
import { FEATURE_LABELS } from '@/lib/featurePlans';

/** Friendly RO name for a module/feature code (e.g. module.invoices → Facturi). */
function featureLabel(code: string): string {
  return (FEATURE_LABELS as Record<string, { title: string }>)[code]?.title ?? code;
}

const currencyFmt = new Intl.NumberFormat('ro-RO', {
  style: 'currency',
  currency: 'EUR',
  minimumFractionDigits: 0,
});

const ronFmt = new Intl.NumberFormat('ro-RO', {
  style: 'currency',
  currency: 'RON',
  minimumFractionDigits: 0,
});

const chartConfig = {
  count: { label: 'Dealeri noi', color: '#3b82f6' },
};

/**
 * Analytics body for the admin Dashboard "Rapoarte" tab. Auth is handled by the
 * parent route (ProtectedRoute → saas_admin); this component only renders content.
 */
export function AdminReportsPanel() {
  const { data, isLoading, error } = useAdminReportData();
  const { data: plans = [] } = useSubscriptionPlans();

  const sortedDealers = useMemo(() => {
    if (!data?.dealerRows) return [];
    return [...data.dealerRows].sort((a, b) => b.revenue - a.revenue);
  }, [data?.dealerRows]);

  // MRR estimat = list price × billable subscriptions per plan (planDistribution
  // already counts only trial/active/suspended/grace). Comped today (no Stripe).
  const mrr = useMemo(() => {
    const priceByCode = new Map(plans.map((p) => [p.code, p]));
    const rows = (data?.planDistribution ?? []).map((pd) => {
      const plan = priceByCode.get(pd.code);
      return {
        code: pd.code,
        name: pd.name,
        count: pd.count,
        unitRon: plan?.priceRon ?? 0,
        ron: (plan?.priceRon ?? 0) * pd.count,
        eur: (plan?.priceEur ?? 0) * pd.count,
      };
    });
    const totalRon = rows.reduce((s, r) => s + r.ron, 0);
    const totalEur = rows.reduce((s, r) => s + r.eur, 0);
    const totalCount = rows.reduce((s, r) => s + r.count, 0);
    const maxRon = Math.max(1, ...rows.map((r) => r.ron));
    return { rows, totalRon, totalEur, totalCount, maxRon };
  }, [data?.planDistribution, plans]);

  if (error) {
    return <AdminStateBlock variant="error" message="Eroare la încărcarea rapoartelor." />;
  }

  if (isLoading) {
    return <AdminStateBlock variant="loading" />;
  }

  const totals = data?.totals ?? {
    dealerships: 0,
    active: 0,
    users: 0,
    cars: 0,
    sold: 0,
    revenue: 0,
    contracts: 0,
  };

  // Dealeri / Activi / Utilizatori live in the always-visible KPI strip above
  // (single source of truth = admin_dashboard_stats). Rapoarte only carries the
  // metrics the strip does NOT show, so the same number never appears twice.
  const kpis = [
    { label: 'Total Mașini', value: totals.cars },
    { label: 'Mașini Vândute', value: totals.sold },
    { label: 'Total Contracte', value: totals.contracts },
    { label: 'Venit Total', value: currencyFmt.format(totals.revenue) },
  ];

  return (
    <div className="space-y-5">
      {/* KPI Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {kpis.map((kpi) => (
          <Card key={kpi.label}>
            <CardContent className="p-4 text-center">
              <p className="text-xs text-muted-foreground leading-tight">{kpi.label}</p>
              <p className="text-base font-bold leading-tight tabular-nums">{kpi.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* MRR estimat */}
      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle className="text-base">Venituri recurente (MRR estimat)</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="mb-4">
            <p className="text-2xl font-bold tabular-nums leading-none">
              {ronFmt.format(mrr.totalRon)}
              <span className="text-sm font-normal text-muted-foreground"> / lună</span>
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              ≈ {currencyFmt.format(mrr.totalEur)} / lună · {mrr.totalCount} abonamente active
            </p>
          </div>
          {mrr.rows.length ? (
            <ul className="space-y-3">
              {mrr.rows.map((r) => {
                const pct = Math.round((r.ron / mrr.maxRon) * 100);
                return (
                  <li key={r.code} className="space-y-1">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium">{r.name}</span>
                      <span className="text-muted-foreground tabular-nums">
                        {r.count} × {ronFmt.format(r.unitRon)} ={' '}
                        <strong className="text-foreground">{ronFmt.format(r.ron)}</strong>
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-muted overflow-hidden">
                      <div className="h-full bg-violet-500" style={{ width: `${pct}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Niciun abonament activ.</p>
          )}
          <p className="text-[11px] text-muted-foreground mt-3">
            Estimare la prețul de listă. Facturarea este comped (fără Stripe încă) — venitul efectiv
            colectat este 0.
          </p>
        </CardContent>
      </Card>

      {/* Growth Chart */}
      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle className="text-base">Creștere Dealership-uri (12 luni)</CardTitle>
        </CardHeader>
        <CardContent>
          <ChartContainer config={chartConfig} className="h-[300px] w-full">
            <BarChart data={data?.monthlyGrowth ?? []}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="month" tickLine={false} axisLine={false} fontSize={12} />
              <YAxis tickLine={false} axisLine={false} fontSize={12} allowDecimals={false} />
              <ChartTooltip content={<ChartTooltipContent />} />
              <Bar dataKey="count" fill="var(--color-count)" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ChartContainer>
        </CardContent>
      </Card>

      {/* Pricing health + module adoption */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="shadow-sm">
          <CardHeader>
            <CardTitle className="text-base">Distribuție plan</CardTitle>
          </CardHeader>
          <CardContent>
            {data?.planDistribution?.length ? (
              <ul className="space-y-3">
                {data.planDistribution.map((p) => {
                  const total = data.planDistribution.reduce((s, q) => s + q.count, 0);
                  const pct = total ? Math.round((p.count / total) * 100) : 0;
                  return (
                    <li key={p.code} className="space-y-1">
                      <div className="flex items-center justify-between text-sm">
                        <span className="font-medium">{p.name}</span>
                        <span className="text-muted-foreground">
                          <strong>{p.count}</strong> dealeri · {pct}%
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-muted overflow-hidden">
                        <div className="h-full bg-blue-500" style={{ width: `${pct}%` }} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">Niciun abonament activ.</p>
            )}
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardHeader>
            <CardTitle className="text-base">Adopție module</CardTitle>
          </CardHeader>
          <CardContent>
            {data?.featureAdoption?.length ? (
              <ul className="space-y-2">
                {data.featureAdoption.slice(0, 12).map((f) => (
                  <li key={f.code} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium truncate max-w-[60%]">
                        {featureLabel(f.code)}
                      </span>
                      <span className="text-muted-foreground">
                        <strong className="text-foreground">{f.count}</strong> · {f.share}%
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                      <div className="h-full bg-emerald-500" style={{ width: `${f.share}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">Niciun modul activat.</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Dealer Performance Table */}
      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle className="text-base">Performanță per Dealer</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="table-fixed w-full">
              <thead className="sticky top-0 z-10 bg-muted/40">
                <tr className="[&>th]:py-1.5 [&>th]:text-[12.5px] [&>th]:font-medium [&>th]:text-muted-foreground">
                  <th scope="col" className="text-left pl-4 w-[25%]">
                    Dealer
                  </th>
                  <th scope="col" className="text-center w-[10%]">
                    Utilizatori
                  </th>
                  <th scope="col" className="text-center w-[10%]">
                    Mașini
                  </th>
                  <th scope="col" className="text-center w-[10%]">
                    Vândute
                  </th>
                  <th scope="col" className="text-center w-[12%]">
                    Contracte
                  </th>
                  <th scope="col" className="text-right w-[18%]">
                    Venit
                  </th>
                  <th scope="col" className="text-center w-[15%] pr-4">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody>
                {sortedDealers.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-4 text-center text-sm text-muted-foreground">
                      Niciun dealer disponibil
                    </td>
                  </tr>
                ) : (
                  sortedDealers.map((dealer) => (
                    <tr key={dealer.id} className="border-t hover:bg-muted/50 transition-colors">
                      <td className="p-4 align-middle text-xs font-medium truncate pl-4">
                        {dealer.company_name}
                      </td>
                      <td className="p-4 align-middle text-xs text-center">{dealer.user_count}</td>
                      <td className="p-4 align-middle text-xs text-center">{dealer.car_count}</td>
                      <td className="p-4 align-middle text-xs text-center">{dealer.sold_count}</td>
                      <td className="p-4 align-middle text-xs text-center">
                        {dealer.contract_count}
                      </td>
                      <td className="p-4 align-middle text-xs text-right">
                        {currencyFmt.format(dealer.revenue)}
                      </td>
                      <td className="p-4 align-middle text-center pr-4">
                        {dealer.has_access ? (
                          <Badge
                            variant="outline"
                            className="rounded-md bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800"
                          >
                            Activ
                          </Badge>
                        ) : (
                          <Badge
                            variant="outline"
                            className="rounded-md bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800"
                          >
                            În așteptare
                          </Badge>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
