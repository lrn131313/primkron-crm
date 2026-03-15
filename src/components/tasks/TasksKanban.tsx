import {
  DndContext,
  type DragEndEvent,
  type DragOverEvent,
  DragOverlay,
  type DragStartEvent,
  PointerSensor,
  pointerWithin,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { format, isPast, isToday, isTomorrow } from 'date-fns';
import { ro } from 'date-fns/locale';
import { AlertCircle, Calendar, Kanban, Pencil, User } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { normalizeTaskStatus, TASK_TYPES, type TaskWithRelations } from '@/hooks/useTasks';
import { cn } from '@/lib/utils';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface TasksKanbanProps {
  tasks: TaskWithRelations[];
  isLoading: boolean;
  onViewDetails: (task: TaskWithRelations) => void;
  onEdit: (task: TaskWithRelations) => void;
  onStatusChange: (taskId: string, newStatus: string) => Promise<void>;
}

interface ColumnDef {
  id: string;
  label: string;
  dotClass: string;
  dropHighlightClass: string;
}

// ---------------------------------------------------------------------------
// Column definitions — minimal, using design system tokens
// ---------------------------------------------------------------------------

const COLUMNS: ColumnDef[] = [
  {
    id: 'pending',
    label: 'În așteptare',
    dotClass: 'bg-muted-foreground',
    dropHighlightClass: 'ring-2 ring-primary/40',
  },
  {
    id: 'completed',
    label: 'Finalizat',
    dotClass: 'bg-green-500',
    dropHighlightClass: 'ring-2 ring-green-400',
  },
  {
    id: 'cancelled',
    label: 'Anulat',
    dotClass: 'bg-red-500',
    dropHighlightClass: 'ring-2 ring-red-400',
  },
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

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

function getTypeLabel(taskType: string | null) {
  return TASK_TYPES.find((t) => t.value === taskType)?.label || null;
}

// ---------------------------------------------------------------------------
// Draggable Task Card
// ---------------------------------------------------------------------------

interface TaskCardProps {
  task: TaskWithRelations;
  onViewDetails: (task: TaskWithRelations) => void;
  onEdit: (task: TaskWithRelations) => void;
  isDragOverlay?: boolean;
}

function SortableTaskCard({ task, onViewDetails, onEdit }: TaskCardProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
    data: { task, status: task.status },
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn('touch-none', isDragging && 'opacity-30')}
      {...attributes}
      {...listeners}
    >
      <TaskCardContent task={task} onViewDetails={onViewDetails} onEdit={onEdit} />
    </div>
  );
}

