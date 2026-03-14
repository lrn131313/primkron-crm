import { useState, useMemo } from 'react';
import { useTaskDependencies, TaskDependency } from '@/hooks/useTaskDependencies';
import { useTasks } from '@/hooks/useTasks';
import { TaskStatusBadge } from './TaskStatusBadge';
import { TaskPriorityBadge } from './TaskPriorityBadge';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Link, X, AlertTriangle, CheckCircle2, Clock, Plus, Search } from 'lucide-react';
import { cn } from '@/lib/utils';

interface TaskDependenciesProps {
  taskId: string;
}

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function TaskDependencies({ taskId }: TaskDependenciesProps) {
  const { blockedBy, blocks, isBlocked, isLoading, addDependency, removeDependency } = useTaskDependencies(taskId);
  const { tasks } = useTasks();
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);

  const existingDepIds = useMemo(() => {
    const ids = new Set<string>();
    ids.add(taskId);
    blockedBy.forEach((dep) => ids.add(dep.depends_on_id));
    return ids;
  }, [taskId, blockedBy]);

  const filteredTasks = useMemo(() => {
    return tasks
      .filter((t) => !existingDepIds.has(t.id))
      .filter((t) => {
        if (!search.trim()) return true;
        return norm(t.title ?? '').includes(norm(search));
      })
      .slice(0, 20);
  }, [tasks, existingDepIds, search]);

  const handleAdd = (dependsOnId: string) => {
    addDependency.mutate(dependsOnId);
    setSearch('');
    setOpen(false);
  };

  const handleRemove = (dependencyId: string) => {
    removeDependency.mutate(dependencyId);
  };

  if (isLoading) {
    return (
      <div className="text-sm text-muted-foreground py-4 text-center">
        Se încarcă dependențele...
      </div>
    );
  }

  if (blockedBy.length === 0 && blocks.length === 0 && !isLoading) {
    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Link className="h-4 w-4" />
            <span>Nicio dependență</span>
          </div>
          <AddDependencyButton
            open={open}
            setOpen={setOpen}
            search={search}
            setSearch={setSearch}
            filteredTasks={filteredTasks}
            onAdd={handleAdd}
            isPending={addDependency.isPending}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Blocked warning banner */}
      {isBlocked && (
        <div className="flex items-center gap-2 rounded-md border border-yellow-300 bg-yellow-50 px-3 py-2 text-sm text-yellow-800 dark:border-yellow-700 dark:bg-yellow-900/20 dark:text-yellow-400">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>Acest task este blocat de alte task-uri nefinalizate.</span>
        </div>
      )}

      {/* Blocked By section */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-medium text-foreground">Blocat de</h4>
          <AddDependencyButton
            open={open}
            setOpen={setOpen}
            search={search}
            setSearch={setSearch}
            filteredTasks={filteredTasks}
            onAdd={handleAdd}
            isPending={addDependency.isPending}
          />
        </div>
        {blockedBy.length === 0 ? (
          <p className="text-xs text-muted-foreground">Nicio dependență.</p>
        ) : (
          <div className="space-y-1">
            {blockedBy.map((dep) => (
              <DependencyRow
                key={dep.id}
                dependency={dep}
                task={dep.depends_on}
                onRemove={() => handleRemove(dep.id)}
                isRemoving={removeDependency.isPending}
              />
            ))}
          </div>
        )}
      </div>

      {/* Blocks section */}
      {blocks.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-sm font-medium text-foreground">Blochează</h4>
          <div className="space-y-1">
            {blocks.map((dep) => (
              <DependencyRow
                key={dep.id}
                dependency={dep}
                task={dep.dependent_task}
                onRemove={() => handleRemove(dep.id)}
                isRemoving={removeDependency.isPending}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// --- Sub-components ---

interface DependencyRowProps {
  dependency: TaskDependency;
  task?: { id: string; title: string; status: string; priority: string } | null;
  onRemove: () => void;
  isRemoving: boolean;
}

function DependencyRow({ task, onRemove, isRemoving }: DependencyRowProps) {
  if (!task) return null;

  const isCompleted = task.status === 'completed';

  return (
    <div className="flex items-center gap-2 rounded-md border bg-card px-3 py-2 text-sm dark:border-border">
      {/* Status indicator */}
      {isCompleted ? (
        <CheckCircle2 className="h-4 w-4 shrink-0 text-green-500" />
      ) : (
        <Clock className="h-4 w-4 shrink-0 text-yellow-500" />
      )}

      {/* Task title */}
      <span className={cn('flex-1 truncate', isCompleted && 'line-through text-muted-foreground')}>
        {task.title}
      </span>

      {/* Priority badge */}
      <TaskPriorityBadge priority={task.priority} showIcon={false} className="text-xs" />

      {/* Remove button */}
      <Button
        variant="ghost"
        size="icon"
        className="h-6 w-6 shrink-0 text-muted-foreground hover:text-destructive"
        onClick={onRemove}
        disabled={isRemoving}
      >
        <X className="h-3.5 w-3.5" />
      </Button>
    </div>
  );
}

interface AddDependencyButtonProps {
  open: boolean;
  setOpen: (open: boolean) => void;
  search: string;
  setSearch: (search: string) => void;
  filteredTasks: any[];
  onAdd: (id: string) => void;
  isPending: boolean;
}

function AddDependencyButton({
  open,
  setOpen,
  search,
  setSearch,
  filteredTasks,
  onAdd,
  isPending,
}: AddDependencyButtonProps) {
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="h-7 gap-1 text-xs">
          <Plus className="h-3.5 w-3.5" />
          Adaugă dependență
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80 p-0" align="end">
        <div className="p-3 pb-2">
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Caută task..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-8 h-9 text-sm"
              autoFocus={!("ontouchstart" in window || navigator.maxTouchPoints > 0)}
            />
          </div>
        </div>
        <ScrollArea className="max-h-64">
          {filteredTasks.length === 0 ? (
            <div className="px-3 py-4 text-center text-sm text-muted-foreground">
              {search ? 'Niciun task găsit.' : 'Nu mai sunt task-uri disponibile.'}
            </div>
          ) : (
            <div className="p-1">
              {filteredTasks.map((task) => (
                <button
                  key={task.id}
                  className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent hover:text-accent-foreground transition-colors disabled:opacity-50"
                  onClick={() => onAdd(task.id)}
                  disabled={isPending}
                >
                  <span className="flex-1 truncate">{task.title}</span>
                  <TaskStatusBadge status={task.status} className="text-xs shrink-0" />
                </button>
              ))}
            </div>
          )}
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}
