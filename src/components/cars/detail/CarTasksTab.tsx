import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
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
  Calendar,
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
import { formatTaskDueDate } from '@/lib/utils';

interface CarTasksTabProps {
  carId: string;
}

// ── Priority badge config ──────────────────────────
const PRIORITY_STYLES: Record<string, { label: string; className: string; inlineColor: string }> = {
  high: {
    label: 'Urgent',
    className: 'bg-red-50 text-red-600 dark:bg-red-950 dark:text-red-400',
    inlineColor: 'text-red-600 dark:text-red-400',
  },
  medium: {
    label: 'Mediu',
    className: 'bg-amber-50 text-amber-600 dark:bg-amber-950 dark:text-amber-400',
    inlineColor: 'text-amber-600 dark:text-amber-400',
  },
  low: {
    label: 'Scăzut',
    className: 'bg-green-50 text-green-600 dark:bg-green-950 dark:text-green-400',
    inlineColor: 'text-green-600 dark:text-green-400',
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

function formatTaskDate(dateStr: string | null | undefined): string {
  if (!dateStr) return 'Fără termen';
  try {
    return format(new Date(dateStr), 'd MMM yyyy, HH:mm', { locale: ro });
  } catch {
    return 'Fără termen';
  }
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
      label: 'Întârziate',
      labelClass: 'text-destructive',
      borderClass: '',
      tasks: sortTasksMineFirst(overdue, profileId),
    });
  if (todayTasks.length > 0)
    groups.push({
      key: 'today',
      label: 'Astăzi',
      labelClass: 'text-primary',
      borderClass: '',
      tasks: sortTasksMineFirst(todayTasks, profileId),
    });
  if (upcoming.length > 0)
    groups.push({
      key: 'upcoming',
      label: 'Programate',
      labelClass: 'text-muted-foreground',
      borderClass: '',
      tasks: sortTasksMineFirst(upcoming, profileId),
    });
  return groups;
}

