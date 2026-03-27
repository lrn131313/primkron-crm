# Sarcini Tab Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Extract and redesign the Sarcini tab on CustomerDetailsPage into a standalone TasksTab component with inline quick-add, grouped feed (overdue/today/upcoming), hover actions, and collapsed completed section.

**Architecture:** Single new component `TasksTab.tsx` replaces ~300 lines of inline code. Reuses existing `useTasks` hook, `TaskFormDialog`, and `TaskViewDialog`. Adds a `formatTaskDueDate` helper to `utils.ts` for task-specific relative dates. New component follows NotesTab patterns (props, lazy loading, hover actions).

**Tech Stack:** React 18, TailwindCSS, shadcn/ui, TanStack Query, lucide-react, date-fns

---

### File Map

| Action | File | Responsibility |
|--------|------|---------------|
| CREATE | `src/components/customers/TasksTab.tsx` | Extracted tasks tab component (~280 lines) |
| MODIFY | `src/pages/customers/CustomerDetailsPage.tsx` | Replace inline tasks code with `<TasksTab>`, remove task-related state |
| MODIFY | `src/lib/utils.ts` | Add `formatTaskDueDate()` helper |

---

### Task 1: Add `formatTaskDueDate` helper

**Files:**
- Modify: `src/lib/utils.ts`

- [ ] **Step 1: Add the helper function after `formatRelativeDate`**

Add this function at the end of `src/lib/utils.ts`, after the existing `formatRelativeDate`:

```typescript
/**
 * Format a task due date as a relative label for the tasks feed.
 * Overdue: "Ieri" / "Întârziat cu N zile" (red)
 * Today: "Astăzi" (blue)
 * Tomorrow: "Mâine"
 * Within 7 days: day name ("Luni", "Marți"...)
 * Later: "dd MMM" ("28 Mar")
 * No date: "Fără termen"
 */
export function formatTaskDueDate(dateStr: string | null | undefined): {
  label: string;
  variant: 'overdue' | 'today' | 'default';
} {
  if (!dateStr) return { label: 'Fără termen', variant: 'default' };
  try {
    const date = typeof dateStr === 'string' ? parseISO(dateStr) : dateStr;
    if (!isValid(date)) return { label: 'Fără termen', variant: 'default' };

    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const dueDay = new Date(
      (date as Date).getFullYear(),
      (date as Date).getMonth(),
      (date as Date).getDate()
    );
    const diffDays = Math.round(
      (dueDay.getTime() - today.getTime()) / 86400000
    );

    if (diffDays < -1)
      return {
        label: `Întârziat cu ${Math.abs(diffDays)} zile`,
        variant: 'overdue',
      };
    if (diffDays === -1) return { label: 'Ieri', variant: 'overdue' };
    if (diffDays === 0) return { label: 'Astăzi', variant: 'today' };
    if (diffDays === 1) return { label: 'Mâine', variant: 'default' };
    if (diffDays <= 7)
      return {
        label: format(date as Date, 'EEEE', { locale: ro }),
        variant: 'default',
      };
    return {
      label: format(date as Date, 'd MMM', { locale: ro }),
      variant: 'default',
    };
  } catch {
    return { label: 'Fără termen', variant: 'default' };
  }
}
```

- [ ] **Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: zero errors

- [ ] **Step 3: Commit**

```bash
git add src/lib/utils.ts
git commit -m "feat: add formatTaskDueDate helper for tasks feed"
```

---

### Task 2: Create `TasksTab.tsx` component

**Files:**
- Create: `src/components/customers/TasksTab.tsx`

- [ ] **Step 1: Create the component file**

Create `src/components/customers/TasksTab.tsx` with this content:

```tsx
import { useState, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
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
import { useTasks, TASK_TYPES } from '@/hooks/useTasks';
import type { TaskWithRelations } from '@/hooks/useTasks';
import { TaskFormDialog } from '@/components/tasks/TaskFormDialog';
import { TaskViewDialog } from '@/components/tasks/TaskViewDialog';
import { useAuth } from '@/hooks/useAuth';
import { useAgents } from '@/hooks/useAgents';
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
    className:
      'bg-amber-50 text-amber-600 dark:bg-amber-950 dark:text-amber-400',
  },
  low: {
    label: 'Scăzut',
    className:
      'bg-green-50 text-green-600 dark:bg-green-950 dark:text-green-400',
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

function groupTasks(tasks: TaskWithRelations[]): TaskGroup[] {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);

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
      borderClass: 'border-l-[3px] border-l-destructive',
      tasks: overdue,
    });
  if (todayTasks.length > 0)
    groups.push({
      key: 'today',
      label: `Astăzi (${todayTasks.length})`,
      labelClass: 'text-primary',
      borderClass: 'border-l-[3px] border-l-primary',
      tasks: todayTasks,
    });
  if (upcoming.length > 0)
    groups.push({
      key: 'upcoming',
      label: `Programate (${upcoming.length})`,
      labelClass: 'text-muted-foreground',
      borderClass: '',
      tasks: upcoming,
    });
  return groups;
}

// ── Main component ─────────────────────────────────
export function TasksTab({ customerId, enabled }: TasksTabProps) {
  const { profile } = useAuth();
  const { agents = [] } = useAgents();
  const {
    tasks: customerTasks,
    isLoading,
    addTask,
    completeTask,
    deleteTask,
  } = useTasks({ customerId });

  // Quick-add state
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickTitle, setQuickTitle] = useState('');
  const [quickPriority, setQuickPriority] = useState('medium');
  const [quickDueDate, setQuickDueDate] = useState(
    () => new Date().toISOString().split('T')[0]
  );
  const [quickAssignee, setQuickAssignee] = useState(
    () => profile?.id || ''
  );

  // Dialog state
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskWithRelations | null>(
    null
  );
  const [viewTask, setViewTask] = useState<TaskWithRelations | null>(null);
  const [deletingTaskId, setDeletingTaskId] = useState<string | null>(null);
  const [showCompleted, setShowCompleted] = useState(false);

  // Derived data
  const activeTasks = useMemo(
    () =>
      customerTasks.filter(
        (t) => t.status !== 'completed' && t.status !== 'cancelled'
      ),
    [customerTasks]
  );
  const completedTasks = useMemo(
    () =>
      customerTasks
        .filter(
          (t) => t.status === 'completed' || t.status === 'cancelled'
        )
        .sort(
          (a, b) =>
            new Date(b.updated_at || b.created_at || '').getTime() -
            new Date(a.updated_at || a.created_at || '').getTime()
        ),
    [customerTasks]
  );
  const groups = useMemo(() => groupTasks(activeTasks), [activeTasks]);

  // Quick-add submit
  const handleQuickAdd = () => {
    const title = quickTitle.trim();
    if (!title) return;
    addTask.mutate(
      {
        title,
        priority: quickPriority,
        due_date: quickDueDate || null,
        assigned_to: quickAssignee || profile?.id || '',
        related_customer_id: customerId,
        status: 'pending',
      },
      {
        onSuccess: () => {
          setQuickTitle('');
          setQuickAddOpen(false);
        },
      }
    );
  };

  // Task form submit (for dialog)
  const handleTaskFormSubmit = (data: Record<string, unknown>) => {
    if (editingTask) {
      // Update via useTasks — not inlined here, TaskFormDialog handles it
    } else {
      addTask.mutate(
        { ...(data as Parameters<typeof addTask.mutate>[0]), related_customer_id: customerId },
        { onSuccess: () => setIsFormOpen(false) }
      );
    }
  };

  if (!enabled) return null;

  return (
    <div className="px-4 pt-5 pb-4">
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
            Sarcină completă
          </Button>
        </div>

        {/* Inline quick-add */}
        {!quickAddOpen ? (
          <button
            type="button"
            className="w-full flex items-center gap-3 rounded-md border border-border/60 px-3 h-10 text-sm text-muted-foreground hover:border-border hover:bg-muted/30 transition-all mb-5"
            onClick={() => setQuickAddOpen(true)}
          >
            <Plus className="h-4 w-4" />
            Adaugă sarcină rapidă...
          </button>
        ) : (
          <div className="space-y-3 mb-5 rounded-md border border-border/60 p-3 bg-background">
            <Input
              autoFocus
              placeholder="Titlu sarcină..."
              value={quickTitle}
              onChange={(e) => setQuickTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && quickTitle.trim()) handleQuickAdd();
                if (e.key === 'Escape') setQuickAddOpen(false);
              }}
              className="h-9"
            />
            <div className="flex flex-wrap gap-2">
              <Select value={quickPriority} onValueChange={setQuickPriority}>
                <SelectTrigger className="h-8 w-[120px] text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="low">Scăzut</SelectItem>
                  <SelectItem value="medium">Mediu</SelectItem>
                  <SelectItem value="high">Urgent</SelectItem>
                </SelectContent>
              </Select>
              <Input
                type="date"
                value={quickDueDate}
                onChange={(e) => setQuickDueDate(e.target.value)}
                className="h-8 w-[150px] text-xs"
              />
              <Select value={quickAssignee} onValueChange={setQuickAssignee}>
                <SelectTrigger className="h-8 w-[150px] text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {agents.map((a) => (
                    <SelectItem key={a.id} value={a.id}>
                      {a.full_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center justify-end gap-2">
              <Button
                variant="ghost"
                size="xs"
                onClick={() => setQuickAddOpen(false)}
              >
                Anulează
              </Button>
              <Button
                size="xs"
                onClick={handleQuickAdd}
                disabled={!quickTitle.trim() || addTask.isPending}
              >
                {addTask.isPending && (
                  <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />
                )}
                Salvează
              </Button>
            </div>
          </div>
        )}

        {/* Active tasks feed */}
        {isLoading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        ) : activeTasks.length === 0 && completedTasks.length === 0 ? (
          <div className="text-center py-8">
            <p className="text-sm text-muted-foreground">
              Nicio sarcină pentru acest client.
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              Adaugă prima sarcină folosind câmpul de mai sus.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {groups.map((group) => (
              <div key={group.key}>
                <div
                  className={`text-[11px] font-semibold uppercase tracking-wider mb-2 pl-1 ${group.labelClass}`}
                >
                  {group.label}
                </div>
                <div className="space-y-3">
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
                    />
                  ))}
                </div>
              </div>
            ))}

            {/* Completed section */}
            {completedTasks.length > 0 && (
              <div className="border-t border-border/60 pt-3 mt-4">
                <button
                  type="button"
                  className="flex items-center gap-2 text-xs text-muted-foreground font-medium hover:text-foreground transition-colors"
                  onClick={() => setShowCompleted((v) => !v)}
                >
                  {showCompleted ? (
                    <ChevronDown className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5" />
                  )}
                  Finalizate
                  <span className="bg-muted px-1.5 py-0.5 rounded-full text-[11px]">
                    {completedTasks.length}
                  </span>
                </button>
                {showCompleted && (
                  <div className="space-y-2 mt-3">
                    {completedTasks.map((task) => (
                      <div
                        key={task.id}
                        className="flex items-center gap-3 rounded-md border border-border/40 bg-muted/20 p-2.5 opacity-60 hover:opacity-80 transition-all cursor-pointer"
                        onClick={() => setViewTask(task)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') setViewTask(task);
                        }}
                        role="button"
                        tabIndex={0}
                      >
                        <div className="w-[18px] h-[18px] rounded-full bg-green-500 flex items-center justify-center flex-shrink-0">
                          <Check className="h-3 w-3 text-white" />
                        </div>
                        <span className="text-sm line-through text-muted-foreground flex-1 truncate">
                          {task.title}
                        </span>
                        <span className="text-[11px] text-muted-foreground shrink-0">
                          {formatRelativeDate(
                            task.completed_at || task.updated_at
                          )}
                        </span>
                      </div>
                    ))}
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
        isSubmitting={addTask.isPending}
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
              Sigur doriți să ștergeți această sarcină? Acțiunea este
              ireversibilă.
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
}: {
  task: TaskWithRelations;
  borderClass: string;
  onComplete: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onClick: () => void;
  isCompleting: boolean;
}) {
  const priority = PRIORITY_STYLES[task.priority || 'medium'] || PRIORITY_STYLES.medium;
  const typeLabel = TASK_TYPES.find((t) => t.value === task.task_type)?.label;
  const { label: dueLabel, variant: dueVariant } = formatTaskDueDate(
    task.due_date
  );
  const agentName = task.assigned_profile?.full_name;

  return (
    <div
      className={`group bg-background rounded-md border border-border/60 p-3 hover:border-border hover:shadow-sm transition-all cursor-pointer ${borderClass}`}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === 'Enter') onClick();
      }}
      role="button"
      tabIndex={0}
    >
      {/* Line 1: checkbox + title + priority + actions */}
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          className="w-[18px] h-[18px] rounded-full border-2 border-muted-foreground/40 hover:border-primary hover:bg-primary/10 transition-colors flex-shrink-0"
          onClick={(e) => {
            e.stopPropagation();
            onComplete();
          }}
          disabled={isCompleting}
          aria-label="Finalizează sarcina"
        />
        <span className="flex-1 text-sm font-medium truncate">
          {task.title}
        </span>
        <span
          className={`text-[11px] font-medium px-2 py-0.5 rounded-md shrink-0 ${priority.className}`}
        >
          {priority.label}
        </span>
        <div className="flex gap-0.5 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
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
        </div>
      </div>

      {/* Line 2: due date · type · agent */}
      <div className="flex items-center gap-1.5 mt-1.5 ml-[28px] text-[11px]">
        <span
          className={
            dueVariant === 'overdue'
              ? 'text-destructive font-medium'
              : dueVariant === 'today'
                ? 'text-primary font-medium'
                : 'text-muted-foreground'
          }
        >
          {dueLabel}
        </span>
        {typeLabel && (
          <>
            <span className="text-muted-foreground/50">·</span>
            <span className="text-muted-foreground">{typeLabel}</span>
          </>
        )}
        {agentName && (
          <>
            <span className="text-muted-foreground/50">·</span>
            <span className="text-muted-foreground">{agentName}</span>
          </>
        )}
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: zero errors (may have issues with `useAgents` import — check if hook exists, adjust import if needed)

- [ ] **Step 3: Commit**

```bash
git add src/components/customers/TasksTab.tsx
git commit -m "feat: create TasksTab component with inline quick-add, grouped feed, hover actions"
```

---

### Task 3: Replace inline tasks code in CustomerDetailsPage

**Files:**
- Modify: `src/pages/customers/CustomerDetailsPage.tsx`

- [ ] **Step 1: Add TasksTab import**

Add at the top with other customer component imports:

```typescript
import { TasksTab } from '@/components/customers/TasksTab';
```

- [ ] **Step 2: Replace the tasks TabsContent**

Find the `<TabsContent value="tasks">` block (lines ~2595-2912) and replace the entire block with:

```tsx
<TabsContent
  value="tasks"
  className="flex-1 min-h-0 data-[state=inactive]:hidden"
