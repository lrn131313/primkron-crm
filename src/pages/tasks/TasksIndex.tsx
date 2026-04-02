import { Kanban, LayoutGrid, List, Loader2, Plus } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { TasksFilters as TasksFiltersComponent } from '@/components/tasks/TasksFilters';
import { TasksKanban } from '@/components/tasks/TasksKanban';
import { TasksKpiCards } from '@/components/tasks/TasksKpiCards';
import { TasksList } from '@/components/tasks/TasksList';
import { TasksTypeBoard } from '@/components/tasks/TasksTypeBoard';
// TaskFormDialog removed — using full-page TaskFormPage instead
// TaskDetailsSheet removed — using full-page TaskDetailPage instead
import { TaskTemplatesDialog } from '@/components/tasks/TaskTemplatesDialog';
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
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { ErrorCard } from '@/components/ui/error-card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  TASK_PRIORITIES,
  TASK_STATUSES,
  TASK_TYPES,
  type TasksFilters,
  type TaskWithRelations,
  useTasksPaginated,
} from '@/hooks/useTasks';
import type { TaskTemplate } from '@/hooks/useTaskTemplates';
import { useTeamMembers } from '@/hooks/useTeamMembers';
import { exportToCSV } from '@/lib/reportExport';
import { cn } from '@/lib/utils';

type ViewMode = 'list' | 'kanban' | 'typeboard';

