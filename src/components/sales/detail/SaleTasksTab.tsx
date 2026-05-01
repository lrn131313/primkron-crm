import { isPast } from 'date-fns';
import { Calendar, Eye, Flag, ListTodo, Plus, Tag, User as UserIcon } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { TASK_PRIORITIES, TASK_TYPES } from '@/hooks/useTasks';
import { cn, safeFormatDate } from '@/lib/utils';
import { EmptyTabState } from './SaleDetailFields';

export interface SaleRelatedTask {
  id: string;
  title: string;
  priority: string | null;
  task_type: string | null;
  due_date: string | null;
  status: string | null;
  assigned_user?: {
    full_name: string | null;
  } | null;
}

interface SaleTasksTabProps {
  tasks: SaleRelatedTask[];
  onAddTask: () => void;
}

export function SaleTasksTab({ tasks, onAddTask }: SaleTasksTabProps) {
  const navigate = useNavigate();

  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="flex items-center justify-between mb-4 h-8">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <ListTodo className="h-4 w-4 text-primary" />
          Task-uri ({tasks.length})
        </h3>
        <Button size="sm" className="h-8 text-sm" onClick={onAddTask}>
          <Plus className="h-3.5 w-3.5 mr-1" />
          Sarcină
        </Button>
      </div>
      {tasks.length === 0 ? (
        <EmptyTabState icon={ListTodo} message="Niciun task pentru această vânzare." />
      ) : (
        <div className="space-y-2">
          {tasks.map((task) => {
            const priorityInfo = TASK_PRIORITIES.find(
              (priority) => priority.value === task.priority
            );
            const typeLabel = TASK_TYPES.find((type) => type.value === task.task_type)?.label;
            const isOverdue =
              task.due_date &&
              task.status !== 'completed' &&
              task.status !== 'cancelled' &&
              isPast(new Date(task.due_date));
            const statusLabel =
              task.status === 'completed'
                ? 'Finalizat'
                : task.status === 'cancelled'
                  ? 'Anulat'
                  : 'În așteptare';
            const statusClass =
              task.status === 'completed'
                ? 'bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800'
                : task.status === 'cancelled'
                  ? 'bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800'
                  : 'bg-muted text-muted-foreground border-muted';

            return (
              <button
                type="button"
                key={task.id}
                className="group flex w-full items-center rounded-md border border-border/60 bg-muted/30 p-3 text-left transition-all hover:border-border hover:shadow-sm"
                onClick={() => navigate(`/sarcini/${task.id}`)}
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-medium">{task.title}</span>
                    <Badge
                      variant="outline"
                      className={`rounded-md text-[10px] px-1.5 py-0 ${statusClass}`}
                    >
                      {statusLabel}
                    </Badge>
                    {priorityInfo && (
                      <Badge variant="outline" className="rounded-md text-[10px] px-1.5 py-0">
                        <Flag className="h-2.5 w-2.5 mr-0.5" />
                        {priorityInfo.label}
                      </Badge>
                    )}
                  </div>
                  <div className="flex items-center gap-3 mt-2 text-xs text-muted-foreground">
                    {task.assigned_user?.full_name && (
                      <span className="flex items-center gap-1">
                        <UserIcon className="h-3 w-3" />
                        {task.assigned_user.full_name}
                      </span>
                    )}
                    {task.due_date && (
                      <span
                        className={cn(
                          'flex items-center gap-1',
                          isOverdue && 'text-red-600 font-semibold'
                        )}
                      >
                        <Calendar className="h-3 w-3" />
                        {safeFormatDate(task.due_date, 'dd MMM yyyy')}
                        {isOverdue && (
                          <span className="text-[10px] bg-red-100 text-red-700 px-1 py-0.5 rounded-md dark:bg-red-950 dark:text-red-300">
                            Depășit
                          </span>
                        )}
                      </span>
                    )}
                    {typeLabel && (
                      <span className="flex items-center gap-1">
                        <Tag className="h-3 w-3" />
                        {typeLabel}
                      </span>
                    )}
                  </div>
                </div>
                <Eye className="h-4 w-4 text-muted-foreground opacity-0 group-hover:opacity-100 shrink-0 ml-2" />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
