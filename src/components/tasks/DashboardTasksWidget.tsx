import { useQuery } from '@tanstack/react-query';
import { endOfDay, format, isToday, startOfDay } from 'date-fns';
import { ro } from 'date-fns/locale';
import { AlertCircle, CheckSquare, Clock } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { cn } from '@/lib/utils';

interface DashboardTask {
  id: string;
  title: string;
  priority: string | null;
  due_date: string | null;
  status: string;
  assigned_profile: {
    id: string;
    full_name: string;
    avatar_url: string | null;
  } | null;
}

const MAX_ITEMS = 5;

const _PRIORITY_DOT_COLORS: Record<string, string> = {
  high: 'bg-orange-500',
  medium: 'bg-yellow-500',
  low: 'bg-gray-400 dark:bg-gray-500',
};

function getInitials(name: string): string {
  return name
    .split(' ')
    .map((part) => part.charAt(0))
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

export function DashboardTasksWidget() {
  const { profile, role } = useAuth();
  const navigate = useNavigate();

  const now = new Date();
  const todayStart = startOfDay(now).toISOString();
  const todayEnd = endOfDay(now).toISOString();

  const { data, isLoading } = useQuery({
    queryKey: ['dashboard-tasks', profile?.dealership_id, profile?.id, role],
    queryFn: async () => {
      if (!profile?.dealership_id) return { overdue: [], today: [] };

      const baseSelect = `
        id, title, priority, due_date, status,
        assigned_profile:profiles!tasks_assigned_to_fkey(id, full_name, avatar_url)
      `;

      // Fetch overdue tasks (due_date < today start, not completed/cancelled)
      let overdueQuery = supabase
        .from('tasks')
        .select(baseSelect)
        .eq('dealership_id', profile.dealership_id)
        .not('status', 'in', '("completed","cancelled")')
        .lt('due_date', todayStart)
        .order('due_date', { ascending: true })
        .limit(MAX_ITEMS + 1);

      // Fetch today's tasks (due_date between today start and today end, not completed/cancelled)
      let todayQuery = supabase
        .from('tasks')
        .select(baseSelect)
        .eq('dealership_id', profile.dealership_id)
        .not('status', 'in', '("completed","cancelled")')
        .gte('due_date', todayStart)
        .lte('due_date', todayEnd)
        .order('due_date', { ascending: true })
        .limit(MAX_ITEMS + 1);

      // Agents see only their own tasks
      if (role === 'agent' && profile.id) {
        overdueQuery = supabase
          .from('tasks')
          .select(`id, title, priority, due_date, status,
            assigned_profile:profiles!tasks_assigned_to_fkey(id, full_name, avatar_url),
            task_assignees!inner(user_id)`)
          .eq('dealership_id', profile.dealership_id)
          .not('status', 'in', '("completed","cancelled")')
          .lt('due_date', todayStart)
          .eq('task_assignees.user_id', profile.id)
          .order('due_date', { ascending: true })
          .limit(MAX_ITEMS + 1);
        todayQuery = supabase
          .from('tasks')
          .select(`id, title, priority, due_date, status,
            assigned_profile:profiles!tasks_assigned_to_fkey(id, full_name, avatar_url),
            task_assignees!inner(user_id)`)
          .eq('dealership_id', profile.dealership_id)
          .not('status', 'in', '("completed","cancelled")')
          .gte('due_date', todayStart)
          .lte('due_date', todayEnd)
          .eq('task_assignees.user_id', profile.id)
          .order('due_date', { ascending: true })
          .limit(MAX_ITEMS + 1);
      }

      const [overdueResult, todayResult] = await Promise.all([overdueQuery, todayQuery]);

      if (overdueResult.error) throw overdueResult.error;
      if (todayResult.error) throw todayResult.error;

      return {
        overdue: (overdueResult.data ?? []) as DashboardTask[],
        today: (todayResult.data ?? []) as DashboardTask[],
      };
    },
    enabled: !!profile?.dealership_id,
    refetchInterval: 5 * 60 * 1000, // refresh every 5 minutes
  });

  const overdueTasks = data?.overdue ?? [];
  const todayTasks = data?.today ?? [];
  const totalCount = overdueTasks.length + todayTasks.length;
  const hasMoreOverdue = overdueTasks.length > MAX_ITEMS;
  const hasMoreToday = todayTasks.length > MAX_ITEMS;
  const displayOverdue = overdueTasks.slice(0, MAX_ITEMS);
  const displayToday = todayTasks.slice(0, MAX_ITEMS);

  return (
    <Card className="rounded-md">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-base font-semibold">
            <CheckSquare className="h-4 w-4" />
            Task-uri
            {!isLoading && totalCount > 0 && (
              <Badge variant="secondary" className="rounded-md text-xs px-1.5 py-0">
                {totalCount}
              </Badge>
            )}
          </CardTitle>
          <button
            onClick={() => navigate('/sarcini')}
            className="text-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            Vezi toate &rarr;
          </button>
        </div>
      </CardHeader>

      <CardContent className="space-y-4 pt-0">
        {isLoading ? (
          <div className="space-y-2">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="flex items-center gap-3 py-2">
                <Skeleton className="h-4 flex-1" />
                <Skeleton className="h-5 w-5 rounded-full" />
                <Skeleton className="h-3 w-12" />
              </div>
            ))}
          </div>
        ) : (
          <>
            {/* Overdue section */}
            <TaskSection
              label="Restante"
              icon={<AlertCircle className="h-3.5 w-3.5 text-destructive" />}
              tasks={displayOverdue}
              emptyMessage="Niciun task restant"
              isOverdue
              hasMore={hasMoreOverdue}
              onNavigate={() => navigate('/sarcini')}
              onClickTask={(taskId) => navigate(`/sarcini?taskId=${taskId}`)}
            />

            {/* Today section */}
            <TaskSection
              label="Azi"
              icon={<Clock className="h-3.5 w-3.5 text-blue-500 dark:text-blue-400" />}
              tasks={displayToday}
              emptyMessage="Niciun task pentru azi"
              isOverdue={false}
              hasMore={hasMoreToday}
              onNavigate={() => navigate('/sarcini')}
              onClickTask={(taskId) => navigate(`/sarcini?taskId=${taskId}`)}
            />
          </>
        )}
      </CardContent>
    </Card>
  );
}

