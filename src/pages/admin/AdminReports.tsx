import { useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { useAdminReportData } from '@/hooks/useAdminData';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid } from 'recharts';

const currencyFmt = new Intl.NumberFormat('ro-RO', {
  style: 'currency',
  currency: 'EUR',
  minimumFractionDigits: 0,
});

const chartConfig = {
  count: { label: 'Dealeri noi', color: '#3b82f6' },
};

export default function AdminReports() {
  const { role, isLoading: authLoading } = useAuth();
  const navigate = useNavigate();
  const { data, isLoading, error } = useAdminReportData();

  useEffect(() => {
    if (!authLoading && role !== 'saas_admin') {
      navigate('/login', { replace: true });
    }
  }, [role, authLoading, navigate]);

  const sortedDealers = useMemo(() => {
    if (!data?.dealerRows) return [];
    return [...data.dealerRows].sort((a, b) => b.revenue - a.revenue);
  }, [data?.dealerRows]);

  if (authLoading) return null;
  if (role !== 'saas_admin') return null;

  if (error) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-sm text-destructive">Eroare la încărcarea rapoartelor.</p>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-48" />
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3">
          {Array.from({ length: 7 }).map((_, i) => (
            <Skeleton key={i} className="h-20 w-full rounded-md" />
          ))}
        </div>
        <Skeleton className="h-[360px] w-full rounded-md" />
        <Skeleton className="h-64 w-full rounded-md" />
      </div>
    );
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

  const kpis = [
    { label: 'Total Dealership-uri', value: totals.dealerships },
    { label: 'Dealeri Activi', value: totals.active },
    { label: 'Total Utilizatori', value: totals.users },
    { label: 'Total Mașini', value: totals.cars },
    { label: 'Mașini Vândute', value: totals.sold },
    { label: 'Total Contracte', value: totals.contracts },
    { label: 'Venit Total', value: currencyFmt.format(totals.revenue) },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-xl sm:text-2xl font-bold">Rapoarte Admin</h1>
        <p className="text-sm text-muted-foreground">
          Statistici cross-dealership
        </p>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3">
        {kpis.map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-md border bg-muted/30 px-3 py-2 text-center"
          >
            <p className="text-xs text-muted-foreground">{kpi.label}</p>
            <p className="text-lg font-bold">{kpi.value}</p>
          </div>
        ))}
      </div>

      {/* Growth Chart */}
      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle className="text-base">
            Creștere Dealership-uri (12 luni)
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ChartContainer config={chartConfig} className="h-[300px] w-full">
            <BarChart data={data?.monthlyGrowth ?? []}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="month"
                tickLine={false}
                axisLine={false}
                fontSize={12}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                fontSize={12}
                allowDecimals={false}
              />
              <ChartTooltip content={<ChartTooltipContent />} />
              <Bar
                dataKey="count"
                fill="var(--color-count)"
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ChartContainer>
        </CardContent>
      </Card>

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
                  <th scope="col" className="text-left pl-4 w-[25%]">Dealer</th>
                  <th scope="col" className="text-center w-[10%]">Utilizatori</th>
                  <th scope="col" className="text-center w-[10%]">Mașini</th>
                  <th scope="col" className="text-center w-[10%]">Vândute</th>
                  <th scope="col" className="text-center w-[12%]">Contracte</th>
                  <th scope="col" className="text-right w-[18%]">Venit</th>
                  <th scope="col" className="text-center w-[15%] pr-4">Status</th>
                </tr>
              </thead>
              <tbody>
                {sortedDealers.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="p-4 text-center text-sm text-muted-foreground"
                    >
                      Niciun dealer disponibil
                    </td>
                  </tr>
                ) : (
                  sortedDealers.map((dealer) => (
                    <tr
                      key={dealer.id}
                      className="border-t hover:bg-muted/50 transition-colors"
                    >
                      <td className="p-4 align-middle text-sm font-medium truncate pl-4">
                        {dealer.company_name}
                      </td>
                      <td className="p-4 align-middle text-sm text-center">
                        {dealer.user_count}
                      </td>
                      <td className="p-4 align-middle text-sm text-center">
                        {dealer.car_count}
                      </td>
                      <td className="p-4 align-middle text-sm text-center">
                        {dealer.sold_count}
                      </td>
                      <td className="p-4 align-middle text-sm text-center">
                        {dealer.contract_count}
                      </td>
                      <td className="p-4 align-middle text-sm text-right">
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
