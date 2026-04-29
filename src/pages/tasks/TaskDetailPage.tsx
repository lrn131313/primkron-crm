import { skipToken, useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileText,
  Loader2,
  MessageSquare,
  Pencil,
  Trash2,
  User,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ActivityFeed,
  DetailPageHeader,
  DetailPageLayout,
  type KPICardConfig,
  kpiColors,
  useDetailPageTabs,
} from '@/components/detail-pages';
import { TaskAttachments } from '@/components/tasks/TaskAttachments';
import { type TaskDetailData, TaskInfoDetailTab } from '@/components/tasks/TaskInfoDetailTab';
import { TaskNotesTab } from '@/components/tasks/TaskNotesTab';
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
import { useAuth } from '@/hooks/useAuth';
import { useOwnerIds } from '@/hooks/useOwnerIds';
import { useTaskDetailsStats } from '@/hooks/useTaskDetailsStats';
import { useTaskHistory } from '@/hooks/useTaskHistory';
import { useTaskMutations } from '@/hooks/useTaskMutations';
import { useTaskNotes } from '@/hooks/useTaskNotes';
import {
  computeTaskPermissions,
  normalizeTaskStatus,
  TASK_STATUSES,
  type TaskWithRelations,
} from '@/hooks/useTasks';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';
import { useTaskDetailPageHeader } from '@/pages/tasks/useTaskDetailPageHeader';

const EMPTY = '—';

// ---------------------------------------------------------------------------
// Valid tabs — INV-1: Info → Note → Activitate → {module tabs}
// ---------------------------------------------------------------------------

const VALID_TABS = ['info', 'note', 'activitate', 'atasamente'];

// ---------------------------------------------------------------------------
// Task action config for ActivityFeed
// ---------------------------------------------------------------------------

// Action-based icon mapping for Task activity feed. `status_changed` uses the
// Customer "tasks" entity icon (ClipboardList + amber) for cross-module parity
// with Customer's activity tab, where task events show with the same visual.
// INV-42: Task status changes must render with ClipboardList + amber.
const TASK_ACTION_CONFIG: Record<string, { icon: typeof ClipboardList; bg: string }> = {
  created: { icon: FileText, bg: 'bg-emerald-500' },
  status_changed: { icon: ClipboardList, bg: 'bg-amber-500' },
  completed: { icon: CheckCircle2, bg: 'bg-green-500' },
  assigned: { icon: User, bg: 'bg-purple-500' },
  updated: { icon: Pencil, bg: 'bg-amber-500' },
  note_created: { icon: MessageSquare, bg: 'bg-purple-500' },
  note_updated: { icon: Pencil, bg: 'bg-purple-500' },
  note_deleted: { icon: Trash2, bg: 'bg-red-500' },
};

const TASK_ACTION_FILTER_OPTIONS = [
  { value: 'status', label: 'Status', matches: ['status_changed', 'completed'] },
  { value: 'assignment', label: 'Asignare', matches: ['assigned'] },
  { value: 'created', label: 'Creare', matches: ['created'] },
  { value: 'edits', label: 'Modificări', matches: ['updated'] },
  { value: 'notes', label: 'Note', matches: ['note_created', 'note_updated', 'note_deleted'] },
];

// ---------------------------------------------------------------------------
// Main Component
// ---------------------------------------------------------------------------

