import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, CalendarClock, CheckCircle2, Clock, ListTodo, XCircle } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';

/**
 * KPI cards for the tasks list.
 *
 * Uses separate exact-count queries against Supabase so that KPIs remain
 * accurate regardless of how many rows have been loaded via pagination.
 */
export const TasksKpiCards = () => {
  const { dealershipId } = useAuth();

  const { data: counts } = useQuery({
    queryKey: [...queryKeys.tasks, 'kpi-counts', dealershipId],
    staleTime: 5 * 60 * 1000,
    enabled: !!dealershipId,
    queryFn: async () => {
      if (!dealershipId)
        return { total: 0, pending: 0, completed: 0, cancelled: 0, highPriority: 0, overdue: 0 };

      const baseFilter = (q: ReturnType<typeof supabase.from>) =>
        q.eq('dealership_id', dealershipId);

      const [totalRes, pendingRes, completedRes, cancelledRes, highPriorityRes, overdueRes] =
        await Promise.all([
          baseFilter(supabase.from('tasks').select('*', { count: 'exact', head: true })),
          baseFilter(supabase.from('tasks').select('*', { count: 'exact', head: true })).in(
            'status',
            ['pending', 'overdue']
          ),
          baseFilter(supabase.from('tasks').select('*', { count: 'exact', head: true })).eq(
            'status',
            'completed'
          ),
          baseFilter(supabase.from('tasks').select('*', { count: 'exact', head: true })).eq(
            'status',
            'cancelled'
          ),
          baseFilter(supabase.from('tasks').select('*', { count: 'exact', head: true }))
            .eq('priority', 'high')
            .not('status', 'in', '(completed,cancelled)'),
          baseFilter(supabase.from('tasks').select('*', { count: 'exact', head: true }))
            .lt('due_date', new Date().toISOString())
            .not('due_date', 'is', null)
            .not('status', 'in', '(completed,cancelled)'),
        ]);

      return {
        total: totalRes.count ?? 0,
        pending: pendingRes.count ?? 0,
        completed: completedRes.count ?? 0,
        cancelled: cancelledRes.count ?? 0,
        highPriority: highPriorityRes.count ?? 0,
        overdue: overdueRes.count ?? 0,
      };
    },
  });

  const { total, pending, completed, cancelled, highPriority, overdue } = counts ?? {
    total: 0,
    pending: 0,
    completed: 0,
    cancelled: 0,
    highPriority: 0,
    overdue: 0,
  };

  const cards = [
    {
      label: 'Total Task-uri',
      value: total,
      icon: ListTodo,
      color: 'text-slate-700 dark:text-slate-300',
      bg: 'bg-slate-100 dark:bg-slate-950',
    },
    {
      label: 'În Așteptare',
      value: pending,
      icon: Clock,
      color: 'text-amber-700 dark:text-amber-300',
      bg: 'bg-amber-100 dark:bg-amber-950',
    },
    {
      label: 'Finalizate',
      value: completed,
      icon: CheckCircle2,
      color: 'text-green-700 dark:text-green-300',
      bg: 'bg-green-100 dark:bg-green-950',
    },
    {
      label: 'Anulate',
      value: cancelled,
      icon: XCircle,
      color: 'text-red-700 dark:text-red-300',
      bg: 'bg-red-100 dark:bg-red-950',
    },
    {
      label: 'Prioritate Ridicată',
      value: highPriority,
      icon: AlertTriangle,
      color: 'text-orange-700 dark:text-orange-300',
      bg: 'bg-orange-100 dark:bg-orange-950',
    },
    {
      label: 'Întârziate',
      value: overdue,
      icon: CalendarClock,
      color: 'text-blue-700 dark:text-blue-300',
      bg: 'bg-blue-100 dark:bg-blue-950',
    },
  ];

  return (
    <div className="grid gap-3 grid-cols-2 md:grid-cols-3 lg:grid-cols-6 [&>*:last-child]:col-span-2 md:[&>*:last-child]:col-span-1">
      {cards.map((card) => (
        <Card key={card.label}>
          <CardContent className="pt-4 pb-4 px-4">
            <div className="flex items-center gap-3">
              <div className={`rounded-md p-2 ${card.bg}`}>
                <card.icon className={`h-5 w-5 ${card.color}`} />
              </div>
              <div>
                <p className="text-base font-bold leading-tight tabular-nums">{card.value}</p>
                <p className="text-xs text-muted-foreground leading-tight">{card.label}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
};
