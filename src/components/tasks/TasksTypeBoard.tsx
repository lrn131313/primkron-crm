import { format, isPast, isToday, isTomorrow } from 'date-fns';
import { ro } from 'date-fns/locale';
import { AlertCircle, Calendar, Pencil, User } from 'lucide-react';
import { useMemo } from 'react';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { TASK_TYPES, type TaskWithRelations } from '@/hooks/useTasks';
import { cn } from '@/lib/utils';

interface TasksTypeBoardProps {
  tasks: TaskWithRelations[];
  isLoading: boolean;
  onViewDetails: (task: TaskWithRelations) => void;
  onEdit: (task: TaskWithRelations) => void;
}

function _getPriorityDot(priority: string | null) {
  switch (priority) {
    case 'high':
      return 'bg-orange-500';
    case 'medium':
      return 'bg-yellow-500';
    case 'low':
      return 'bg-blue-300';
    default:
      return 'bg-muted-foreground/40';
  }
}

function getStatusDot(status: string | null) {
  switch (status) {
    case 'completed':
      return 'bg-green-500';
    case 'cancelled':
      return 'bg-red-500';
    default:
      return 'bg-muted-foreground';
  }
}

function getStatusLabel(status: string | null) {
  switch (status) {
    case 'completed':
      return 'Finalizat';
    case 'cancelled':
      return 'Anulat';
    default:
      return 'În așteptare';
  }
}

function formatDueDate(dueDate: string | null) {
  if (!dueDate) return { text: null, isOverdue: false };
  const date = new Date(dueDate);
  const overdue = isPast(date) && !isToday(date);
  let text: string;
  if (isToday(date)) text = 'Azi';
  else if (isTomorrow(date)) text = 'Mâine';
  else text = format(date, 'd MMM', { locale: ro });
  return { text, isOverdue: overdue };
}