>
  <TasksTab customerId={id!} enabled={activeTab === 'tasks'} />
</TabsContent>
```

- [ ] **Step 3: Remove unused task-related state variables**

Remove these state declarations that are no longer needed (they were only used by the inline tasks tab):

```typescript
// REMOVE these lines:
const [selectedTaskIds, setSelectedTaskIds] = useState<Set<string>>(new Set());
const [isTaskFormOpen, setIsTaskFormOpen] = useState(false);
const [editingTask, setEditingTask] = useState<TaskWithRelations | null>(null);
const [viewTask, setViewTask] = useState<TaskWithRelations | null>(null);
```

Also remove the `handleEditTask`, `handleDeleteTask`, `handleTaskFormSubmit` functions that were only used for the inline tasks tab. Keep any that are used by other parts of the page (check for references first).

Remove the `TaskFormDialog` and `TaskViewDialog` JSX that was rendered outside the TabsContent (at the bottom of the page) for the tasks tab — these are now inside TasksTab.

- [ ] **Step 4: Clean up unused imports**

Remove imports that are no longer used after the extraction. Check for:
- `TASK_PRIORITIES`, `TASK_TYPES` — if only used in tasks tab
- `CheckCircle2`, `Eye`, `Tag` — if only used in tasks tab
- `Checkbox` — if only used in tasks tab
- Any other task-specific imports

Use `npx tsc --noEmit` to catch unused variables.

- [ ] **Step 5: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: zero errors

- [ ] **Step 6: Commit**

```bash
git add src/pages/customers/CustomerDetailsPage.tsx
git commit -m "refactor: replace inline tasks tab with TasksTab component"
```

---

### Task 4: Browser verification and fixes

- [ ] **Step 1: Navigate to a customer detail page and click the Sarcini tab**

Verify:
- Gradient card wrapper renders correctly
- Inline quick-add shows collapsed placeholder
- Task grouping (overdue/today/upcoming) works
- Completed section is collapsed with count

- [ ] **Step 2: Test inline quick-add**

- Click "Adaugă sarcină rapidă..."
- Fill in title, change priority, set due date, select assignee
- Click Salvează
- Verify task appears in correct group
- Verify Escape closes the quick-add
- Verify Enter submits

- [ ] **Step 3: Test task interactions**

- Hover a task card — verify edit/delete icons appear
- Click checkbox circle — verify task moves to completed
- Click edit — verify TaskFormDialog opens with pre-filled data
- Click delete — verify AlertDialog confirmation shows
- Click card body — verify TaskViewDialog opens

- [ ] **Step 4: Test completed section**

- Click "Finalizate (N)" — verify section expands
- Verify completed tasks show strikethrough, green checkmark, relative date
- Click again — verify section collapses

- [ ] **Step 5: Check spacing and padding**

Verify against design system:
- `space-y-5` (20px) between major sections
- `space-y-3` (12px) between task cards
- `p-3` internal card padding
- `p-5` gradient wrapper padding
- `px-4 pt-5 pb-4` tab content padding (matches other tabs)

- [ ] **Step 6: Commit any fixes**

```bash
git add -A
git commit -m "fix: TasksTab browser verification fixes"
```

---

### Task 5: Final verification

- [ ] **Step 1: Run TypeScript check**

Run: `npx tsc --noEmit`
Expected: zero errors

- [ ] **Step 2: Run Biome format**

Run: `npx @biomejs/biome format --write src/components/customers/TasksTab.tsx src/lib/utils.ts src/pages/customers/CustomerDetailsPage.tsx`

- [ ] **Step 3: Check console for errors**

Open browser DevTools console on the Sarcini tab. Expected: zero errors.

- [ ] **Step 4: Commit formatted code**

```bash
git add src/components/customers/TasksTab.tsx src/lib/utils.ts src/pages/customers/CustomerDetailsPage.tsx
git commit -m "style: format TasksTab and related files"
```