function TaskCardContent({ task, onViewDetails, onEdit, isDragOverlay }: TaskCardProps) {
  const dueInfo = formatDueDate(task.due_date);
  const isCompleted = task.status === 'completed' || task.status === 'cancelled';
  const typeLabel = getTypeLabel(task.task_type);

  return (
    <Card
      className={cn(
        'group rounded-md overflow-hidden cursor-grab active:cursor-grabbing',
        'border bg-card hover:border-[#FF4500]/40 transition-colors',
        isDragOverlay && 'shadow-md rotate-1 scale-[1.02]',
        dueInfo.isOverdue && !isCompleted && 'border-destructive/40'
      )}
      onClick={() => onViewDetails(task)}
    >
      <div className="p-2.5 space-y-1.5">
        {/* Title + edit + overdue icon */}
        <div className="flex items-start gap-1.5">
          <span className="font-medium text-sm leading-tight line-clamp-2 flex-1">
            {task.title}
          </span>
          {dueInfo.isOverdue && !isCompleted && (
            <span title="Task depășit">
              <AlertCircle className="h-3.5 w-3.5 text-destructive shrink-0 mt-0.5" />
            </span>
          )}
          {!isDragOverlay && (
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
          )}
        </div>

        {/* Meta line: agent · type · due */}
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground flex-wrap">
          {task.assigned_profile ? (
            <span className="truncate max-w-[120px]">{task.assigned_profile.full_name}</span>
          ) : (
            <span className="flex items-center gap-1 text-muted-foreground/50">
              <User className="h-3 w-3" /> Neasignat
            </span>
          )}

          {typeLabel && (
            <>
              <span className="opacity-30">·</span>
              <span>{typeLabel}</span>
            </>
          )}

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

        {/* Priority label */}
        <span className="text-[11px] text-muted-foreground">
          {task.priority === 'high' ? 'Ridicată' : task.priority === 'medium' ? 'Medie' : 'Scăzută'}
        </span>
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Kanban Column
// ---------------------------------------------------------------------------

interface KanbanColumnProps {
  column: ColumnDef;
  tasks: TaskWithRelations[];
  isOver: boolean;
  onViewDetails: (task: TaskWithRelations) => void;
  onEdit: (task: TaskWithRelations) => void;
}

function KanbanColumn({ column, tasks, isOver, onViewDetails, onEdit }: KanbanColumnProps) {
  const { setNodeRef } = useDroppable({
    id: `column-${column.id}`,
    data: { type: 'column', status: column.id },
  });

  const overdueCount = useMemo(() => {
    return tasks.filter((t) => {
      if (!t.due_date) return false;
      return (
        isPast(new Date(t.due_date)) &&
        !isToday(new Date(t.due_date)) &&
        t.status !== 'completed' &&
        t.status !== 'cancelled'
      );
    }).length;
  }, [tasks]);

  return (
    <div
      ref={setNodeRef}
      className={cn(
        'flex flex-col rounded-md border bg-muted/20 dark:bg-muted/5',
        'min-w-[280px] w-full transition-all duration-200',
        isOver && column.dropHighlightClass
      )}
    >
      {/* Column header */}
      <div className="flex items-center justify-between px-3 py-2.5 border-b">
        <div className="flex items-center gap-2">
          <div className={cn('h-2.5 w-2.5 rounded-full', column.dotClass)} />
          <h3 className="font-semibold text-sm">{column.label}</h3>
        </div>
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
            {tasks.length}
          </Badge>
        </div>
      </div>

      {/* Column body */}
      <ScrollArea className="flex-1 max-h-[calc(100vh-300px)]">
        <div className="p-2 space-y-2 min-h-[60px]">
          {tasks.length === 0 && (
            <div className="flex items-center justify-center h-16 text-xs text-muted-foreground/50 italic">
              Niciun task
            </div>
          )}
          {tasks.map((task) => (
            <SortableTaskCard
              key={task.id}
              task={task}
              onViewDetails={onViewDetails}
              onEdit={onEdit}
            />
          ))}
        </div>
      </ScrollArea>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Loading skeleton
// ---------------------------------------------------------------------------

function KanbanSkeleton() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      {COLUMNS.map((col) => (
        <div key={col.id} className="flex flex-col rounded-md border bg-muted/20">
          <div className="flex items-center justify-between px-3 py-2.5 border-b">
            <div className="flex items-center gap-2">
              <div className={cn('h-2.5 w-2.5 rounded-full', col.dotClass)} />
              <Skeleton className="h-4 w-20" />
            </div>
            <Skeleton className="h-5 w-6 rounded-md" />
          </div>
          <div className="p-2 space-y-2">
            {Array.from({ length: col.id === 'pending' ? 3 : 2 }).map((_, i) => (
              <div key={i} className="rounded-md border bg-card p-2.5 space-y-2">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-2 w-16" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main Component
// ---------------------------------------------------------------------------

export function TasksKanban({
  tasks,
  isLoading,
  onViewDetails,
  onEdit,
  onStatusChange,
}: TasksKanbanProps) {
  const [activeTask, setActiveTask] = useState<TaskWithRelations | null>(null);
  const [overColumnId, setOverColumnId] = useState<string | null>(null);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }));

  const tasksByStatus = useMemo(() => {
    const grouped: Record<string, TaskWithRelations[]> = {};
    for (const col of COLUMNS) grouped[col.id] = [];
    for (const task of tasks) {
      const status = normalizeTaskStatus(task.status);
      if (grouped[status]) grouped[status].push(task);
      else grouped.pending.push(task);
    }
    return grouped;
  }, [tasks]);

  const findTaskById = useCallback((id: string) => tasks.find((t) => t.id === id) ?? null, [tasks]);

  const findColumnForItem = useCallback(
    (itemId: string): string | null => {
      if (itemId.startsWith('column-')) return itemId.replace('column-', '');
      const task = findTaskById(itemId);
      return task ? normalizeTaskStatus(task.status) : null;
    },
    [findTaskById]
  );

  const handleDragStart = useCallback(
    (event: DragStartEvent) => setActiveTask(findTaskById(String(event.active.id))),
    [findTaskById]
  );

  const handleDragOver = useCallback(
    (event: DragOverEvent) => {
      if (!event.over) {
        setOverColumnId(null);
        return;
      }
      setOverColumnId(findColumnForItem(String(event.over.id)));
    },
    [findColumnForItem]
  );

  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event;
      setActiveTask(null);
      setOverColumnId(null);
      if (!over) return;
      const taskId = String(active.id);
      const targetColumn = findColumnForItem(String(over.id));
      if (!targetColumn) return;
      const task = findTaskById(taskId);
      if (!task || normalizeTaskStatus(task.status) === targetColumn) return;
      onStatusChange(taskId, targetColumn);
    },
    [findColumnForItem, findTaskById, onStatusChange]
  );

  const handleDragCancel = useCallback(() => {
    setActiveTask(null);
    setOverColumnId(null);
  }, []);

  if (isLoading) return <KanbanSkeleton />;

  if (tasks.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center w-full py-20 text-muted-foreground">
        <Kanban className="h-12 w-12 mb-4 text-muted-foreground/40" />
        <h3 className="font-semibold text-base mb-1">Nu există task-uri</h3>
        <p className="text-sm text-muted-foreground/60">Creează un task nou pentru a începe.</p>
      </div>
    );
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={pointerWithin}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
      onDragCancel={handleDragCancel}
    >
      {/* Mobile: stacked */}
      <div className="flex flex-col gap-4 md:hidden">
        {COLUMNS.map((col) => (
          <KanbanColumn
            key={col.id}
            column={col}
            tasks={tasksByStatus[col.id]}
            isOver={overColumnId === col.id}
            onViewDetails={onViewDetails}
            onEdit={onEdit}
          />
        ))}
      </div>

      {/* Tablet: scroll */}
      <div className="hidden md:block lg:hidden">
        <ScrollArea className="w-full">
          <div className="flex gap-4 pb-4 min-w-max">
            {COLUMNS.map((col) => (
              <KanbanColumn
                key={col.id}
                column={col}
                tasks={tasksByStatus[col.id]}
                isOver={overColumnId === col.id}
                onViewDetails={onViewDetails}
                onEdit={onEdit}
              />
            ))}
          </div>
          <ScrollBar orientation="horizontal" />
        </ScrollArea>
      </div>

      {/* Desktop: grid */}
      <div className="hidden lg:grid lg:grid-cols-3 gap-4">
        {COLUMNS.map((col) => (
          <KanbanColumn
            key={col.id}
            column={col}
            tasks={tasksByStatus[col.id]}
            isOver={overColumnId === col.id}
            onViewDetails={onViewDetails}
            onEdit={onEdit}
          />
        ))}
      </div>

      {/* Drag overlay */}
      <DragOverlay dropAnimation={null}>
        {activeTask && (
          <TaskCardContent
            task={activeTask}
            onViewDetails={() => {}}
            onEdit={() => {}}
            isDragOverlay
          />
        )}
      </DragOverlay>
    </DndContext>
  );
}
