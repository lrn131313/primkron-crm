import { Calendar, CheckCircle2, ClipboardList, Loader2, Plus, User } from 'lucide-react';
import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  formatAssigneeNames,
  TASK_PRIORITIES,
  TASK_TYPES,
  type TaskWithRelations,
} from '@/hooks/useTasks';
import { formatTaskDueDate } from '@/lib/utils';

interface DealTasksDetailTabProps {
  tasks: TaskWithRelations[];
  isLoading: boolean;
  onAddTask: () => void;
  onCompleteTask: (taskId: string) => void;
}

export function DealTasksDetailTab({
  tasks,
  isLoading,
  onAddTask,
  onCompleteTask,
}: DealTasksDetailTabProps) {
  const navigate = useNavigate();
  const activeTasks = useMemo(
    () => tasks.filter((task) => task.status !== 'completed' && task.status !== 'cancelled'),
    [tasks]
  );
  const completedTasks = useMemo(
    () =>
      tasks
        .filter((task) => task.status === 'completed' || task.status === 'cancelled')
        .sort(
          (a, b) =>
            new Date(b.updated_at || b.created_at || '').getTime() -
            new Date(a.updated_at || a.created_at || '').getTime()
        ),
    [tasks]
  );

  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <ClipboardList className="h-4 w-4 text-primary" />
          Sarcini
        </h3>
        <Button size="xs" onClick={onAddTask}>
          <Plus className="mr-1 h-3.5 w-3.5" />
          Sarcină
        </Button>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-8">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        </div>
      ) : activeTasks.length === 0 && completedTasks.length === 0 ? (
        <div className="text-center py-8">
          <p className="text-sm text-muted-foreground">Nicio sarcină pentru acest lead.</p>
          <p className="text-xs text-muted-foreground mt-1">
            Adaugă prima sarcină folosind butonul de mai sus.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {activeTasks.length > 0 && (
            <TaskGroup
              title="Active"
              tasks={activeTasks}
              onOpen={(taskId) => navigate(`/sarcini/${taskId}`)}
              onComplete={onCompleteTask}
            />
          )}

          {completedTasks.length > 0 && (
            <TaskGroup
              title="Finalizate"
              tasks={completedTasks.slice(0, 5)}
              onOpen={(taskId) => navigate(`/sarcini/${taskId}`)}
              onComplete={onCompleteTask}
              completed
            />
          )}
        </div>
      )}
    </div>
  );
}

function TaskGroup({
  title,
  tasks,
  onOpen,
  onComplete,
  completed = false,
}: {
  title: string;
  tasks: TaskWithRelations[];
  onOpen: (taskId: string) => void;
  onComplete: (taskId: string) => void;
  completed?: boolean;
}) {
  return (
    <div>
      <h4 className="mb-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
        {title}
      </h4>
      <div className="space-y-2">
        {tasks.map((task) => {
          const priorityInfo = TASK_PRIORITIES.find((priority) => priority.value === task.priority);
          const typeLabel = TASK_TYPES.find((type) => type.value === task.task_type)?.label;
          const assigneeNames = formatAssigneeNames(task.task_assignees ?? []);

          return (
            // biome-ignore lint/a11y/useSemanticElements: the row has a nested completion button.
            <div
              key={task.id}
              role="button"
              tabIndex={0}
              className="flex w-full items-center justify-between gap-3 rounded-md border border-border/60 bg-muted/30 p-3 text-left transition-colors hover:border-border hover:bg-muted/50"
              onClick={() => onOpen(task.id)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  onOpen(task.id);
                }
              }}
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-medium">{task.title}</span>
                  {typeLabel && (
                    <Badge variant="outline" className="text-xs">
                      {typeLabel}
                    </Badge>
                  )}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  {task.due_date && (
                    <span className="flex items-center gap-1">
                      <Calendar className="h-3 w-3" />
                      {formatTaskDueDate(task.due_date).label}
                    </span>
                  )}
                  {assigneeNames && (
                    <span className="flex items-center gap-1">
                      <User className="h-3 w-3" />
                      {assigneeNames}
                    </span>
                  )}
                </div>
                {task.description && (
                  <p className="mt-1 line-clamp-1 text-xs text-muted-foreground">
                    {task.description}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2">
                {priorityInfo && (
                  <Badge variant="outline" className="text-xs">
                    {priorityInfo.label}
                  </Badge>
                )}
                {!completed && (
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7 text-green-600 hover:bg-green-50 hover:text-green-700"
                    onClick={(event) => {
                      event.stopPropagation();
                      onComplete(task.id);
                    }}
                    aria-label="Finalizează sarcina"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                  </Button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
