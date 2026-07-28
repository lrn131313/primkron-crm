import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { endOfMonth, format, startOfDay, startOfMonth } from 'date-fns';
import { ro } from 'date-fns/locale';
import type { LucideIcon } from 'lucide-react';
import { AlertTriangle, Banknote, CheckSquare, Target, Truck } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useCurrencyFormat } from '@/contexts/CurrencyContext';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { SALES_CONTRACT_TYPES } from '@/lib/documentTypeGroups';
import { CLOSED_SALE_STATUSES, SALE_STATUS_LOST } from '@/lib/sales/saleStatus';

const ACTIVE_LEAD_STATUSES = ['nou', 'activ', 'de_recontactat'];
// Statusurile de task chiar se numesc aşa (`tasks.status`) — nu confunda cu
// cele de vânzare, care sunt în română.
const CLOSED_TASK_STATUSES = ['completed', 'cancelled'] as const;
// Era `['delivered', 'cancelled']` — două valori pe care `sales_status_check`
// nu le acceptă, deci filtrul nu excludea nimic şi „Livrări în aşteptare"
// număra şi vânzările deja livrate, şi pe cele pierdute.
const EXCLUDED_DELIVERY_STATUSES = CLOSED_SALE_STATUSES;

// PostgREST `in` operator wants a string like `("a","b")`; build it from a
// typed array so the source of truth stays in TypeScript.
const pgList = (values: readonly string[]): string => `(${values.map((v) => `"${v}"`).join(',')})`;
const CLOSED_TASK_STATUSES_FILTER = pgList(CLOSED_TASK_STATUSES);
const EXCLUDED_DELIVERY_STATUSES_FILTER = pgList(EXCLUDED_DELIVERY_STATUSES);

interface StatsData {
  activeLeads: number;
  openTasks: number;
  overdueTasks: number;
  soldThisMonth: number;
  revenueThisMonth: number;
  pendingDeliveries: number;
  nearestDeliveryDate: string | null;
  uncollectedAmount: number;
}

interface StatCard {
  value: string | number;
  label: string;
  description: string;
  icon: LucideIcon;
  color: string;
  bgColor: string;
}