interface TaskSectionProps {
  label: string;
  icon: React.ReactNode;
  tasks: DashboardTask[];
  emptyMessage: string;
  isOverdue: boolean;
  hasMore: boolean;
  onNavigate: () => void;
  onClickTask: (taskId: string) => void;
}

function TaskSection({
  label,
  icon,
  tasks,
  emptyMessage,
  isOverdue,
  hasMore,
  onNavigate,
  onClickTask,
}: TaskSectionProps) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground uppercase tracking-wide">
        {icon}
        {label}
        {tasks.length > 0 && (
          <span className="ml-auto text-xs font-normal normal-case tracking-normal">
            {tasks.length}
            {hasMore ? '+' : ''}
          </span>
        )}
      </div>

      {tasks.length === 0 ? (
        <p className="text-sm text-muted-foreground py-2 pl-5">{emptyMessage}</p>
      ) : (
        <div className="space-y-0.5">
          {tasks.map((task) => (
            <TaskRow
              key={task.id}
              task={task}
              isOverdue={isOverdue}
              onClick={() => onClickTask(task.id)}
            />
          ))}
          {hasMore && (
            <button
              onClick={onNavigate}
              className="w-full text-left text-xs text-muted-foreground hover:text-foreground pl-5 py-1 transition-colors"
            >
              Vezi toate &rarr;
            </button>
          )}
        </div>
      )}
    </div>
  );
}

interface TaskRowProps {
  task: DashboardTask;
  isOverdue: boolean;
  onClick: () => void;
}

function TaskRow({ task, isOverdue, onClick }: TaskRowProps) {
  const formattedDate = task.due_date
    ? isToday(new Date(task.due_date))
      ? format(new Date(task.due_date), 'HH:mm')
      : format(new Date(task.due_date), 'd MMM', { locale: ro })
    : '—';

  return (
    <div
      onClick={onClick}
      className={cn(
        'flex items-center gap-2.5 px-2 py-1.5 rounded-md cursor-pointer transition-colors',
        'hover:bg-muted/60',
        isOverdue && 'bg-red-50 dark:bg-red-950/20 hover:bg-red-100/70 dark:hover:bg-red-950/30'
      )}
    >
      {/* Title */}
      <span className="flex-1 text-sm truncate font-medium">{task.title}</span>

      {/* Assignee initials */}
      {task.assigned_profile && (
        <Avatar className="h-5 w-5 shrink-0">
          <AvatarFallback className="text-[10px] bg-muted">
            {getInitials(task.assigned_profile.full_name)}
          </AvatarFallback>
        </Avatar>
      )}

      {/* Due date */}
      <span
        className={cn(
          'text-xs shrink-0 tabular-nums',
          isOverdue ? 'text-destructive font-medium' : 'text-muted-foreground'
        )}
      >
        {formattedDate}
      </span>
    </div>
  );
}
