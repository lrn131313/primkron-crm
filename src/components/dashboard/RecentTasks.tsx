import { useQuery } from '@tanstack/react-query';
import { format, isToday, isTomorrow, isValid, parseISO, startOfDay } from 'date-fns';
import { ro } from 'date-fns/locale';
import { CheckSquare, Plus } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';

/* ── types ── */

interface UpcomingTask {
  id: string;
  title: string;
  priority: string;
  status: string;
  due_date: string | null;
  assigned_profile: { full_name: string | null } | null;
  task_assignees: { user_id: string; profile: { full_name: string | null } | null }[] | null;
}

/* ── helpers ── */

function getDateBadge(dueDate: string | null) {
  if (!dueDate)
    return (
      <Badge variant="outline" className="shrink-0 rounded-md text-[10px] px-1.5 py-0.5">
        Fără dată
      </Badge>
    );
  const date = parseISO(dueDate);
  if (!isValid(date)) return null;

  const now = startOfDay(new Date());
  const due = startOfDay(date);

  if (due < now) {
    return (
      <Badge variant="destructive" className="shrink-0 rounded-md text-[10px] px-1.5 py-0.5">
        Restant
      </Badge>
    );
  }
  if (isToday(date)) {
    return <Badge className="shrink-0 rounded-md text-[10px] px-1.5 py-0.5">Azi</Badge>;
  }
  if (isTomorrow(date)) {
    return (
      <Badge variant="outline" className="shrink-0 rounded-md text-[10px] px-1.5 py-0.5">
        Mâine
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="shrink-0 rounded-md text-[10px] px-1.5 py-0.5">
      {format(date, 'EEE d', { locale: ro })}
    </Badge>
  );
}

/* all rows use the same neutral background — only the badge is colored */

/* ── component ── */

export const RecentTasks = () => {
  const navigate = useNavigate();
  const { dealershipId, profile, role } = useAuth();

  const {
    data: tasks,
    isLoading,
    isError,
  } = useQuery({
    queryKey: ['upcoming-tasks', dealershipId, profile?.id, role],
    queryFn: async () => {
      if (!dealershipId || !profile?.id) return [];

      // Fetch open tasks with due_date >= today, sorted ascending (closest first)
      const todayStart = startOfDay(new Date()).toISOString();

      let query = supabase
        .from('tasks')
        .select(`
          id, title, priority, status, due_date,
          assigned_profile:profiles!tasks_assigned_to_fkey(full_name),
          task_assignees(user_id, profile:profiles(full_name))
        `)
        .eq('dealership_id', dealershipId)
        .not('status', 'in', '("completed","cancelled")')
        .gte('due_date', todayStart)
        .order('due_date', { ascending: true })
        .limit(10);

      if (role === 'agent') {
        query = supabase
          .from('tasks')
          .select(`
            id, title, priority, status, due_date,
            assigned_profile:profiles!tasks_assigned_to_fkey(full_name),
            task_assignees!inner(user_id, profile:profiles(full_name))
          `)
          .eq('dealership_id', dealershipId)
          .not('status', 'in', '("completed","cancelled")')
          .gte('due_date', todayStart)
          .eq('task_assignees.user_id', profile.id)
          .order('due_date', { ascending: true })
          .limit(10);
      }

      const { data, error } = await query;
      if (error) throw error;

      return data as UpcomingTask[];
    },
    enabled: !!dealershipId && !!profile?.id,
  });

  /* ── item click ── */
  const go = (id: string) => navigate(`/sarcini/${id}`);
  const onKey = (e: React.KeyboardEvent, id: string) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      go(id);
    }
  };

  const total = tasks?.length ?? 0;

  /* ── render ── */
  return (
    <Card className="h-full flex flex-col">
      {/* ── header ── */}
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="flex items-center gap-2 text-sm">
          <CheckSquare className="h-4 w-4 text-[#FF4500]" />
          Task-uri Următoare
          {total > 0 && (
            <Badge variant="secondary" className="ml-auto rounded-md text-xs">
              {total}
            </Badge>
          )}
        </CardTitle>
        <Button
          size="icon"
          variant="outline"
          className="h-7 w-7"
          onClick={() => navigate('/sarcini/nou')}
        >
          <Plus className="h-3.5 w-3.5" />
        </Button>
      </CardHeader>

      {/* ── body ── */}
      <CardContent className="flex-1 flex flex-col">
        {isLoading ? (
          /* ── loading ── */
          <div className="space-y-2">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-[52px] w-full rounded-md" />
            ))}
          </div>
        ) : isError ? (
          <p className="text-sm text-muted-foreground">Nu s-au putut încărca task-urile.</p>
        ) : total === 0 ? (
          /* ── empty ── */
          <div className="flex flex-col items-center justify-center py-6 text-center">
            <CheckSquare className="h-10 w-10 text-muted-foreground/50 mb-3" />
            <p className="text-sm text-muted-foreground">Niciun task programat</p>
            <Button
              variant="link"
              size="sm"
              className="mt-2"
              onClick={() => navigate('/sarcini/nou')}
            >
              Creează primul task
            </Button>
          </div>
        ) : (
          /* ── list ── */
          <>
            <div className="space-y-2">
              {tasks?.slice(0, 5).map((task) => (
                <div
                  key={task.id}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => onKey(e, task.id)}
                  onClick={() => go(task.id)}
                  className="flex items-center justify-between rounded-md p-2.5 cursor-pointer transition-all hover:ring-1 hover:ring-border bg-muted/50"
                >
                  {/* left: text */}
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="min-w-0">
                      <p className="text-[13px] font-medium truncate">{task.title}</p>
                      <p className="text-[11px] text-muted-foreground truncate">
                        {task.due_date &&
                          isValid(parseISO(task.due_date)) &&
                          format(parseISO(task.due_date), 'd MMM · HH:mm', { locale: ro })}
                      </p>
                    </div>
                  </div>

                  {/* right: badge */}
                  {getDateBadge(task.due_date)}
                </div>
              ))}
            </div>

            {/* ── footer ── */}
            <div className="flex-1 min-h-3" />
            <div className="flex items-center justify-between border-t pt-3 px-1">
              <button
                type="button"
                onClick={() => navigate('/sarcini')}
                className="text-xs text-muted-foreground hover:text-foreground transition-colors"
              >
                Toate task-urile →
              </button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
};