export const StatsCards = () => {
  const { dealershipId, profile, role } = useAuth();
  const fmt = useCurrencyFormat();

  const {
    data: stats,
    isLoading,
    isError,
  } = useQuery({
    queryKey: ['dashboard-kpis', dealershipId, profile?.id, role],
    queryFn: async (): Promise<StatsData | null> => {
      if (!dealershipId) return null;

      // signed_date is a DATE column — pass calendar-day strings to avoid
      // browser-TZ → UTC drift that would shift "this month" by hours.
      const monthStartDate = format(startOfMonth(new Date()), 'yyyy-MM-dd');
      const monthEndDate = format(endOfMonth(new Date()), 'yyyy-MM-dd');
      // due_date is TIMESTAMPTZ — full ISO timestamp anchored to local midnight
      // is the right shape; "overdue" = strictly before today's local start.
      const todayStart = startOfDay(new Date()).toISOString();

      let openTasksQuery = supabase
        .from('tasks')
        .select('id', { count: 'exact', head: true })
        .eq('dealership_id', dealershipId)
        .not('status', 'in', CLOSED_TASK_STATUSES_FILTER);

      let overdueTasksQuery = supabase
        .from('tasks')
        .select('id', { count: 'exact', head: true })
        .eq('dealership_id', dealershipId)
        .not('status', 'in', CLOSED_TASK_STATUSES_FILTER)
        .lt('due_date', todayStart);

      if (role === 'agent' && profile?.id) {
        openTasksQuery = supabase
          .from('tasks')
          .select('id, task_assignees!inner(user_id)', { count: 'exact', head: true })
          .eq('dealership_id', dealershipId)
          .eq('task_assignees.user_id', profile.id)
          .not('status', 'in', CLOSED_TASK_STATUSES_FILTER);
        overdueTasksQuery = supabase
          .from('tasks')
          .select('id, task_assignees!inner(user_id)', { count: 'exact', head: true })
          .eq('dealership_id', dealershipId)
          .eq('task_assignees.user_id', profile.id)
          .not('status', 'in', CLOSED_TASK_STATUSES_FILTER)
          .lt('due_date', todayStart);
      }

      const [
        activeLeadsResult,
        openTasksResult,
        overdueTasksResult,
        monthlySalesResult,
        pendingDeliveriesResult,
        uncollectedResult,
      ] = await Promise.all([
        supabase
          .from('customers')
          .select('id', { count: 'exact', head: true })
          .eq('dealership_id', dealershipId)
          .is('deleted_at', null)
          .in('lead_status', ACTIVE_LEAD_STATUSES),
        openTasksQuery,
        overdueTasksQuery,
        supabase
          .from('contracts')
          .select('sale_price')
          .eq('dealership_id', dealershipId)
          .eq('status', 'signed')
          .in('document_type', SALES_CONTRACT_TYPES)
          .gte('signed_date', monthStartDate)
          .lte('signed_date', monthEndDate),
        supabase
          .from('sales')
          .select('estimated_delivery_date')
          .eq('dealership_id', dealershipId)
          .is('deleted_at', null)
          .not('status', 'in', EXCLUDED_DELIVERY_STATUSES_FILTER)
          .not('estimated_delivery_date', 'is', null)
          .order('estimated_delivery_date', { ascending: true }),
        supabase
          .from('sales')
          .select('remaining_amount')
          .eq('dealership_id', dealershipId)
          .is('deleted_at', null)
          // `pierdut`, nu `cancelled`. Cu şirul englezesc filtrul nu excludea
          // nimic, deci soldul „neîncasat" includea şi restul de plată al
          // vânzărilor pierdute — bani pe care nu-i mai aşteaptă nimeni.
          .neq('status', SALE_STATUS_LOST)
          .gt('remaining_amount', 0),
      ]);

      const errorEntries: { name: string; error: Error }[] = [
        { name: 'activeLeads', error: activeLeadsResult.error as Error | null },
        { name: 'openTasks', error: openTasksResult.error as Error | null },
        { name: 'overdueTasks', error: overdueTasksResult.error as Error | null },
        { name: 'monthlySales', error: monthlySalesResult.error as Error | null },
        { name: 'pendingDeliveries', error: pendingDeliveriesResult.error as Error | null },
        { name: 'uncollected', error: uncollectedResult.error as Error | null },
      ].filter((e): e is { name: string; error: Error } => Boolean(e.error));

      if (errorEntries.length > 0) {
        const first = errorEntries[0];
        const err = new Error(
          `Dashboard KPI fetch failed at ${first.name}: ${first.error.message}`
        );
        (err as Error & { cause?: unknown }).cause = first.error;
        throw err;
      }

      const monthlySales = monthlySalesResult.data ?? [];
      const pendingDeliveries = pendingDeliveriesResult.data ?? [];
      const uncollectedSales = uncollectedResult.data ?? [];

      return {
        activeLeads: activeLeadsResult.count ?? 0,
        openTasks: openTasksResult.count ?? 0,
        overdueTasks: overdueTasksResult.count ?? 0,
        soldThisMonth: monthlySales.length,
        revenueThisMonth: monthlySales.reduce(
          (sum, contract) => sum + (contract.sale_price || 0),
          0
        ),
        pendingDeliveries: pendingDeliveries.length,
        nearestDeliveryDate: pendingDeliveries[0]?.estimated_delivery_date ?? null,
        uncollectedAmount: uncollectedSales.reduce((sum, s) => sum + (s.remaining_amount || 0), 0),
      };
    },
    enabled: !!dealershipId,
    retry: 2,
    refetchInterval: 5 * 60 * 1000,
    refetchIntervalInBackground: false,
    placeholderData: keepPreviousData,
  });

  // 5 operational KPIs — display-only, not clickable
  const cards: StatCard[] = [
    {
      value: stats?.activeLeads ?? 0,
      label: 'Lead-uri Active',
      description: 'de urmărit acum',
      icon: Target,
      color: 'text-orange-600',
      bgColor: 'bg-orange-100 dark:bg-orange-950',
    },
    {
      value: stats?.overdueTasks ?? 0,
      label: 'Task-uri Restante',
      description: `${stats?.openTasks ?? 0} task-uri active`,
      icon: CheckSquare,
      color: 'text-rose-600',
      bgColor: 'bg-rose-100 dark:bg-rose-950',
    },
    {
      // sumă de contracts.sale_price — contractele de vânzare sunt în euro
      value: fmt(stats?.revenueThisMonth ?? 0, 'EUR'),
      label: 'Vânzări Luna',
      description: `${stats?.soldThisMonth ?? 0} contracte semnate`,
      icon: Banknote,
      color: 'text-emerald-600',
      bgColor: 'bg-emerald-100 dark:bg-emerald-950',
    },
    {
      value: stats?.pendingDeliveries ?? 0,
      label: 'Livrări în așteptare',
      description: stats?.nearestDeliveryDate
        ? `Următoarea: ${format(new Date(stats.nearestDeliveryDate), 'd MMM', { locale: ro })}`
        : 'Nicio livrare planificată',
      icon: Truck,
      color: 'text-blue-600',
      bgColor: 'bg-blue-100 dark:bg-blue-950',
    },
    {
      // sumă de sales.remaining_amount — euro
      value: fmt(stats?.uncollectedAmount ?? 0, 'EUR'),
      label: 'Sold neîncasat',
      description: 'resturi de plată active',
      icon: Banknote,
      color: 'text-amber-600',
      bgColor: 'bg-amber-100 dark:bg-amber-950',
    },
  ];

  if (isError) {
    return (
      <Card>
        <CardContent className="pt-6">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <AlertTriangle className="h-4 w-4 text-red-500" />
            <span>Nu s-au putut încărca statisticile. Încearcă din nou mai târziu.</span>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (isLoading && !stats) {
    return (
      <div className="grid gap-3 grid-cols-2 md:grid-cols-4 lg:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <Card key={i}>
            <CardContent className="pt-4 pb-4 px-4">
              <div className="flex items-center gap-3">
                <Skeleton className="h-9 w-9 rounded-md" />
                <div className="flex-1 space-y-1.5">
                  <Skeleton className="h-4 w-16" />
                  <Skeleton className="h-3 w-20" />
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  return (
    <div className="grid gap-3 grid-cols-2 md:grid-cols-4 lg:grid-cols-5">
      {cards.map((card) => (
        <Card key={card.label}>
          <CardContent className="pt-4 pb-4 px-4">
            <div className="flex items-center gap-3">
              <div className={`rounded-md p-2 ${card.bgColor}`}>
                <card.icon className={`h-5 w-5 ${card.color}`} />
              </div>
              <div>
                <p className="text-base font-bold leading-tight tabular-nums">
                  {typeof card.value === 'number' ? card.value.toLocaleString('ro-RO') : card.value}
                </p>
                <p className="text-xs text-muted-foreground leading-tight">{card.label}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
};