// ── Main component ─────────────────────────────────
export function CarTasksTab({ carId }: CarTasksTabProps) {
  const navigate = useNavigate();
  const { profile } = useAuth();

  const {
    tasks: allTasks,
    isLoading,
    addTask,
    updateTask,
    completeTask,
    deleteTask,
  } = useTasks({ status: ['pending', 'completed', 'cancelled'], showCompleted: true });

  const carTasks = useMemo(
    () => allTasks.filter((t) => t.related_car_id === carId),
    [allTasks, carId]
  );

  // Dialog state
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskWithRelations | null>(null);
  const [deletingTaskId, setDeletingTaskId] = useState<string | null>(null);
  const [showCompleted, setShowCompleted] = useState(false);

  // Derived data
  const activeTasks = useMemo(
    () => carTasks.filter((t) => t.status !== 'completed' && t.status !== 'cancelled'),
    [carTasks]
  );
  const completedTasks = useMemo(
    () =>
      carTasks
        .filter((t) => t.status === 'completed' || t.status === 'cancelled')
        .sort(
          (a, b) =>
            new Date(b.updated_at || b.created_at || '').getTime() -
            new Date(a.updated_at || a.created_at || '').getTime()
        ),
    [carTasks]
  );
  const groups = useMemo(
    () => groupTasks(activeTasks, profile?.id || ''),
    [activeTasks, profile?.id]
  );

  // Task form submit (for dialog — add or edit)
  const handleTaskFormSubmit = async (data: Record<string, unknown>) => {
    const assignees = (
      Array.isArray(data.assigned_to) ? data.assigned_to : [data.assigned_to]
    ).filter((x): x is string => typeof x === 'string' && x.length > 0);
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
      related_car_id: carId,
      related_customer_id: (data.related_customer_id as string) || null,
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

  return (
    <>
      <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <ClipboardList className="h-4 w-4 text-primary" />
            Sarcini
          </h3>
          <Button
            variant="outline"
            size="sm"
            className="h-8 text-sm"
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
            <p className="text-sm text-muted-foreground">Nicio sarcină pentru această mașină.</p>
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
                      onClick={() => navigate(`/sarcini/${task.id}`)}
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
                    Istoric ({completedTasks.length})
                  </h4>
                  <div className="flex-1 border-t border-border/40" />
                </button>
                <div
                  className="grid overflow-hidden transition-[grid-template-rows] duration-300 ease-in-out"
                  style={{ gridTemplateRows: showCompleted ? '1fr' : '0fr' }}
                >
                  <div className="min-h-0 overflow-hidden">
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
                            className={`group bg-background rounded-md border border-border/60 p-3 hover:shadow-sm transition-all cursor-pointer ${task.permissions.isViewOnly ? 'opacity-50' : ''}`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              {/* biome-ignore lint/a11y/useKeyWithClickEvents: card click */}
                              {/* biome-ignore lint/a11y/noStaticElementInteractions: card click */}
                              <div
                                className="flex-1 min-w-0"
                                onClick={() => navigate(`/sarcini/${task.id}`)}
                              >
                                <div className="flex items-center gap-2">
                                  {task.status === 'cancelled' ? (
                                    <div className="w-[18px] h-[18px] rounded-full bg-gray-400 flex items-center justify-center flex-shrink-0">
                                      <span className="text-white text-[10px] font-bold leading-none">
                                        ✕
                                      </span>
                                    </div>
                                  ) : (
                                    <div className="w-[18px] h-[18px] rounded-full bg-emerald-500 flex items-center justify-center flex-shrink-0">
                                      <Check className="h-3 w-3 text-white" />
                                    </div>
                                  )}
                                  <span className="text-sm font-medium truncate">{task.title}</span>
                                </div>
                                <div className="flex items-center gap-1.5 mt-1 ml-[26px] flex-wrap text-xs text-muted-foreground">
                                  <span className="flex items-center gap-1">
                                    <Calendar className="h-3 w-3" />
                                    {formatTaskDate(task.due_date)}
                                  </span>
                                  {typeLabel && (
                                    <>
                                      <span className="text-muted-foreground/40">•</span>
                                      <span>{typeLabel}</span>
                                    </>
                                  )}
                                  {agentName && (
                                    <>
                                      <span className="text-muted-foreground/40">•</span>
                                      <span className="text-primary">{agentName}</span>
                                    </>
                                  )}
                                </div>
                              </div>

                              {/* Right: badge + actions */}
                              <div className="flex items-center gap-1">
                                {task.status === 'cancelled' ? (
                                  <Badge
                                    variant="outline"
                                    className="text-xs px-1.5 py-0 pointer-events-none shrink-0 bg-gray-100 text-gray-600 border-gray-200 dark:bg-gray-900 dark:text-gray-400 dark:border-gray-700"
                                  >
                                    Anulat
                                  </Badge>
                                ) : (
                                  <Badge
                                    variant="outline"
                                    className="text-xs px-1.5 py-0 pointer-events-none shrink-0 bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-800"
                                  >
                                    Finalizat
                                  </Badge>
                                )}
                                {!task.permissions.isViewOnly &&
                                  (task.permissions.canEdit || task.permissions.canDelete) && (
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
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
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
        fixedCarId={carId}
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
                  deleteTask.mutate(deletingTaskId, {
                    onSuccess: () => setDeletingTaskId(null),
                  });
                }
              }}
            >
              {deleteTask.isPending ? 'Se șterge...' : 'Șterge'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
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
  const { variant: dueVariant } = formatTaskDueDate(task.due_date);
  const agentName =
    task.task_assignees?.length > 0
      ? formatAssigneeNames(task.task_assignees)
      : task.assigned_profile?.full_name;

  return (
    <div
      className={`group bg-background rounded-md border border-border/60 p-3 hover:border-border hover:shadow-sm transition-all cursor-pointer ${borderClass} ${isViewOnly ? 'opacity-50' : ''}`}
    >
      <div className="flex items-start justify-between gap-2">
        {/* Left: checkbox + title + metadata */}
        {/* biome-ignore lint/a11y/useKeyWithClickEvents: card click area */}
        {/* biome-ignore lint/a11y/noStaticElementInteractions: card click area */}
        <div className="flex-1 min-w-0" onClick={onClick}>
          {/* Row 1: checkbox + title */}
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
            <span className="text-sm font-medium truncate">{task.title}</span>
          </div>

          {/* Row 2: due date · type · agent · priority */}
          <div className="flex items-center gap-1.5 mt-1 ml-[26px] flex-wrap text-xs text-muted-foreground">
            <span
              className={`flex items-center gap-1 ${
                dueVariant === 'overdue'
                  ? 'text-destructive font-medium'
                  : dueVariant === 'today'
                    ? 'text-primary font-medium'
                    : 'font-medium'
              }`}
            >
              <Calendar className="h-3 w-3" />
              {formatTaskDate(task.due_date)}
            </span>
            {typeLabel && (
              <>
                <span className="text-muted-foreground/40">•</span>
                <span>{typeLabel}</span>
              </>
            )}
            {task.priority && task.priority !== 'medium' && (
              <>
                <span className="text-muted-foreground/40">•</span>
                <span className={`font-medium ${priority.inlineColor}`}>{priority.label}</span>
              </>
            )}
            {agentName && (
              <>
                <span className="text-muted-foreground/40">•</span>
                <span className="text-primary">{agentName}</span>
              </>
            )}
          </div>
        </div>

        {/* Right: action buttons */}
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
    </div>
  );
}
