import { useState, useMemo } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  ClipboardList,
  Plus,
  Pencil,
  Trash2,
  ChevronRight,
  ChevronDown,
  Check,
  Loader2,
} from 'lucide-react';
import { useTasks, TASK_TYPES, formatAssigneeNames } from '@/hooks/useTasks';
import type { TaskWithRelations } from '@/hooks/useTasks';
import { useAuth } from '@/hooks/useAuth';
import { TaskFormDialog } from '@/components/tasks/TaskFormDialog';
import { TaskViewDialog } from '@/components/tasks/TaskViewDialog';
import { formatTaskDueDate, formatRelativeDate } from '@/lib/utils';

interface TasksTabProps {
  customerId: string;
  enabled: boolean;
}

// ── Priority badge config ──────────────────────────
const PRIORITY_STYLES: Record<string, { label: string; className: string }> = {
  high: {
    label: 'Urgent',
    className: 'bg-red-50 text-red-600 dark:bg-red-950 dark:text-red-400',
  },
  medium: {
    label: 'Mediu',
    className: 'bg-amber-50 text-amber-600 dark:bg-amber-950 dark:text-amber-400',
  },
  low: {
    label: 'Scăzut',
    className: 'bg-green-50 text-green-600 dark:bg-green-950 dark:text-green-400',
  },
};

// ── Group tasks by temporal proximity ──────────────
interface TaskGroup {
  key: string;
  label: string;
  labelClass: string;
  borderClass: string;
  tasks: TaskWithRelations[];
}

const PRIORITY_ORDER: Record<string, number> = { high: 0, medium: 1, low: 2 };

/** Sort: my tasks first, then by priority (high → low) */
function sortTasksMineFirst(tasks: TaskWithRelations[], profileId: string): TaskWithRelations[] {
  return [...tasks].sort((a, b) => {
    const aIsMine = a.task_assignees?.some((x) => x.user_id === profileId) ? 0 : 1;
    const bIsMine = b.task_assignees?.some((x) => x.user_id === profileId) ? 0 : 1;
    if (aIsMine !== bIsMine) return aIsMine - bIsMine;
    return (
      (PRIORITY_ORDER[a.priority || 'medium'] ?? 1) - (PRIORITY_ORDER[b.priority || 'medium'] ?? 1)
    );
  });
}

function groupTasks(tasks: TaskWithRelations[], profileId: string): TaskGroup[] {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  const overdue: TaskWithRelations[] = [];
  const todayTasks: TaskWithRelations[] = [];
  const upcoming: TaskWithRelations[] = [];

  for (const task of tasks) {
    if (task.status === 'completed' || task.status === 'cancelled') continue;
    if (!task.due_date) {
      upcoming.push(task);
      continue;
    }
    const dueDay = new Date(task.due_date);
    dueDay.setHours(0, 0, 0, 0);
    if (dueDay < today) overdue.push(task);
    else if (dueDay.getTime() === today.getTime()) todayTasks.push(task);
    else upcoming.push(task);
  }

  const groups: TaskGroup[] = [];
  if (overdue.length > 0)
    groups.push({
      key: 'overdue',
      label: `Întârziate (${overdue.length})`,
      labelClass: 'text-destructive',
      borderClass: '',
      tasks: sortTasksMineFirst(overdue, profileId),
    });
  if (todayTasks.length > 0)
    groups.push({
      key: 'today',
      label: `Astăzi (${todayTasks.length})`,
      labelClass: 'text-primary',
      borderClass: '',
      tasks: sortTasksMineFirst(todayTasks, profileId),
    });
  if (upcoming.length > 0)
    groups.push({
      key: 'upcoming',
      label: `Programate (${upcoming.length})`,
      labelClass: 'text-muted-foreground',
      borderClass: '',
      tasks: sortTasksMineFirst(upcoming, profileId),
    });
  return groups;
}