export function TasksTypeBoard({ tasks, isLoading, onViewDetails, onEdit }: TasksTypeBoardProps) {
  const columns = useMemo(() => {
    return TASK_TYPES.map((type) => ({
      ...type,
      tasks: tasks.filter((t) => (t.task_type || 'other') === type.value),
    }));
  }, [tasks]);

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="flex flex-col rounded-md border bg-muted/20">
            <div className="flex items-center justify-between px-3 py-2.5 border-b">
              <Skeleton className="h-4 w-20" />
              <Skeleton className="h-5 w-6 rounded-md" />
            </div>
            <div className="p-2 space-y-2">
              <div className="rounded-md border bg-card p-2.5 space-y-2">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-3 w-full" />
              </div>
              <div className="rounded-md border bg-card p-2.5 space-y-2">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-3 w-full" />
              </div>
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <>
      {/* Mobile: vertical stack */}
      <div className="flex flex-col gap-4 md:hidden">
        {columns.map((column) => {
          const overdueCount = column.tasks.filter((t) => {
            if (!t.due_date) return false;
            return (
              isPast(new Date(t.due_date)) &&
              !isToday(new Date(t.due_date)) &&
              t.status !== 'completed' &&
              t.status !== 'cancelled'
            );
          }).length;

          return (
            <div
              key={column.value}
              className="flex flex-col rounded-md border bg-muted/20 dark:bg-muted/5"
            >
              <div className="flex items-center justify-between px-3 py-2.5 border-b">
                <h3 className="text-sm font-semibold">{column.label}</h3>
                <div className="flex items-center gap-1.5">
                  {overdueCount > 0 && (
                    <Badge className="bg-destructive text-destructive-foreground text-[10px] px-1.5 py-0 h-5 rounded-md">
                      {overdueCount}
                    </Badge>
                  )}
                  <Badge
                    variant="secondary"
                    className="rounded-md text-xs font-medium min-w-[24px] justify-center h-5"
                  >
                    {column.tasks.length}
                  </Badge>
                </div>
              </div>
              <div className="p-2 space-y-2 min-h-[60px]">
                {column.tasks.length === 0 ? (
                  <div className="flex items-center justify-center h-16 text-xs text-muted-foreground/50 italic">
                    Niciun task
                  </div>
                ) : (
                  column.tasks.map((task) => {
                    const isCompleted = task.status === 'completed' || task.status === 'cancelled';
                    const dueInfo = formatDueDate(task.due_date);
                    return (
                      <Card
                        key={task.id}
                        className={cn(
                          'group rounded-md overflow-hidden border bg-card hover:border-[#FF4500]/40 transition-colors cursor-pointer',
                          dueInfo.isOverdue && !isCompleted && 'border-destructive/40'
                        )}
                        onClick={() => onViewDetails(task)}
                      >
                        <div className="p-2.5 space-y-1.5">
                          <div className="flex items-start gap-1.5">
                            <span className="font-medium text-sm leading-tight line-clamp-2 flex-1">
                              {task.title}
                            </span>
                            {dueInfo.isOverdue && !isCompleted && (
                              <span title="Task depășit">
                                <AlertCircle className="h-3.5 w-3.5 text-destructive shrink-0 mt-0.5" />
                              </span>
                            )}
                            <button
                              title="Editează"
                              className="h-6 w-6 shrink-0 rounded-md flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                              onClick={(e) => {
                                e.stopPropagation();
                                onEdit(task);
                              }}
                            >
                              <Pencil className="h-3 w-3" />
                            </button>
                          </div>
                          <div className="flex items-center gap-1.5 text-xs text-muted-foreground flex-wrap">
                            {task.assigned_profile ? (
                              <span className="truncate max-w-[120px]">
                                {task.assigned_profile.full_name}
                              </span>
                            ) : (
                              <span className="flex items-center gap-1 text-muted-foreground/50">
                                <User className="h-3 w-3" /> Neasignat
                              </span>
                            )}
                            <span className="opacity-30">·</span>
                            <span className="flex items-center gap-1">
                              <span
                                className={cn(
                                  'h-1.5 w-1.5 rounded-full inline-block',
                                  getStatusDot(task.status)
                                )}
                              />
                              {getStatusLabel(task.status)}
                            </span>
                            {dueInfo.text && (
                              <>
                                <span className="opacity-30">·</span>
                                <span
                                  className={cn(
                                    'flex items-center gap-0.5',
                                    dueInfo.isOverdue &&
                                      !isCompleted &&
                                      'text-destructive font-medium'
                                  )}
                                >
                                  <Calendar className="h-3 w-3" />
                                  {dueInfo.text}
                                </span>
                              </>
                            )}
                          </div>
                          <span className="text-[11px] text-muted-foreground">
                            {task.priority === 'high'
                              ? 'Ridicată'
                              : task.priority === 'medium'
                                ? 'Medie'
                                : 'Scăzută'}
                          </span>
                        </div>
                      </Card>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Tablet: 2 cols */}
      <div className="hidden md:grid md:grid-cols-2 lg:hidden gap-4">
        {columns.map((column) => {
          const overdueCount = column.tasks.filter((t) => {
            if (!t.due_date) return false;
            return (
              isPast(new Date(t.due_date)) &&
              !isToday(new Date(t.due_date)) &&
              t.status !== 'completed' &&
              t.status !== 'cancelled'
            );
          }).length;

          return (
            <div
              key={column.value}
              className="flex flex-col rounded-md border bg-muted/20 dark:bg-muted/5"
            >
              {/* Column Header */}
              <div className="flex items-center justify-between px-3 py-2.5 border-b">
                <h3 className="text-sm font-semibold">{column.label}</h3>
                <div className="flex items-center gap-1.5">
                  {overdueCount > 0 && (
                    <Badge className="bg-destructive text-destructive-foreground text-[10px] px-1.5 py-0 h-5 rounded-md">
                      {overdueCount}
                    </Badge>
                  )}
                  <Badge
                    variant="secondary"
                    className="rounded-md text-xs font-medium min-w-[24px] justify-center h-5"
                  >
                    {column.tasks.length}
                  </Badge>
                </div>
              </div>

              {/* Column Body */}
              <ScrollArea className="flex-1 max-h-[calc(100vh-300px)]">
                <div className="p-2 space-y-2 min-h-[60px]">
                  {column.tasks.length === 0 ? (
                    <div className="flex items-center justify-center h-16 text-xs text-muted-foreground/50 italic">
                      Niciun task
                    </div>
                  ) : (
                    column.tasks.map((task) => {
                      const isCompleted =
                        task.status === 'completed' || task.status === 'cancelled';
                      const dueInfo = formatDueDate(task.due_date);

                      return (
                        <Card
                          key={task.id}
                          className={cn(
                            'group rounded-md overflow-hidden border bg-card hover:border-[#FF4500]/40 transition-colors cursor-pointer',
                            dueInfo.isOverdue && !isCompleted && 'border-destructive/40'
                          )}
                          onClick={() => onViewDetails(task)}
                        >
                          <div className="p-2.5 space-y-1.5">
                            {/* Title + overdue */}
                            <div className="flex items-start gap-1.5">
                              <span className="font-medium text-sm leading-tight line-clamp-2 flex-1">
                                {task.title}
                              </span>
                              {dueInfo.isOverdue && !isCompleted && (
                                <span title="Task depășit">
                                  <AlertCircle className="h-3.5 w-3.5 text-destructive shrink-0 mt-0.5" />
                                </span>
                              )}
                              <button
                                title="Editează"
                                className="h-6 w-6 shrink-0 rounded-md flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onEdit(task);
                                }}
                              >
                                <Pencil className="h-3 w-3" />
                              </button>
                            </div>

                            {/* Meta: agent · status · due */}
                            <div className="flex items-center gap-1.5 text-xs text-muted-foreground flex-wrap">
                              {task.assigned_profile ? (
                                <span className="truncate max-w-[120px]">
                                  {task.assigned_profile.full_name}
                                </span>
                              ) : (
                                <span className="flex items-center gap-1 text-muted-foreground/50">
                                  <User className="h-3 w-3" /> Neasignat
                                </span>
                              )}

                              <span className="opacity-30">·</span>
                              <span className="flex items-center gap-1">
                                <span
                                  className={cn(
                                    'h-1.5 w-1.5 rounded-full inline-block',
                                    getStatusDot(task.status)
                                  )}
                                />
                                {getStatusLabel(task.status)}
                              </span>

                              {dueInfo.text && (
                                <>
                                  <span className="opacity-30">·</span>
                                  <span
                                    className={cn(
                                      'flex items-center gap-0.5',
                                      dueInfo.isOverdue &&
                                        !isCompleted &&
                                        'text-destructive font-medium'
                                    )}
                                  >
                                    <Calendar className="h-3 w-3" />
                                    {dueInfo.text}
                                  </span>
                                </>
                              )}
                            </div>

                            <span className="text-[11px] text-muted-foreground">
                              {task.priority === 'high'
                                ? 'Ridicată'
                                : task.priority === 'medium'
                                  ? 'Medie'
                                  : 'Scăzută'}
                            </span>
                          </div>
                        </Card>
                      );
                    })
                  )}
                </div>
              </ScrollArea>
            </div>
          );
        })}
      </div>

      {/* Desktop: equal-width grid */}
      <div className="hidden lg:grid lg:grid-cols-4 gap-4">
        {columns.map((column) => {
          const overdueCount = column.tasks.filter((t) => {
            if (!t.due_date) return false;
            return (
              isPast(new Date(t.due_date)) &&
              !isToday(new Date(t.due_date)) &&
              t.status !== 'completed' &&
              t.status !== 'cancelled'
            );
          }).length;

          return (
            <div
              key={column.value}
              className="flex flex-col rounded-md border bg-muted/20 dark:bg-muted/5"
            >
              <div className="flex items-center justify-between px-3 py-2.5 border-b">
                <h3 className="text-sm font-semibold">{column.label}</h3>
                <div className="flex items-center gap-1.5">
                  {overdueCount > 0 && (
                    <Badge className="bg-destructive text-destructive-foreground text-[10px] px-1.5 py-0 h-5 rounded-md">
                      {overdueCount}
                    </Badge>
                  )}
                  <Badge
                    variant="secondary"
                    className="rounded-md text-xs font-medium min-w-[24px] justify-center h-5"
                  >
                    {column.tasks.length}
                  </Badge>
                </div>
              </div>
              <ScrollArea className="flex-1 max-h-[calc(100vh-300px)]">
                <div className="p-2 space-y-2 min-h-[60px]">
                  {column.tasks.length === 0 ? (
                    <div className="flex items-center justify-center h-16 text-xs text-muted-foreground/50 italic">
                      Niciun task
                    </div>
                  ) : (
                    column.tasks.map((task) => {
                      const isCompleted =
                        task.status === 'completed' || task.status === 'cancelled';
                      const dueInfo = formatDueDate(task.due_date);

                      return (
                        <Card
                          key={task.id}
                          className={cn(
                            'group rounded-md overflow-hidden border bg-card hover:border-[#FF4500]/40 transition-colors cursor-pointer',
                            dueInfo.isOverdue && !isCompleted && 'border-destructive/40'
                          )}
                          onClick={() => onViewDetails(task)}
                        >
                          <div className="p-2.5 space-y-1.5">
                            <div className="flex items-start gap-1.5">
                              <span className="font-medium text-sm leading-tight line-clamp-2 flex-1">
                                {task.title}
                              </span>
                              {dueInfo.isOverdue && !isCompleted && (
                                <span title="Task depășit">
                                  <AlertCircle className="h-3.5 w-3.5 text-destructive shrink-0 mt-0.5" />
                                </span>
                              )}
                              <button
                                title="Editează"
                                className="h-6 w-6 shrink-0 rounded-md flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onEdit(task);
                                }}
                              >
                                <Pencil className="h-3 w-3" />
                              </button>
                            </div>
                            <div className="flex items-center gap-1.5 text-xs text-muted-foreground flex-wrap">
                              {task.assigned_profile ? (
                                <span className="truncate max-w-[120px]">
                                  {task.assigned_profile.full_name}
                                </span>
                              ) : (
                                <span className="flex items-center gap-1 text-muted-foreground/50">
                                  <User className="h-3 w-3" /> Neasignat
                                </span>
                              )}
                              <span className="opacity-30">·</span>
                              <span className="flex items-center gap-1">
                                <span
                                  className={cn(
                                    'h-1.5 w-1.5 rounded-full inline-block',
                                    getStatusDot(task.status)
                                  )}
                                />
                                {getStatusLabel(task.status)}
                              </span>
                              {dueInfo.text && (
                                <>
                                  <span className="opacity-30">·</span>
                                  <span
                                    className={cn(
                                      'flex items-center gap-0.5',
                                      dueInfo.isOverdue &&
                                        !isCompleted &&
                                        'text-destructive font-medium'
                                    )}
                                  >
                                    <Calendar className="h-3 w-3" />
                                    {dueInfo.text}
                                  </span>
                                </>
                              )}
                            </div>
                            <span className="text-[11px] text-muted-foreground">
                              {task.priority === 'high'
                                ? 'Ridicată'
                                : task.priority === 'medium'
                                  ? 'Medie'
                                  : 'Scăzută'}
                            </span>
                          </div>
                        </Card>
                      );
                    })
                  )}
                </div>
              </ScrollArea>
            </div>
          );
        })}
      </div>
    </>
  );
}
