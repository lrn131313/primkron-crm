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

interface DueInfo {
  text: string | null;
  isOverdue: boolean;
}

function getStatusDot(status: string | null): string {
  switch (status) {
    case 'completed':
      return 'bg-green-500';
    case 'cancelled':
      return 'bg-red-500';
    default:
      return 'bg-muted-foreground';
  }
}

function getStatusLabel(status: string | null): string {
  switch (status) {
    case 'completed':
      return 'Finalizat';
    case 'cancelled':
      return 'Anulat';
    default:
      return 'În așteptare';
  }
}

function formatDueDate(dueDate: string | null): DueInfo {
  if (!dueDate) return { text: null, isOverdue: false };
  const date = new Date(dueDate);
  const overdue = isPast(date) && !isToday(date);
  let text: string;
  if (isToday(date)) text = 'Azi';
  else if (isTomorrow(date)) text = 'Mâine';
  else text = format(date, 'd MMM', { locale: ro });
  return { text, isOverdue: overdue };
}

function priorityLabel(priority: string | null): string {
  if (priority === 'high') return 'Ridicată';
  if (priority === 'medium') return 'Medie';
  return 'Scăzută';
}

function isActiveOverdue(task: TaskWithRelations): boolean {
  if (!task.due_date) return false;
  if (task.status === 'completed' || task.status === 'cancelled') return false;
  const date = new Date(task.due_date);
  return isPast(date) && !isToday(date);
}

export function TasksTypeBoard({ tasks, isLoading, onViewDetails, onEdit }: TasksTypeBoardProps) {
  const columns = useMemo(
    () =>
      TASK_TYPES.map((type) => ({
        ...type,
        tasks: tasks.filter((t) => (t.task_type || 'other') === type.value),
      })),
    [tasks]
  );

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
        {Array.from({ length: 5 }).map((_, i) => (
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
    // Single responsive grid: 1 column on mobile, 2 on tablet, 5 on desktop.
    // The previous file rendered three nearly-identical card trees per
    // breakpoint; the only thing that varied was the wrapper's grid class.
    <div className="grid gap-4 grid-cols-1 md:grid-cols-2 lg:grid-cols-5">
      {columns.map((column) => (
        <BoardColumn
          key={column.value}
          column={column}
          onViewDetails={onViewDetails}
          onEdit={onEdit}
        />
      ))}
    </div>
  );
}

interface BoardColumnProps {
  column: { value: string; label: string; tasks: TaskWithRelations[] };
  onViewDetails: (task: TaskWithRelations) => void;
  onEdit: (task: TaskWithRelations) => void;
}

function BoardColumn({ column, onViewDetails, onEdit }: BoardColumnProps) {
  const overdueCount = column.tasks.filter(isActiveOverdue).length;

  return (
    <div className="flex flex-col rounded-md border bg-muted/20 dark:bg-muted/5">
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
      {/* The mobile breakpoint flows freely; tablet/desktop scroll inside the
          column. ScrollArea on every breakpoint adds a redundant overflow
          context on mobile, but it does no harm and keeps one tree. */}
      <ScrollArea className="flex-1 max-h-[calc(100vh-300px)]">
        <div className="p-2 space-y-2 min-h-[60px]">
          {column.tasks.length === 0 ? (
            <div className="flex items-center justify-center h-16 text-xs text-muted-foreground/50 italic">
              Niciun task
            </div>
          ) : (
            column.tasks.map((task) => (
              <BoardCard key={task.id} task={task} onViewDetails={onViewDetails} onEdit={onEdit} />
            ))
          )}
        </div>
      </ScrollArea>
    </div>
  );
}

interface BoardCardProps {
  task: TaskWithRelations;
  onViewDetails: (task: TaskWithRelations) => void;
  onEdit: (task: TaskWithRelations) => void;
}

function BoardCard({ task, onViewDetails, onEdit }: BoardCardProps) {
  const isCompleted = task.status === 'completed' || task.status === 'cancelled';
  const dueInfo = formatDueDate(task.due_date);

  return (
    <Card
      className="group rounded-md overflow-hidden border bg-card hover:border-[#FF4500]/40 transition-colors cursor-pointer"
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
            type="button"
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
            <span className="truncate max-w-[120px]">{task.assigned_profile.full_name}</span>
          ) : (
            <span className="flex items-center gap-1 text-muted-foreground/50">
              <User className="h-3 w-3" /> Neasignat
            </span>
          )}
          <span className="opacity-30">·</span>
          <span className="flex items-center gap-1">
            <span
              className={cn('h-1.5 w-1.5 rounded-full inline-block', getStatusDot(task.status))}
            />
            {getStatusLabel(task.status)}
          </span>
          {dueInfo.text && (
            <>
              <span className="opacity-30">·</span>
              <span
                className={cn(
                  'flex items-center gap-0.5',
                  dueInfo.isOverdue && !isCompleted && 'text-destructive font-medium'
                )}
              >
                <Calendar className="h-3 w-3" />
                {dueInfo.text}
              </span>
            </>
          )}
        </div>
        <span className="text-[11px] text-muted-foreground">{priorityLabel(task.priority)}</span>
      </div>
    </Card>
  );
}