export default function TaskDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { profile, role } = useAuth();
  const isOwner = role === 'owner';
  const { updateTask, completeAssignedTask, deleteTask } = useTaskMutations();

  // Tab state via shared hook
  const { activeTab, changeTab } = useDetailPageTabs({ validTabs: VALID_TABS, defaultTab: 'info' });

  // Local state
  const [deleteOpen, setDeleteOpen] = useState(false);
  const isDeleting = deleteTask.isPending;
  const isStatusChanging =
    updateTask.isPending || completeAssignedTask.isPending || deleteTask.isPending;

  // ─── Data Fetching ──────────────────────────────────────────────────
  const {
    data: task,
    isLoading,
    error,
  } = useQuery({
    queryKey: queryKeys.task(id ?? ''),
    queryFn:
      id && profile?.dealership_id
        ? async ({ signal }) => {
            const { data, error } = await supabase
              .from('tasks')
              .select(`
              *,
              task_assignees(user_id, profile:profiles(id, full_name, avatar_url)),
              assigned_profile:profiles!tasks_assigned_to_fkey(id, full_name, avatar_url),
              creator:profiles!tasks_created_by_fkey(id, full_name),
              customer:customers!related_customer_id(id, first_name, last_name, company_name, customer_type, phone, email, city, county, cnp, cui, lead_status),
              car:cars!related_car_id(id, make, model, year, stock_number, vin, mileage, list_price, fuel_type, transmission, horsepower, status, vehicle_condition, primary_image_url)
            `)
              // Defense-in-depth: scope by dealership_id even though RLS
              // already enforces it. Cheap belt-and-suspenders.
              .eq('id', id)
              .eq('dealership_id', profile.dealership_id)
              .abortSignal(signal)
              .single();
            if (error) throw error;
            return data;
          }
        : skipToken,
    refetchOnMount: 'always',
  });

  const { history: taskHistory, isLoading: taskHistoryLoading } = useTaskHistory(id ?? null);
  const taskActivityEntries = useMemo(
    () =>
      taskHistory.map((entry) => ({
        id: entry.id,
        action_type: entry.action,
        entity_type: 'tasks' as const,
        entity_id: entry.task_id,
        description: entry.description,
        user_name: entry.changer?.full_name || null,
        created_at: entry.created_at,
        metadata: null,
      })),
    [taskHistory]
  );
  const { notes: taskNotes } = useTaskNotes(id ?? null);

  const ownerIds = useOwnerIds();

  const perms = useMemo(() => {
    if (!task)
      return {
        canEdit: false,
        canComplete: false,
        canDelete: false,
        needsRpcForStatus: false,
        isViewOnly: true,
      };
    return computeTaskPermissions(
      task as unknown as TaskWithRelations,
      profile?.id ?? '',
      isOwner,
      ownerIds
    );
  }, [task, profile?.id, isOwner, ownerIds]);

  // ── Derived stats (extracted hook) ──
  const { isOverdue, daysRemaining, attachmentsCount } = useTaskDetailsStats({
    taskId: id,
    task: task
      ? { due_date: task.due_date, status: task.status, completed_at: task.completed_at }
      : null,
    taskNotes,
  });

  // ─── Handlers ───────────────────────────────────────────────────────
  // Both handlers route through useTaskMutations so optimistic updates,
  // rollback, activity log, and cross-cache invalidation stay in lock-step
  // with the list views. The hook patches detail + flat + paginated caches.

  const handleStatusChange = async (newStatus: string) => {
    if (!id || !task || isStatusChanging) return;
    if (perms.needsRpcForStatus) {
      if (newStatus !== 'completed' && newStatus !== 'cancelled') {
        // Agents can only complete/cancel via the RPC. Other transitions
        // are blocked at the trigger level (statusOptions) but guard anyway.
        throw new Error('Nu ai permisiunea să modifici acest task.');
      }
      await completeAssignedTask.mutateAsync({ id: task.id, status: newStatus });
    } else {
      await updateTask.mutateAsync({ id: task.id, status: newStatus });
    }
  };

  const handleDelete = async () => {
    if (!task || isDeleting) return;
    await deleteTask.mutateAsync(task.id);
    setDeleteOpen(false);
    navigate('/sarcini');
  };

  // ─── Derived ────────────────────────────────────────────────────────

  const normalizedStatus = task ? normalizeTaskStatus(task.status) : 'pending';

  // ── Extracted header hook (sidebar, status options, actions, identity) ──
  const { sidebarSections, statusOptions, secondaryActions, headerIdentity } =
    useTaskDetailPageHeader({
      task: task ? { id: task.id, title: task.title, status: task.status } : null,
      isOverdue,
      perms,
      notesCount: taskNotes.length,
      attachmentsCount,
      isStatusChanging,
      onStatusChange: handleStatusChange,
      onNavigateEdit: () => navigate(`/sarcini/${id}/editare`),
      onDelete: () => setDeleteOpen(true),
    });

  // ── KPI cards ──
  const daysLabel = (() => {
    if (daysRemaining === null) return EMPTY;
    if (daysRemaining === 0) return 'Azi';
    if (daysRemaining < 0) return `${Math.abs(daysRemaining)} zile depășit`;
    return `${daysRemaining} zile`;
  })();

  const priorityLabel =
    task?.priority === 'high' ? 'Ridicată' : task?.priority === 'medium' ? 'Medie' : 'Scăzută';
  const statusLabel =
    TASK_STATUSES.find((s) => s.value === normalizedStatus)?.label ?? task?.status ?? EMPTY;

  const kpiConfigs = useMemo<Record<string, KPICardConfig[]>>(
    () => ({
      default: [
        {
          label: 'Zile rămase',
          value: daysLabel,
          icon: Clock,
          iconBg: isOverdue ? kpiColors.red.bg : kpiColors.blue.bg,
          iconColor: isOverdue ? kpiColors.red.text : kpiColors.blue.text,
        },
        {
          label: 'Prioritate',
          value: priorityLabel,
          icon: AlertCircle,
          iconBg:
            task?.priority === 'high'
              ? kpiColors.rose.bg
              : task?.priority === 'medium'
                ? kpiColors.amber.bg
                : kpiColors.emerald.bg,
          iconColor:
            task?.priority === 'high'
              ? kpiColors.rose.text
              : task?.priority === 'medium'
                ? kpiColors.amber.text
                : kpiColors.emerald.text,
        },
        {
          label: 'Status',
          value: statusLabel,
          icon: CheckCircle2,
          iconBg:
            normalizedStatus === 'completed'
              ? kpiColors.emerald.bg
              : normalizedStatus === 'in_progress'
                ? kpiColors.blue.bg
                : kpiColors.amber.bg,
          iconColor:
            normalizedStatus === 'completed'
              ? kpiColors.emerald.text
              : normalizedStatus === 'in_progress'
                ? kpiColors.blue.text
                : kpiColors.amber.text,
        },
        {
          label: 'Note',
          value: String(taskNotes.length),
          icon: MessageSquare,
          iconBg: kpiColors.purple.bg,
          iconColor: kpiColors.purple.text,
          onClick: () => changeTab('note'),
        },
      ],
    }),
    [
      daysLabel,
      isOverdue,
      priorityLabel,
      task?.priority,
      statusLabel,
      normalizedStatus,
      taskNotes.length,
      changeTab,
    ]
  );

  // ─── RENDER ─────────────────────────────────────────────────────────

  const header = task ? (
    <DetailPageHeader
      backTo="/sarcini"
      backLabel="Înapoi la sarcini"
      identity={headerIdentity}
      status={normalizedStatus}
      statusOptions={statusOptions}
      onStatusChange={handleStatusChange}
      isStatusDisabled={isStatusChanging || !perms.canComplete}
      primaryAction={{
        label: 'Editează',
        icon: Pencil,
        onClick: () => navigate(`/sarcini/${id}/editare`),
      }}
      secondaryActions={secondaryActions}
    />
  ) : null;

  return (
    <>
      <DetailPageLayout
        isLoading={isLoading}
        entityExists={!error && !!task}
        notFoundRedirect="/sarcini"
        notFoundMessage="Task-ul nu a fost găsit."
        header={header}
        sidebarSections={sidebarSections}
        sidebarStorageKey="task-detail-nav-collapsed"
        activeTab={activeTab}
        onTabChange={changeTab}
        kpiConfigs={kpiConfigs}
        tabs={[
          {
            id: 'info',
            content: task ? (
              <TaskInfoDetailTab task={task as unknown as TaskDetailData} isOverdue={isOverdue} />
            ) : null,
          },
          { id: 'note', content: task ? <TaskNotesTab taskId={task.id} /> : null },
          {
            id: 'activitate',
            content: (
              <ActivityFeed
                entries={taskActivityEntries}
                isLoading={taskHistoryLoading}
                hideFilters
                actionConfig={TASK_ACTION_CONFIG}
                actionFilterOptions={TASK_ACTION_FILTER_OPTIONS}
              />
            ),
          },
          { id: 'atasamente', content: task ? <TaskAttachments taskId={task.id} /> : null },
        ]}
      />

      {task && (
        <AlertDialog
          open={deleteOpen}
          onOpenChange={(open) => {
            if (!isDeleting) setDeleteOpen(open);
          }}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Șterge task-ul</AlertDialogTitle>
              <AlertDialogDescription>
                Ești sigur că vrei să ștergi task-ul <strong>{task.title}</strong>? Acțiunea nu
                poate fi anulată. Toate atașamentele și istoricul asociat vor fi șterse.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={isDeleting}>Anulează</AlertDialogCancel>
              <AlertDialogAction
                onClick={(e) => {
                  e.preventDefault();
                  handleDelete();
                }}
                disabled={isDeleting}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                {isDeleting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                Șterge
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </>
  );
}
