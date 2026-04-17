import { LayoutGrid, List, Plus } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { TasksFilters as TasksFiltersComponent } from '@/components/tasks/TasksFilters';
import { TasksKpiCards } from '@/components/tasks/TasksKpiCards';
import { TasksList } from '@/components/tasks/TasksList';
import { TasksTypeBoard } from '@/components/tasks/TasksTypeBoard';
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
import { useTeamMembers } from '@/hooks/useTeamMembers';
import { exportToCSV } from '@/lib/csvExport';
import { cn } from '@/lib/utils';

type ViewMode = 'list' | 'typeboard';

const TasksIndex = () => {
  const navigate = useNavigate();
  const [filters, setFilters] = useState<TasksFilters>({});
  const [viewMode, setViewMode] = useState<ViewMode>(
    () => (localStorage.getItem('tasks-view-mode') as ViewMode) || 'list'
  );
  const [deleteTaskId, setDeleteTaskId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkReassignOpen, setBulkReassignOpen] = useState(false);
  const [bulkReassignTarget, setBulkReassignTarget] = useState<string>('');
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);

  const [searchParams, setSearchParams] = useSearchParams();

  const {
    data: tasks,
    isLoading,
    hasMore,
    loadMore,
    isFetchingNextPage,
    error,
    updateTask,
    deleteTask,
    completeTask,
    bulkComplete,
    bulkDelete,
    bulkReassign,
  } = useTasksPaginated(filters);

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
      navigate(`/sarcini/${taskIdParam}`, { replace: true });
    }
  }, [navigate, searchParams, setSearchParams]);

  // URL owns the 'overdue' slot in status filter. Sync on every searchParams change
  // so navigating away from ?scope=overdue clears the pseudo-status (instead of
  // leaving the list filtered with no visible URL hint).
  useEffect(() => {
    const scope = searchParams.get('scope');
    if (scope === 'overdue') {
      setFilters((prev) => ({ ...prev, status: ['overdue'] }));
      return;
    }
    setFilters((prev) => {
      if (!prev.status?.includes('overdue')) return prev;
      const filtered = prev.status.filter((s) => s !== 'overdue');
      return { ...prev, status: filtered.length > 0 ? filtered : undefined };
    });
  }, [searchParams]);
  const { members } = useTeamMembers();

  const handleOpenForm = (task?: TaskWithRelations) => {
    if (task) {
      if (!task.permissions.canEdit) return;
      navigate(`/sarcini/${task.id}/editare`);
    } else {
      navigate('/sarcini/nou');
    }
  };

  const handleViewDetails = (task: TaskWithRelations) => {
    navigate(`/sarcini/${task.id}`);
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

  const handleStatusChange = async (taskId: string, newStatus: string) => {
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
    setBulkReassignTarget('');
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
    <div className="space-y-5">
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
          <div className="flex items-center border rounded-md shrink-0">
            <Button
              variant={viewMode === 'list' ? 'default' : 'ghost'}
              size="icon"
              className={cn(
                'h-8 w-8 rounded-r-none',
                viewMode !== 'list' && 'text-muted-foreground'
              )}
              onClick={() => setViewMode('list')}
              title="Lista"
            >
              <List className="h-4 w-4" />
            </Button>
            <Button
              variant={viewMode === 'typeboard' ? 'default' : 'ghost'}
              size="icon"
              className={cn(
                'h-8 w-8 rounded-l-none',
                viewMode !== 'typeboard' && 'text-muted-foreground'
              )}
              onClick={() => setViewMode('typeboard')}
              title="Board (tip task)"
            >
              <LayoutGrid className="h-4 w-4" />
            </Button>
          </div>
          <Button size="sm" className="flex-1 sm:flex-initial" onClick={() => handleOpenForm()}>
            <Plus className="mr-2 h-4 w-4" />
            Adaugă Task
          </Button>
        </div>
      </div>

      {/* KPI Cards */}
      <TasksKpiCards />

      {/* Filters (includes Export CSV + Batch Actions) */}
      <TasksFiltersComponent
        filters={filters}
        onFiltersChange={setFilters}
        onExport={handleExportCSV}
        selectedCount={selectedIds.size}
        onBatchExport={handleExportCSV}
        onBatchComplete={handleBulkComplete}
        onBatchReassign={() => setBulkReassignOpen(true)}
        onBatchDelete={() => setBulkDeleteOpen(true)}
        onClearSelection={() => setSelectedIds(new Set())}
      />

      {/* View: List or Type Board */}
      {viewMode === 'list' ? (
        <TasksList
          tasks={tasks}
          isLoading={isLoading}
          hasMore={hasMore}
          onLoadMore={loadMore}
          isFetchingNextPage={isFetchingNextPage}
          selectedIds={selectedIds}
          onSelectionChange={setSelectedIds}
          onViewDetails={handleViewDetails}
          onEdit={handleOpenForm}
          onComplete={handleCompleteTask}
          onDelete={handleDeleteTask}
          onStatusChange={handleStatusChange}
          onSnooze={handleSnooze}
          onAdd={() => handleOpenForm()}
          onBatchComplete={handleBulkComplete}
          onBatchReassign={() => setBulkReassignOpen(true)}
          onBatchDelete={() => setBulkDeleteOpen(true)}
          onBatchExport={handleExportCSV}
          onClearSelection={() => setSelectedIds(new Set())}
        />
      ) : (
        <TasksTypeBoard
          tasks={tasks}
          isLoading={isLoading}
          onViewDetails={handleViewDetails}
          onEdit={handleOpenForm}
        />
      )}

      {/* Delete Confirmation (single) */}
      <AlertDialog open={!!deleteTaskId} onOpenChange={() => setDeleteTaskId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Ești sigur?</AlertDialogTitle>
            <AlertDialogDescription>
              Această acțiune nu poate fi anulată. Task-ul va fi șters permanent.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Anulează</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                confirmDelete();
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={deleteTask.isPending}
            >
              {deleteTask.isPending ? 'Se șterge...' : 'Șterge'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Bulk Delete Confirmation */}
      <AlertDialog open={bulkDeleteOpen} onOpenChange={setBulkDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Șterge {selectedIds.size} task-uri?</AlertDialogTitle>
            <AlertDialogDescription>
              Această acțiune nu poate fi anulată. Toate task-urile selectate vor fi șterse
              permanent.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Anulează</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                handleBulkDelete();
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={bulkDelete.isPending}
            >
              {bulkDelete.isPending ? 'Se șterg...' : 'Șterge toate'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Bulk Reassign Dialog */}
      <AlertDialog
        open={bulkReassignOpen}
        onOpenChange={(open) => {
          setBulkReassignOpen(open);
          if (!open) setBulkReassignTarget('');
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reasignează {selectedIds.size} task-uri</AlertDialogTitle>
            <AlertDialogDescription>
              Selectează agentul căruia vrei să-i asignezi task-urile selectate.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="py-4">
            <Select value={bulkReassignTarget} onValueChange={setBulkReassignTarget}>
              <SelectTrigger>
                <SelectValue placeholder="Selectează agent" />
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
            <AlertDialogCancel>Anulează</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                if (bulkReassignTarget) handleBulkReassign(bulkReassignTarget);
              }}
              disabled={!bulkReassignTarget || bulkReassign.isPending}
            >
              {bulkReassign.isPending ? 'Se reasignează...' : 'Reasignează'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default TasksIndex;