// ── Main component ─────────────────────────────────
export function TasksTab({ customerId, enabled }: TasksTabProps) {
  const { profile } = useAuth();

  const {
    tasks: customerTasks,
    isLoading,
    addTask,
    updateTask,
    completeTask,
    deleteTask,
  } = useTasks({ customerId, status: ['pending', 'completed', 'cancelled'], showCompleted: true });

  // Dialog state
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskWithRelations | null>(null);
  const [viewTask, setViewTask] = useState<TaskWithRelations | null>(null);
  const [deletingTaskId, setDeletingTaskId] = useState<string | null>(null);
  const [showCompleted, setShowCompleted] = useState(false);

  // Derived data
  const activeTasks = useMemo(
    () => customerTasks.filter((t) => t.status !== 'completed' && t.status !== 'cancelled'),
    [customerTasks]
  );
  const completedTasks = useMemo(
    () =>
      customerTasks
        .filter((t) => t.status === 'completed' || t.status === 'cancelled')
        .sort(
          (a, b) =>
            new Date(b.updated_at || b.created_at || '').getTime() -
            new Date(a.updated_at || a.created_at || '').getTime()
        ),
    [customerTasks]
  );
  const groups = useMemo(
    () => groupTasks(activeTasks, profile?.id || ''),
    [activeTasks, profile?.id]
  );

  // Task form submit (for dialog — add or edit)
  const handleTaskFormSubmit = async (data: Record<string, unknown>) => {
    const assignees = Array.isArray(data.assigned_to) ? data.assigned_to : [data.assigned_to];
    const taskData = {
      title: data.title as string,
      description: (data.description as string) || null,
      task_type: data.task_type as string,
      priority: data.priority as string,
      status: (data.status as string) || 'pending',
      due_date:
        data.due_date instanceof Date
          ? data.due_date.toISOString()
          : (data.due_date as string | null),
      related_customer_id: customerId,
      related_car_id: (data.related_car_id as string) || null,
      recurrence_type: (data.recurrence_type as string) || 'none',
      recurrence_interval: (data.recurrence_interval as number) || 1,
      recurrence_end_date:
        data.recurrence_end_date instanceof Date ? data.recurrence_end_date.toISOString() : null,
    };

    if (editingTask) {
      updateTask.mutate(
        { id: editingTask.id, ...taskData, assignee_ids: assignees as string[] },
        {
          onSuccess: () => {
            setIsFormOpen(false);
            setEditingTask(null);
          },
        }
      );
    } else {
      await addTask.mutateAsync({ ...taskData, assignee_ids: assignees as string[] });
      setIsFormOpen(false);
    }
  };

  if (!enabled) return null;

  return (
    <div className="px-4 pb-4">
      <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <ClipboardList className="h-4 w-4 text-primary" />
            Sarcini
            {activeTasks.length > 0 && (
              <span className="min-w-[18px] h-[18px] flex items-center justify-center rounded-full bg-primary text-primary-foreground text-[11px] font-medium px-1.5">
                {activeTasks.length}
              </span>
            )}
          </h3>
          <Button
            variant="outline"
            size="xs"
            onClick={() => {
              setEditingTask(null);
              setIsFormOpen(true);
            }}
          >
            <Plus className="h-3.5 w-3.5 mr-1" />
            Adaugă sarcină
          </Button>
        </div>

        {/* Active tasks feed */}
        {isLoading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        ) : activeTasks.length === 0 && completedTasks.length === 0 ? (
          <div className="text-center py-8">
            <p className="text-sm text-muted-foreground">Nicio sarcină pentru acest client.</p>
            <p className="text-xs text-muted-foreground mt-1">
              Adaugă prima sarcină folosind câmpul de mai sus.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {groups.map((group) => (
              <div key={group.key}>
                <div className="flex items-center gap-2 mb-2">
                  <h4 className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                    {group.label}
                  </h4>
                  <div className="flex-1 border-t border-border/40" />
                </div>
                <div className="space-y-2">
                  {group.tasks.map((task) => (
                    <TaskCard
                      key={task.id}
                      task={task}
                      borderClass={group.borderClass}
                      onComplete={() => completeTask.mutate(task.id)}
                      onEdit={() => {
                        setEditingTask(task);
                        setIsFormOpen(true);
                      }}
                      onDelete={() => setDeletingTaskId(task.id)}
                      onClick={() => setViewTask(task)}
                      isCompleting={completeTask.isPending}
                      canEdit={task.permissions.canEdit}
                      canComplete={task.permissions.canComplete}
                      canDelete={task.permissions.canDelete}
                      isViewOnly={task.permissions.isViewOnly}
                    />
                  ))}
                </div>
              </div>
            ))}

            {/* Completed section */}
            {completedTasks.length > 0 && (
              <div className="mt-4">
                <button
                  type="button"
                  className="flex items-center gap-2 w-full"
                  onClick={() => setShowCompleted((v) => !v)}
                >
                  {showCompleted ? (
                    <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />
                  )}
                  <h4 className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                    Finalizate ({completedTasks.length})
                  </h4>
                  <div className="flex-1 border-t border-border/40" />
                </button>
                {showCompleted && (
                  <div className="space-y-3 mt-3">
                    {completedTasks.map((task) => {
                      const priority =
                        PRIORITY_STYLES[task.priority || 'medium'] || PRIORITY_STYLES.medium;
                      const typeLabel = TASK_TYPES.find((t) => t.value === task.task_type)?.label;
                      const agentName =
                        task.task_assignees?.length > 0
                          ? formatAssigneeNames(task.task_assignees)
                          : task.assigned_profile?.full_name;
                      return (
                        <div
                          key={task.id}
                          className="group bg-background rounded-md border border-border/60 p-3 hover:shadow-sm transition-all cursor-pointer"
                          onClick={() => setViewTask(task)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') setViewTask(task);
                          }}
                          role="button"
                          tabIndex={0}
                        >
                          <div className="flex items-center gap-2">
                            <div className="w-[18px] h-[18px] rounded-full bg-green-500 flex items-center justify-center flex-shrink-0">
                              <Check className="h-3 w-3 text-white" />
                            </div>
                            <span className="flex-1 text-sm font-medium truncate">
                              {task.title}
                            </span>
                            <Badge
                              variant="outline"
                              className="text-xs px-1.5 py-0 pointer-events-none bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-800"
                            >
                              Finalizat
                            </Badge>
                            {(task.permissions.canEdit || task.permissions.canDelete) && (
                              <div className="flex gap-0.5 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                                {task.permissions.canEdit && (
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-7 w-7"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setEditingTask(task);
                                      setIsFormOpen(true);
                                    }}
                                    aria-label="Editează"
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                  </Button>
                                )}
                                {task.permissions.canDelete && (
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-7 w-7 text-destructive hover:text-destructive"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setDeletingTaskId(task.id);
                                    }}
                                    aria-label="Șterge"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </Button>
                                )}
                              </div>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 mt-1 ml-[28px] text-xs text-muted-foreground">
                            <span>{formatRelativeDate(task.completed_at || task.updated_at)}</span>
                            {typeLabel && (
                              <>
                                <span className="text-muted-foreground/40">•</span>
                                <span>{typeLabel}</span>
                              </>
                            )}
                            {agentName && (
                              <>
                                <span className="text-muted-foreground/40">•</span>
                                <span>{agentName}</span>
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Dialogs */}
      <TaskFormDialog
        open={isFormOpen}
        onOpenChange={(open) => {
          setIsFormOpen(open);
          if (!open) setEditingTask(null);
        }}
        task={editingTask}
        onSubmit={handleTaskFormSubmit}
        isSubmitting={addTask.isPending || updateTask.isPending}
        fixedCustomerId={customerId}
      />

      <TaskViewDialog
        open={!!viewTask}
        onOpenChange={(open) => {
          if (!open) setViewTask(null);
        }}
        task={viewTask}
      />

      <AlertDialog
        open={!!deletingTaskId}
        onOpenChange={(open) => {
          if (!open) setDeletingTaskId(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Șterge sarcina</AlertDialogTitle>
            <AlertDialogDescription>
              Sigur doriți să ștergeți această sarcină? Acțiunea este ireversibilă.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Anulează</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (deletingTaskId) {
                  deleteTask.mutate(deletingTaskId);
                  setDeletingTaskId(null);
                }
              }}
            >
              Șterge
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

// ── TaskCard sub-component ─────────────────────────
function TaskCard({
  task,
  borderClass,
  onComplete,
  onEdit,
  onDelete,
  onClick,
  isCompleting,
  canEdit,
  canComplete,
  canDelete,
  isViewOnly,
}: {
  task: TaskWithRelations;
  borderClass: string;
  onComplete: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onClick: () => void;
  isCompleting: boolean;
  canEdit: boolean;
  canComplete: boolean;
  canDelete: boolean;
  isViewOnly: boolean;
}) {
  const priority = PRIORITY_STYLES[task.priority || 'medium'] || PRIORITY_STYLES.medium;
  const typeLabel = TASK_TYPES.find((t) => t.value === task.task_type)?.label;
  const { label: dueLabel, variant: dueVariant } = formatTaskDueDate(task.due_date);
  const agentName =
    task.task_assignees?.length > 0
      ? formatAssigneeNames(task.task_assignees)
      : task.assigned_profile?.full_name;

  return (
    <div
      className={`group bg-background rounded-md border border-border/60 p-3 hover:border-border hover:shadow-sm transition-all cursor-pointer ${borderClass} ${isViewOnly ? 'opacity-50' : ''}`}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === 'Enter') onClick();
      }}
      role="button"
      tabIndex={0}
    >
      {/* Line 1: checkbox + title + priority + actions */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          className="w-[18px] h-[18px] rounded-full border-2 border-muted-foreground/40 hover:border-primary hover:bg-primary/10 transition-colors flex-shrink-0"
          onClick={(e) => {
            e.stopPropagation();
            if (canComplete) onComplete();
          }}
          disabled={isCompleting || !canComplete}
          aria-label="Finalizează sarcina"
        />
        <span className="flex-1 text-sm font-medium truncate">{task.title}</span>
        <span
          className={`text-xs font-medium px-2 py-0.5 rounded-md shrink-0 ${priority.className}`}
        >
          {priority.label}
        </span>
        {!isViewOnly && (canEdit || canDelete) && (
          <div className="flex gap-0.5 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
            {canEdit && (
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                onClick={(e) => {
                  e.stopPropagation();
                  onEdit();
                }}
                aria-label="Editează"
              >
                <Pencil className="h-3.5 w-3.5" />
              </Button>
            )}
            {canDelete && (
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 text-destructive hover:text-destructive"
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete();
                }}
                aria-label="Șterge"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Line 2: due date · type · agent */}
      <div className="flex items-center gap-1.5 mt-1 ml-[28px] text-xs">
        <span
          className={
            dueVariant === 'overdue'
              ? 'text-destructive font-medium'
              : dueVariant === 'today'
                ? 'text-primary font-medium'
                : 'text-muted-foreground font-medium'
          }
        >
          {dueLabel}
        </span>
        {typeLabel && (
          <>
            <span className="text-muted-foreground/40">•</span>
            <span className="text-muted-foreground">{typeLabel}</span>
          </>
        )}
        {agentName && (
          <>
            <span className="text-muted-foreground/40">•</span>
            <span className="text-muted-foreground">{agentName}</span>
          </>
        )}
      </div>
    </div>
  );
}
