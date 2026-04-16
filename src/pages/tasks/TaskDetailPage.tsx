import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  FileText,
  History,
  Loader2,
  MessageSquare,
  Paperclip,
  Pencil,
  StickyNote,
  Trash2,
  User,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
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
import { useTaskDetailsStats } from '@/hooks/useTaskDetailsStats';
import { useTaskHistory } from '@/hooks/useTaskHistory';
import { useTaskNotes } from '@/hooks/useTaskNotes';
import {
  computeTaskPermissions,
  normalizeTaskStatus,
  TASK_STATUSES,
  type TaskWithRelations,
} from '@/hooks/useTasks';
import { supabase } from '@/integrations/supabase/client';
import { logActivity } from '@/lib/activityLogger';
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

const TASK_ACTION_CONFIG: Record<string, { icon: typeof History; bg: string }> = {
  completed: { icon: CheckCircle2, bg: 'bg-green-500' },
  status_changed: { icon: History, bg: 'bg-blue-500' },
  assigned: { icon: User, bg: 'bg-purple-500' },
  created: { icon: FileText, bg: 'bg-emerald-500' },
  comment_added: { icon: MessageSquare, bg: 'bg-amber-500' },
  attachment_added: { icon: Paperclip, bg: 'bg-cyan-500' },
  note_created: { icon: StickyNote, bg: 'bg-amber-500' },
  note_updated: { icon: Pencil, bg: 'bg-amber-500' },
  note_deleted: { icon: Trash2, bg: 'bg-red-500' },
  deleted: { icon: Trash2, bg: 'bg-red-500' },
};

// Action-based filter options for ActivityFeed (Customer-style Popover multi-select)
const TASK_ACTION_FILTER_OPTIONS = [
  { value: 'status', label: 'Status', matches: ['status_changed', 'completed'] },
  { value: 'assignment', label: 'Asignare', matches: ['assigned'] },
  { value: 'created', label: 'Creare', matches: ['created'] },
  { value: 'comments', label: 'Comentarii', matches: ['comment_added'] },
  { value: 'attachments', label: 'Atașamente', matches: ['attachment_added'] },
  {
    value: 'notes',
    label: 'Note',
    matches: ['note_created', 'note_updated', 'note_deleted'],
  },
  { value: 'deleted', label: 'Ștergeri', matches: ['deleted'] },
];

// ---------------------------------------------------------------------------
// Main Component
// ---------------------------------------------------------------------------

export default function TaskDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { profile, role } = useAuth();
  const isOwner = role === 'owner';

  // Tab state via shared hook
  const { activeTab, changeTab } = useDetailPageTabs({ validTabs: VALID_TABS, defaultTab: 'info' });

  // Local state
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isStatusChanging, setIsStatusChanging] = useState(false);

  // ─── Data Fetching ──────────────────────────────────────────────────
  const {
    data: task,
    isLoading,
    error,
  } = useQuery({
    queryKey: queryKeys.task(id!),
    queryFn: async () => {
      if (!id) return null;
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
        .eq('id', id)
        .single();
      if (error) throw error;
      return data;
    },
    enabled: !!id,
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

  const { data: ownerIds = new Set<string>() } = useQuery({
    queryKey: ['owner-ids', profile?.dealership_id],
    queryFn: async () => {
      if (!profile?.dealership_id) return new Set<string>();
      const { data } = await supabase.from('user_roles').select('user_id').in('role', ['owner']);
      return new Set((data ?? []).map((r) => r.user_id));
    },
    enabled: !!profile?.dealership_id,
    staleTime: 5 * 60 * 1000,
  });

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

  const handleStatusChange = async (newStatus: string) => {
    if (!task || isStatusChanging) return;
    const oldStatus = task.status;
    const snapshot = queryClient.getQueryData(queryKeys.task(id!));
    setIsStatusChanging(true);

    const now = new Date().toISOString();
    const updates: Record<string, unknown> = { status: newStatus, updated_at: now };
    if (newStatus === 'completed') updates.completed_at = now;
    else updates.completed_at = null;

    queryClient.setQueryData(
      queryKeys.task(id!),
      (old: Record<string, unknown> | null | undefined) => (old ? { ...old, ...updates } : old)
    );

    try {
      if (!perms.needsRpcForStatus) {
        const { error } = await supabase.from('tasks').update(updates).eq('id', task.id);
        if (error) throw error;
      } else if (newStatus === 'completed' || newStatus === 'cancelled') {
        const { error } = await supabase.rpc('complete_assigned_task', {
          p_task_id: task.id,
          p_status: newStatus,
        });
        if (error) throw error;
      } else {
        throw new Error('Nu ai permisiunea să modifici acest task.');
      }

      if (profile) {
        const newLabel = TASK_STATUSES.find((s) => s.value === newStatus)?.label || newStatus;
        logActivity({
          actionType: newStatus === 'completed' ? 'task_completed' : 'task_updated',
          entityType: 'tasks',
          entityId: task.id,
          customerId: task.related_customer_id || undefined,
          carId: task.related_car_id || undefined,
          description: `Sarcină status: ${newLabel}`,
          metadata: { old_status: oldStatus, new_status: newStatus },
        });
      }

      queryClient.invalidateQueries({ queryKey: queryKeys.tasks });
      queryClient.invalidateQueries({ queryKey: ['activity-log'] });
      await queryClient.refetchQueries({ queryKey: queryKeys.task(id!) });
      setTimeout(() => {
        queryClient.refetchQueries({ queryKey: queryKeys.taskHistory(id) });
      }, 300);
    } catch (err: unknown) {
      if (snapshot) queryClient.setQueryData(queryKeys.task(id!), snapshot);
      toast.error(err instanceof Error ? err.message : 'Nu s-a putut actualiza statusul.');
    } finally {
      setIsStatusChanging(false);
    }
  };

  const handleDelete = async () => {
    if (!task || isDeleting) return;
    setIsDeleting(true);
    try {
      const { error } = await supabase.from('tasks').delete().eq('id', task.id);
      if (error) throw error;
      queryClient.invalidateQueries({ queryKey: queryKeys.tasks });
      setDeleteOpen(false);
      toast.success('Task-ul a fost șters.');
      navigate('/sarcini');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Nu s-a putut șterge task-ul.');
    } finally {
      setIsDeleting(false);
    }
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

  const kpiConfigs: Record<string, KPICardConfig[]> = {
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
        icon: StickyNote,
        iconBg: kpiColors.purple.bg,
        iconColor: kpiColors.purple.text,
        onClick: () => changeTab('note'),
      },
    ],
  };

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
