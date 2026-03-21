import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { endOfDay, endOfMonth, format, startOfDay, startOfMonth, subDays } from 'date-fns';
import { ro } from 'date-fns/locale';
import type { LucideIcon } from 'lucide-react';
import {
  AlertTriangle,
  Banknote,
  CalendarCheck,
  Car,
  CheckSquare,
  Clock,
  Receipt,
  Target,
  TrendingUp,
  Truck,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent } from '@/components/ui/card';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';

const ACTIVE_LEAD_STATUSES = ['nou', 'activ', 'de_recontactat'];
const CLOSED_TASK_STATUSES = '("completed","cancelled")';
const CLOSED_DEAL_STAGES = '("castigat","pierdut")';

interface StatsData {
  totalCars: number;
  availableCars: number;
  activeLeads: number;
  openTasks: number;
  overdueTasks: number;
  activeDeals: number;
  pipelineValue: number;
  soldThisMonth: number;
  revenueThisMonth: number;
  testDrivesToday: number;
  testDrivesMonth: number;
  pendingDeliveries: number;
  nearestDeliveryDate: string | null;
  uncollectedAmount: number;
  receivedInvoices: number;
  cronLastRun: string | null;
}

interface StatCard {
  value: string | number;
  label: string;
  description: string;
  icon: LucideIcon;
  color: string;
  bgColor: string;
  href: string;
}

