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
}

/* ── helpers ── */

function getDateBadge(dueDate: string | null) {
  if (!dueDate)
    return (
      <Badge variant="outline" className="shrink-0 rounded-md text-xs">
        Fără dată
      </Badge>
    );
  const date = parseISO(dueDate);
  if (!isValid(date)) return null;

  const now = startOfDay(new Date());
  const due = startOfDay(date);

  if (due < now) {
    return (
      <Badge variant="destructive" className="shrink-0 rounded-md text-xs">
        Restant
      </Badge>
    );
  }
  if (isToday(date)) {
    return <Badge className="shrink-0 rounded-md text-xs">Azi</Badge>;
  }
  if (isTomorrow(date)) {
    return (
      <Badge variant="outline" className="shrink-0 rounded-md text-xs">
        Mâine
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="shrink-0 rounded-md text-xs">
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

      let query = supabase
        .from('tasks')
        .select(`
          id, title, priority, status, due_date,
          assigned_profile:profiles!tasks_assigned_to_fkey(full_name)
        `)
        .eq('dealership_id', dealershipId)
        .not('status', 'in', '("completed","cancelled")')
        .order('due_date', { ascending: true, nullsFirst: false })
        .limit(20);

      if (role === 'agent') {
        query = query.or(`assigned_to.eq.${profile.id},created_by.eq.${profile.id}`);
      }

      const { data, error } = await query;
      if (error) throw error;

      // Sort: overdue first, then today, then future, then no date. Within same group: high > medium > low
      const priorityOrder: Record<string, number> = { high: 0, medium: 1, low: 2 };
      const now = startOfDay(new Date()).getTime();

      return (data as UpcomingTask[]).sort((a, b) => {
        const aDate = a.due_date
          ? startOfDay(parseISO(a.due_date)).getTime()
          : Number.MAX_SAFE_INTEGER;
        const bDate = b.due_date
          ? startOfDay(parseISO(b.due_date)).getTime()
          : Number.MAX_SAFE_INTEGER;
        const aOverdue = aDate < now ? 0 : 1;
        const bOverdue = bDate < now ? 0 : 1;
        if (aOverdue !== bOverdue) return aOverdue - bOverdue;
        if (aDate !== bDate) return aDate - bDate;
        return (priorityOrder[a.priority] ?? 3) - (priorityOrder[b.priority] ?? 3);
      });
    },
    enabled: !!dealershipId && !!profile?.id,
  });

  /* ── item click ── */
  const go = (id: string) => navigate(`/tasks/${id}`);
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
        <CardTitle className="flex items-center gap-2 text-base">
          <CheckSquare className="h-5 w-5" />
          Task-uri Programate
          {total > 0 && (
            <Badge variant="secondary" className="ml-auto rounded-md text-xs">
              {total}
            </Badge>
          )}
        </CardTitle>
        <Button size="sm" variant="outline" onClick={() => navigate('/tasks/new')}>
          <Plus className="h-4 w-4" />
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
              onClick={() => navigate('/tasks/new')}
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
                  {/* left: icon + text */}
                  <div className="flex items-center gap-2 min-w-0">
                    <CheckSquare className="h-4 w-4 shrink-0 text-muted-foreground" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{task.title}</p>
                      <p className="text-xs text-muted-foreground truncate">
                        {task.assigned_profile?.full_name || 'Neasignat'}
                        {task.due_date &&
                          isValid(parseISO(task.due_date)) &&
                          ` · ${format(parseISO(task.due_date), 'HH:mm', { locale: ro })}`}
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
                onClick={() => navigate('/tasks')}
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