const TasksIndex = () => {
  const navigate = useNavigate();
  const [filters, setFilters] = useState<TasksFilters>({});
  const [viewMode, setViewMode] = useState<ViewMode>(
    () => (localStorage.getItem('tasks-view-mode') as ViewMode) || 'list'
  );
  const [deleteTaskId, setDeleteTaskId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkReassignOpen, setBulkReassignOpen] = useState(false);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [templatesOpen, setTemplatesOpen] = useState(false);

  const [searchParams, setSearchParams] = useSearchParams();

  const kanbanFilters = useMemo(() => {
    if (viewMode !== 'kanban') return filters;
    return {
      ...filters,
      status: ['pending', 'completed', 'cancelled'] as TasksFilters['status'],
      showCompleted: true,
    };
  }, [viewMode, filters]);

  const {
    data: tasks,
    isLoading,
    isFetchingNextPage,
    hasMore,
    loadMore,
    totalCount,
    error,
    updateTask,
    deleteTask,
    completeTask,
    bulkComplete,
    bulkDelete,
    bulkReassign,
  } = useTasksPaginated(kanbanFilters);

  useEffect(() => {
    localStorage.setItem('tasks-view-mode', viewMode);
  }, [viewMode]);

  // Redirect ?taskId= deep links to dedicated detail page
  useEffect(() => {
    const taskIdParam = searchParams.get('taskId');
    if (taskIdParam) {
      setSearchParams(
        (prev) => {
          prev.delete('taskId');
          return prev;
        },
        { replace: true }
      );
      navigate(`/tasks/${taskIdParam}`, { replace: true });
    }
  }, [navigate, searchParams, setSearchParams]);

  useEffect(() => {
    const scope = searchParams.get('scope');
    if (scope !== 'overdue') return;

    const yesterday = new Date();
    yesterday.setHours(0, 0, 0, 0);
    yesterday.setDate(yesterday.getDate() - 1);

    setFilters((prev) => ({
      ...prev,
      status: undefined,
      overdueOnly: true,
    }));
  }, [searchParams]);
  const { members } = useTeamMembers();

  const handleOpenForm = (task?: TaskWithRelations) => {
    if (task) {
      if (!task.permissions.canEdit) return;
      navigate(`/tasks/${task.id}/edit`);
    } else {
      navigate('/tasks/new');
    }
  };

  const handleViewDetails = (task: TaskWithRelations) => {
    navigate(`/tasks/${task.id}`);
  };

  const handleCompleteTask = async (taskId: string) => {
    const task = tasks.find((t) => t.id === taskId);
    if (task && !task.permissions.canComplete) return;
    await completeTask.mutateAsync(taskId);
  };

  const handleDeleteTask = async (taskId: string) => {
    const task = tasks.find((t) => t.id === taskId);
    if (task && !task.permissions.canDelete) return;
    setDeleteTaskId(taskId);
  };

  const confirmDelete = async () => {
    if (deleteTaskId) {
      await deleteTask.mutateAsync(deleteTaskId);
      setDeleteTaskId(null);
    }
  };

  const handleSnooze = (taskId: string, days: number) => {
    const task = tasks.find((t) => t.id === taskId);
    const baseDate = task?.due_date ? new Date(task.due_date) : new Date();
    baseDate.setDate(baseDate.getDate() + days);
    updateTask.mutate({ id: taskId, due_date: baseDate.toISOString() });
  };

  const handleKanbanStatusChange = async (taskId: string, newStatus: string) => {
    const updates: { status: string; completed_at: string | null } = {
      status: newStatus,
      completed_at: null,
    };
    if (newStatus === 'completed') {
      updates.completed_at = new Date().toISOString();
    }
    await updateTask.mutateAsync({ id: taskId, ...updates });
  };

  // Bulk actions
  const handleBulkComplete = async () => {
    const ids = Array.from(selectedIds);
    await bulkComplete.mutateAsync(ids);
    setSelectedIds(new Set());
  };

  const handleBulkDelete = async () => {
    const ids = Array.from(selectedIds);
    await bulkDelete.mutateAsync(ids);
    setSelectedIds(new Set());
    setBulkDeleteOpen(false);
  };

  const handleBulkReassign = async (assignedTo: string) => {
    const ids = Array.from(selectedIds);
    await bulkReassign.mutateAsync({ ids, assignedTo });
    setSelectedIds(new Set());
    setBulkReassignOpen(false);
  };

  const handleSelectTemplate = (template: TaskTemplate) => {
    setTemplatesOpen(false);
    // Navigate to form with template data via URL search params
    const params = new URLSearchParams();
    params.set('tpl_title', template.title);
    if (template.description) params.set('tpl_desc', template.description);
    if (template.task_type) params.set('tpl_type', template.task_type);
    if (template.priority) params.set('tpl_priority', template.priority);
    if (template.recurrence_type) params.set('tpl_rec', template.recurrence_type);
    if (template.recurrence_interval)
      params.set('tpl_interval', String(template.recurrence_interval));
    navigate(`/tasks/new?${params.toString()}`);
  };

  // === Export CSV ===
  const handleExportCSV = useCallback(() => {
    const dataToExport = selectedIds.size > 0 ? tasks.filter((t) => selectedIds.has(t.id)) : tasks;

    if (dataToExport.length === 0) {
      toast.error('Nu sunt task-uri de exportat');
      return;
    }

    const statusLabel = (s: string | null) =>
      TASK_STATUSES.find((st) => st.value === s)?.label || s || '';
    const priorityLabel = (p: string | null) =>
      TASK_PRIORITIES.find((pr) => pr.value === p)?.label || p || '';
    const typeLabel = (t: string | null) =>
      TASK_TYPES.find((tp) => tp.value === t)?.label || t || '';

    exportToCSV(
      dataToExport,
      [
        { header: 'Titlu', accessor: (t) => t.title || '' },
        { header: 'Tip', accessor: (t) => typeLabel(t.task_type) },
        { header: 'Prioritate', accessor: (t) => priorityLabel(t.priority) },
        { header: 'Status', accessor: (t) => statusLabel(t.status) },
        {
          header: 'Assignees',
          accessor: (t) =>
            t.task_assignees?.length > 0
              ? t.task_assignees
                  .map((a) => a.profile?.full_name || '')
                  .filter(Boolean)
                  .join(', ')
              : t.assigned_profile?.full_name || '',
        },
        {
          header: 'Deadline',
          accessor: (t) => (t.due_date ? new Date(t.due_date).toLocaleDateString('ro-RO') : ''),
        },
        { header: 'Descriere', accessor: (t) => t.description || '' },
      ],
      `taskuri_${new Date().toISOString().slice(0, 10)}`
    );

    toast.success(`${dataToExport.length} task-uri exportate`);
  }, [tasks, selectedIds]);

  if (error)
    return (
      <ErrorCard
        message="Nu s-au putut incarca task-urile."
        onRetry={() => window.location.reload()}
      />
    );

  return (
    <div className="space-y-4 md:space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold">Task-uri</h1>
          <p className="text-sm text-muted-foreground">
            Gestionează sarcinile tale și ale echipei.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {/* View Toggle */}
          <div className="flex items-center border rounded-md">
            <Button
              variant={viewMode === 'list' ? 'default' : 'ghost'}
              size="icon"
              className={cn(
                'h-9 w-9 rounded-r-none',
                viewMode !== 'list' && 'text-muted-foreground'
              )}
              onClick={() => setViewMode('list')}
              title="Lista"
            >
              <List className="h-4 w-4" />
            </Button>
            <Button
              variant={viewMode === 'kanban' ? 'default' : 'ghost'}
              size="icon"
              className={cn(
                'h-9 w-9 rounded-none border-x',
                viewMode !== 'kanban' && 'text-muted-foreground'
              )}
              onClick={() => setViewMode('kanban')}
              title="Kanban (status)"
            >
              <Kanban className="h-4 w-4" />
            </Button>
            <Button
              variant={viewMode === 'typeboard' ? 'default' : 'ghost'}
              size="icon"
              className={cn(
                'h-9 w-9 rounded-l-none',
                viewMode !== 'typeboard' && 'text-muted-foreground'
              )}
              onClick={() => setViewMode('typeboard')}
              title="Board (tip task)"
            >
              <LayoutGrid className="h-4 w-4" />
            </Button>
          </div>
          <Button className="w-full sm:w-auto" onClick={() => handleOpenForm()}>
            <Plus className="mr-2 h-4 w-4" />
            Adaugă Task
          </Button>
        </div>
      </div>

      {/* KPI Cards */}
      <TasksKpiCards tasks={tasks} />

      {/* Filters (includes Export CSV + Batch Actions) */}
      <TasksFiltersComponent
        filters={filters}
        onFiltersChange={setFilters}
        onExport={handleExportCSV}
        selectedCount={selectedIds.size}
        onBatchComplete={handleBulkComplete}
        onBatchReassign={() => setBulkReassignOpen(true)}
        onBatchDelete={() => setBulkDeleteOpen(true)}
        onClearSelection={() => setSelectedIds(new Set())}
      />

      {/* View: List, Kanban, or Type Board */}
      {viewMode === 'list' ? (
        <TasksList
          tasks={tasks}
          isLoading={isLoading}
          selectedIds={selectedIds}
          onSelectionChange={setSelectedIds}
          onViewDetails={handleViewDetails}
          onEdit={handleOpenForm}
          onComplete={handleCompleteTask}
          onDelete={handleDeleteTask}
          onStatusChange={handleKanbanStatusChange}
          onSnooze={handleSnooze}
          onAdd={() => handleOpenForm()}
        />
      ) : viewMode === 'kanban' ? (
        <TasksKanban
          tasks={tasks}
          isLoading={isLoading}
          onViewDetails={handleViewDetails}
          onEdit={handleOpenForm}
          onStatusChange={handleKanbanStatusChange}
        />
      ) : (
        <TasksTypeBoard
          tasks={tasks}
          isLoading={isLoading}
          onViewDetails={handleViewDetails}
          onEdit={handleOpenForm}
        />
      )}

      {/* Load more (only in list view) */}
      {viewMode === 'list' && hasMore && (
        <div className="flex justify-center pt-2">
          <Button variant="outline" size="sm" onClick={loadMore} disabled={isFetchingNextPage}>
            {isFetchingNextPage ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Se încarcă...
              </>
            ) : (
              'Încarcă mai multe'
            )}
          </Button>
        </div>
      )}

      {/* Total count indicator */}
      {viewMode === 'list' && totalCount !== null && tasks.length > 0 && (
        <p className="text-xs text-muted-foreground text-center">
          {tasks.length} din {totalCount} task-uri
        </p>
      )}

      {/* Delete Confirmation (single) */}
      <AlertDialog open={!!deleteTaskId} onOpenChange={() => setDeleteTaskId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Esti sigur?</AlertDialogTitle>
            <AlertDialogDescription>
              Aceasta actiune nu poate fi anulata. Task-ul va fi sters permanent.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Anuleaza</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                confirmDelete();
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={deleteTask.isPending}
            >
              {deleteTask.isPending ? 'Se sterge...' : 'Sterge'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Bulk Delete Confirmation */}
      <AlertDialog open={bulkDeleteOpen} onOpenChange={setBulkDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Sterge {selectedIds.size} task-uri?</AlertDialogTitle>
            <AlertDialogDescription>
              Aceasta actiune nu poate fi anulata. Toate task-urile selectate vor fi sterse
              permanent.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Anuleaza</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                handleBulkDelete();
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={bulkDelete.isPending}
            >
              {bulkDelete.isPending ? 'Se sterg...' : 'Sterge toate'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Templates Dialog */}
      <TaskTemplatesDialog
        open={templatesOpen}
        onOpenChange={setTemplatesOpen}
        onSelectTemplate={handleSelectTemplate}
      />

      {/* Bulk Reassign Dialog */}
      <AlertDialog open={bulkReassignOpen} onOpenChange={setBulkReassignOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reasigneaza {selectedIds.size} task-uri</AlertDialogTitle>
            <AlertDialogDescription>
              Selecteaza agentul caruia vrei sa-i asignezi task-urile selectate.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="py-4">
            <Select onValueChange={(value) => handleBulkReassign(value)}>
              <SelectTrigger>
                <SelectValue placeholder="Selecteaza agent" />
              </SelectTrigger>
              <SelectContent>
                {members.map((member) => (
                  <SelectItem key={member.id} value={member.id}>
                    <div className="flex items-center gap-2">
                      <Avatar className="h-5 w-5">
                        <AvatarImage src={member.avatar_url || undefined} />
                        <AvatarFallback className="text-xs">
                          {member.full_name.charAt(0)}
                        </AvatarFallback>
                      </Avatar>
                      {member.full_name}
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Anuleaza</AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default TasksIndex;