export const StatsCards = () => {
  const { dealershipId, profile, role } = useAuth();
  const navigate = useNavigate();

  const {
    data: stats,
    isLoading,
    isError,
  } = useQuery({
    queryKey: ['dashboard-kpis', dealershipId, profile?.id, role],
    queryFn: async (): Promise<StatsData | null> => {
      if (!dealershipId) return null;

      const monthStart = startOfMonth(new Date()).toISOString();
      const monthEnd = endOfMonth(new Date()).toISOString();
      const todayStart = startOfDay(new Date()).toISOString();
      const todayEnd = endOfDay(new Date()).toISOString();
      const overdueUntil = subDays(startOfDay(new Date()), 1).toISOString().slice(0, 10);

      let openTasksQuery = supabase
        .from('tasks')
        .select('id', { count: 'exact', head: true })
        .eq('dealership_id', dealershipId)
        .not('status', 'in', CLOSED_TASK_STATUSES);

      let overdueTasksQuery = supabase
        .from('tasks')
        .select('id', { count: 'exact', head: true })
        .eq('dealership_id', dealershipId)
        .not('status', 'in', CLOSED_TASK_STATUSES)
        .lte('due_date', overdueUntil);

      if (role === 'agent' && profile?.id) {
        openTasksQuery = openTasksQuery.eq('assigned_to', profile.id);
        overdueTasksQuery = overdueTasksQuery.eq('assigned_to', profile.id);
      }

      const [
        totalCarsResult,
        availableCarsResult,
        activeLeadsResult,
        openTasksResult,
        overdueTasksResult,
        monthlySalesResult,
        testDrivesTodayResult,
        testDrivesMonthResult,
        activeDealsResult,
        pendingDeliveriesResult,
        uncollectedResult,
        receivedInvoicesResult,
        cronSettingsResult,
      ] = await Promise.all([
        supabase
          .from('cars')
          .select('id', { count: 'exact', head: true })
          .eq('dealership_id', dealershipId)
          .is('deleted_at', null),
        supabase
          .from('cars')
          .select('id', { count: 'exact', head: true })
          .eq('dealership_id', dealershipId)
          .is('deleted_at', null)
          .eq('status', 'available'),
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
          .in('document_type', ['cvcs', 'cvc_cadru'])
          .gte('signed_date', monthStart)
          .lte('signed_date', monthEnd),
        supabase
          .from('test_drives')
          .select('id', { count: 'exact', head: true })
          .eq('dealership_id', dealershipId)
          .not('status', 'in', '("cancelled","no_show")')
          .gte('test_drive_date', todayStart)
          .lte('test_drive_date', todayEnd),
        supabase
          .from('test_drives')
          .select('id', { count: 'exact', head: true })
          .eq('dealership_id', dealershipId)
          .not('status', 'in', '("cancelled","no_show")')
          .gte('test_drive_date', monthStart)
          .lte('test_drive_date', monthEnd),
        supabase
          .from('sales_pipeline')
          .select('expected_price')
          .eq('dealership_id', dealershipId)
          .not('stage', 'in', CLOSED_DEAL_STAGES),
        supabase
          .from('sales')
          .select('estimated_delivery_date')
          .eq('dealership_id', dealershipId)
          .not('status', 'in', '("delivered","cancelled")')
          .not('estimated_delivery_date', 'is', null)
          .order('estimated_delivery_date', { ascending: true }),
        supabase
          .from('sales')
          .select('remaining_amount')
          .eq('dealership_id', dealershipId)
          .neq('status', 'cancelled'),
        supabase
          .from('received_invoices')
          .select('*', { count: 'exact', head: true })
          .eq('dealership_id', dealershipId),
        supabase
          .from('dealership_settings')
          .select('automations_last_run_at')
          .eq('dealership_id', dealershipId)
          .maybeSingle(),
      ]);

      const errors = [
        totalCarsResult.error,
        availableCarsResult.error,
        activeLeadsResult.error,
        openTasksResult.error,
        overdueTasksResult.error,
        monthlySalesResult.error,
        testDrivesTodayResult.error,
        testDrivesMonthResult.error,
        activeDealsResult.error,
        pendingDeliveriesResult.error,
        uncollectedResult.error,
        receivedInvoicesResult.error,
        cronSettingsResult.error,
      ].filter(Boolean);

      if (errors.length > 0) {
        throw errors[0];
      }

      const monthlySales = monthlySalesResult.data ?? [];
      const activeDeals = activeDealsResult.data ?? [];
      const pendingDeliveries = pendingDeliveriesResult.data ?? [];
      const uncollectedSales = uncollectedResult.data ?? [];

      return {
        totalCars: totalCarsResult.count ?? 0,
        availableCars: availableCarsResult.count ?? 0,
        activeLeads: activeLeadsResult.count ?? 0,
        openTasks: openTasksResult.count ?? 0,
        overdueTasks: overdueTasksResult.count ?? 0,
        activeDeals: activeDeals.length,
        pipelineValue: activeDeals.reduce((sum, deal) => sum + (deal.expected_price || 0), 0),
        soldThisMonth: monthlySales.length,
        revenueThisMonth: monthlySales.reduce(
          (sum, contract) => sum + (contract.sale_price || 0),
          0
        ),
        testDrivesToday: testDrivesTodayResult.count ?? 0,
        testDrivesMonth: testDrivesMonthResult.count ?? 0,
        pendingDeliveries: pendingDeliveries.length,
        nearestDeliveryDate: pendingDeliveries[0]?.estimated_delivery_date ?? null,
        uncollectedAmount: uncollectedSales.reduce((sum, s) => sum + (s.remaining_amount || 0), 0),
        receivedInvoices: receivedInvoicesResult.count ?? 0,
        cronLastRun: cronSettingsResult.data?.automations_last_run_at ?? null,
      };
    },
    enabled: !!dealershipId,
    retry: 2,
    refetchInterval: 5 * 60 * 1000,
    placeholderData: keepPreviousData,
  });

  const formatRevenue = (value: number) => {
    if (value >= 1000000) return `${(value / 1000000).toFixed(1)}M RON`;
    if (value >= 1000) return `${Math.round(value / 1000)}k RON`;
    return `${value} RON`;
  };

  // Order is deliberate: inventory, leads, urgent work, then activity and revenue.
  const cards: StatCard[] = [
    {
      value: stats?.availableCars ?? 0,
      label: 'Mașini Disponibile',
      description: `din ${stats?.totalCars ?? 0} în stoc`,
      icon: Car,
      color: 'text-blue-600',
      bgColor: 'bg-blue-100 dark:bg-blue-950',
      href: '/cars',
    },
    {
      value: stats?.activeLeads ?? 0,
      label: 'Lead-uri Active',
      description: 'de urmărit acum',
      icon: Target,
      color: 'text-orange-600',
      bgColor: 'bg-orange-100 dark:bg-orange-950',
      href: '/customers?leadStatus=nou,activ,de_recontactat',
    },
    {
      value: stats?.overdueTasks ?? 0,
      label: 'Task-uri Restante',
      description: `${stats?.openTasks ?? 0} task-uri active`,
      icon: CheckSquare,
      color: 'text-rose-600',
      bgColor: 'bg-rose-100 dark:bg-rose-950',
      href: '/tasks?scope=overdue',
    },
    {
      value: stats?.testDrivesToday ?? 0,
      label: 'Test Drive Azi',
      description: `${stats?.testDrivesMonth ?? 0} luna aceasta`,
      icon: CalendarCheck,
      color: 'text-cyan-600',
      bgColor: 'bg-cyan-100 dark:bg-cyan-950',
      href: '/test-drives?date=today',
    },
    {
      value: formatRevenue(stats?.revenueThisMonth ?? 0),
      label: 'Vânzări Luna',
      description: `${stats?.soldThisMonth ?? 0} contracte semnate`,
      icon: Banknote,
      color: 'text-emerald-600',
      bgColor: 'bg-emerald-100 dark:bg-emerald-950',
      href: '/documente',
    },
    {
      value: formatRevenue(stats?.pipelineValue ?? 0),
      label: 'Valoare Pipeline',
      description: `${stats?.activeDeals ?? 0} deal-uri deschise`,
      icon: TrendingUp,
      color: 'text-teal-600',
      bgColor: 'bg-teal-100 dark:bg-teal-950',
      href: '/pipeline',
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
      href: '/sales',
    },
    {
      value: formatRevenue(stats?.uncollectedAmount ?? 0),
      label: 'Sold neîncasat',
      description: 'resturi de plată active',
      icon: Banknote,
      color: 'text-amber-600',
      bgColor: 'bg-amber-100 dark:bg-amber-950',
      href: '/sales',
    },
    {
      value: stats?.receivedInvoices ?? 0,
      label: 'Facturi Primite',
      description: 'din SPV ANAF',
      icon: Receipt,
      color: 'text-teal-600',
      bgColor: 'bg-teal-100 dark:bg-teal-950',
      href: '/facturi',
    },
    {
      value: stats?.cronLastRun
        ? new Date(stats.cronLastRun).toLocaleDateString('ro-RO', {
            day: '2-digit',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit',
          })
        : '—',
      label: 'Ultima Automatizare',
      description: stats?.cronLastRun ? 'Sincronizare automată activă' : 'Nicio rulare',
      icon: Clock,
      color: 'text-violet-600',
      bgColor: 'bg-violet-100 dark:bg-violet-950',
      href: '/settings/automatizari',
    },
  ];

  if (isLoading && !stats) {
    return null;
  }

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

  return (
    <div className="grid gap-4 grid-cols-2 md:grid-cols-4 lg:grid-cols-5">
      {cards.map((card) => (
        <Card
          key={card.label}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') navigate(card.href);
          }}
          className="cursor-pointer transition-colors hover:border-[#FF4500]/40"
          onClick={() => navigate(card.href)}
        >
          <CardContent className="p-4">
            <div className={`mb-3 w-fit rounded-md p-2 ${card.bgColor}`}>
              <card.icon className={`h-4 w-4 ${card.color}`} />
            </div>
            <div className="mb-1 text-lg font-bold leading-none">
              {typeof card.value === 'number' ? card.value.toLocaleString('ro-RO') : card.value}
            </div>
            <p className="text-xs text-muted-foreground">{card.label}</p>
            <p className="text-xs text-muted-foreground">{card.description}</p>
          </CardContent>
        </Card>
      ))}
    </div>
  );
};
