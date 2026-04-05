import { useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import {
  AlertCircle,
  Building2,
  Car,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  ExternalLink,
  FileText,
  Gauge,
  Hash,
  History,
  Info,
  Loader2,
  Mail,
  MapPin,
  MessageSquare,
  Paperclip,
  Pencil,
  Phone,
  ShieldCheck,
  StickyNote,
  Trash2,
  User,
  UserPlus,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { CarStatusBadge } from '@/components/masini/CarStatusBadge';
import { CustomerTypeBadge } from '@/components/clienti/CustomerTypeBadge';
import {
  DetailPageHeader,
  DetailPageLayout,
  type HeaderAction,
  type KPICardConfig,
  kpiColors,
  type SidebarSection,
  type StatusOption,
  useDetailPageTabs,
} from '@/components/detail-pages';
import { TaskAttachments } from '@/components/sarcini/TaskAttachments';
import { TaskComments } from '@/components/sarcini/TaskComments';
import { TaskNotesTab } from '@/components/sarcini/TaskNotesTab';
import { TaskPriorityBadge } from '@/components/sarcini/TaskPriorityBadge';
import { TaskStatusBadge } from '@/components/sarcini/TaskStatusBadge';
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
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/hooks/useAuth';
import { useTaskComments } from '@/hooks/useTaskComments';
import { useTaskHistory } from '@/hooks/useTaskHistory';
import { useTaskNotes } from '@/hooks/useTaskNotes';
import {
  computeTaskPermissions,
  formatAssigneeNames,
  normalizeTaskStatus,
  TASK_STATUSES,
  TASK_TYPES,
  type TaskWithRelations,
} from '@/hooks/useTasks';
import { supabase } from '@/integrations/supabase/client';
import { logActivity } from '@/lib/activityLogger';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const EMPTY = '—';

const safeFormat = (dateStr: string | null | undefined, fmt: string): string => {
  if (!dateStr) return EMPTY;
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return EMPTY;
  return format(d, fmt, { locale: ro });
};

const recurrenceLabel = (type: string | null | undefined, interval: number | null | undefined) => {
  if (!type || type === 'none') return null;
  const labels: Record<string, string> = {
    daily: 'Zilnic',
    weekly: 'Săptămânal',
    monthly: 'Lunar',
  };
  let text = labels[type] || type;
  if (interval && interval > 1) text += ` (la fiecare ${interval})`;
  return text;
};

const customerDisplayName = (
  customer: {
    first_name: string | null;
    last_name: string | null;
    company_name: string | null;
    customer_type: string;
  } | null
) => {
  if (!customer) return EMPTY;
  if (customer.customer_type === 'business' && customer.company_name) return customer.company_name;
  return [customer.first_name, customer.last_name].filter(Boolean).join(' ') || EMPTY;
};

// ---------------------------------------------------------------------------
// Status options for DetailPageHeader
// ---------------------------------------------------------------------------

const STATUS_TRIGGER_CLASSES: Record<string, string> = {
  gray: 'bg-gray-100 text-gray-700 border-gray-200 hover:bg-gray-200',
  blue: 'bg-blue-100 text-blue-700 border-blue-200 hover:bg-blue-200',
  green: 'bg-green-100 text-green-700 border-green-200 hover:bg-green-200',
  red: 'bg-red-100 text-red-700 border-red-200 hover:bg-red-200',
};

const TASK_STATUS_OPTIONS: StatusOption[] = TASK_STATUSES.map((s) => ({
  value: s.value,
  label: s.label,
  triggerClass: STATUS_TRIGGER_CLASSES[s.color] ?? STATUS_TRIGGER_CLASSES.gray,
}));

// ---------------------------------------------------------------------------
// Valid tabs
// ---------------------------------------------------------------------------

const VALID_TABS = ['info', 'note', 'activitate', 'atasamente'];

// ---------------------------------------------------------------------------
// Activity Timeline
// ---------------------------------------------------------------------------

const ACTION_COLORS: Record<string, string> = {
  completed: 'bg-green-500',
  status_changed: 'bg-blue-500',
  assigned: 'bg-purple-500',
  created: 'bg-emerald-500',
  comment_added: 'bg-amber-500',
  attachment_added: 'bg-cyan-500',
  note_created: 'bg-amber-500',
  note_updated: 'bg-amber-500',
  note_deleted: 'bg-red-500',
  deleted: 'bg-red-500',
};

const ACTION_ICONS: Record<string, typeof History> = {
  completed: CheckCircle2,
  status_changed: History,
  assigned: User,
  created: FileText,
  comment_added: MessageSquare,
  attachment_added: Paperclip,
  note_created: StickyNote,
  note_updated: Pencil,
  note_deleted: Trash2,
  deleted: Trash2,
};

function ActivityTimeline({
  entries,
}: {
  entries: {
    id: string;
    action: string;
    description: string | null;
    created_at: string;
    changer?: { full_name: string } | null;
  }[];
}) {
  if (entries.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center">
        <History className="h-12 w-12 text-muted-foreground/40 mb-3" />
        <p className="text-sm text-muted-foreground">Nicio activitate înregistrată.</p>
      </div>
    );
  }
  return (
    <div className="space-y-3">
      {entries.map((entry) => {
        const Icon = ACTION_ICONS[entry.action] || History;
        const bg = ACTION_COLORS[entry.action] || 'bg-muted-foreground';
        return (
          <div
            key={entry.id}
            className="flex items-start gap-3 rounded-md py-3 px-3 border border-border/60 bg-background transition-all"
          >
            <div className={`h-7 w-7 rounded-full flex items-center justify-center shrink-0 ${bg}`}>
              <Icon className="h-3.5 w-3.5 text-white" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium">{entry.description ?? entry.action}</p>
              <div className="flex items-center gap-1.5 mt-0.5 flex-wrap text-xs text-muted-foreground">
                <span>{safeFormat(entry.created_at, 'dd MMM yyyy, HH:mm')}</span>
                {entry.changer?.full_name && (
                  <>
                    <span className="text-muted-foreground/40">•</span>
                    <span className="font-medium text-primary">{entry.changer.full_name}</span>
                  </>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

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
  const [isEditingDesc, setIsEditingDesc] = useState(false);
  const [descDraft, setDescDraft] = useState('');
  const [isSavingDesc, setIsSavingDesc] = useState(false);

  // ─── Data Fetching ──────────────────────────────────────────────────
  const {
    data: task,
    isLoading,
    error,
  } = useQuery({
    queryKey: ['task', id],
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

  const { history: activityLog } = useTaskHistory(id ?? null);
  const { comments } = useTaskComments(id ?? null);
  const { notes: taskNotes } = useTaskNotes(id ?? null);

  const { data: ownerIds = new Set<string>() } = useQuery({
    queryKey: ['owner-ids', profile?.dealership_id],
    queryFn: async () => {
      if (!profile?.dealership_id) return new Set<string>();
      const { data } = await supabase
        .from('user_roles')
        .select('user_id')
        .eq('dealership_id', profile!.dealership_id)
        .in('role', ['owner']);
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

  // Overdue is COMPUTED, not a settable status
  const isOverdue = useMemo(() => {
    if (!task?.due_date || ['completed', 'cancelled'].includes(task.status || '')) return false;
    const due = new Date(task.due_date);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    due.setHours(0, 0, 0, 0);
    return due < today;
  }, [task?.due_date, task?.status]);

  const daysRemaining = useMemo(() => {
    if (!task?.due_date) return null;
    if (['completed', 'cancelled'].includes(task.status || '')) return null;
    const due = new Date(task.due_date);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    due.setHours(0, 0, 0, 0);
    return Math.ceil((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  }, [task?.due_date, task?.status]);

  const { data: attachmentsCount = 0 } = useQuery({
    queryKey: ['task-attachments-count', id],
    queryFn: async () => {
      if (!id) return 0;
      const { count, error } = await supabase
        .from('task_attachments')
        .select('id', { count: 'exact', head: true })
        .eq('task_id', id);
      if (error) return 0;
      return count ?? 0;
    },
    enabled: !!id,
  });

  // ─── Handlers ───────────────────────────────────────────────────────

  const handleStatusChange = async (newStatus: string) => {
    if (!task || isStatusChanging) return;
    const oldStatus = task.status;
    const snapshot = queryClient.getQueryData(['task', id]);
    setIsStatusChanging(true);

    const now = new Date().toISOString();
    const updates: Record<string, unknown> = { status: newStatus, updated_at: now };
    if (newStatus === 'completed') updates.completed_at = now;
    else updates.completed_at = null;

    queryClient.setQueryData(['task', id], (old: Record<string, unknown> | null | undefined) =>
      old ? { ...old, ...updates } : old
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
        logActivity({
          actionType: newStatus === 'completed' ? 'task_completed' : 'task_updated',
          entityType: 'tasks',
          entityId: task.id,
          customerId: task.related_customer_id || undefined,
          carId: task.related_car_id || undefined,
          description: `Status schimbat: ${oldStatus} → ${newStatus}`,
        });
      }

      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      queryClient.invalidateQueries({ queryKey: ['activity-log'] });
      await queryClient.refetchQueries({ queryKey: ['task', id] });
      setTimeout(() => {
        queryClient.refetchQueries({ queryKey: ['task-history', id] });
      }, 300);
    } catch (err: unknown) {
      if (snapshot) queryClient.setQueryData(['task', id], snapshot);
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
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      setDeleteOpen(false);
      toast.success('Task-ul a fost șters.');
      navigate('/sarcini');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Nu s-a putut șterge task-ul.');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleSaveDescription = async () => {
    if (!task || isSavingDesc) return;
    setIsSavingDesc(true);
    const newDesc = descDraft.trim() || null;
    try {
      const { error } = await supabase
        .from('tasks')
        .update({ description: newDesc })
        .eq('id', task.id);
      if (error) throw error;
      queryClient.setQueryData(['task', id], (old: Record<string, unknown> | null | undefined) =>
        old ? { ...old, description: newDesc } : old
      );
      setIsEditingDesc(false);
      setIsSavingDesc(false);
      toast.success('Descrierea a fost salvată.');
      queryClient.invalidateQueries({ queryKey: ['task', id] });
      queryClient.invalidateQueries({ queryKey: ['task-history', id] });
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Nu s-a putut salva descrierea.');
      setIsSavingDesc(false);
    }
  };

  // ─── Derived ────────────────────────────────────────────────────────

  const normalizedStatus = task ? normalizeTaskStatus(task.status) : 'pending';
  const taskTypeInfo = task ? TASK_TYPES.find((t) => t.value === task.task_type) : undefined;
  const recurrence = task ? recurrenceLabel(task.recurrence_type, task.recurrence_interval) : null;

  const statusOptions = perms.canEdit
    ? TASK_STATUS_OPTIONS
    : TASK_STATUS_OPTIONS.filter((s) => s.value === 'completed' || s.value === 'cancelled');

  const sidebarSections: SidebarSection[] = [
    {
      key: 'general',
      label: 'General',
      items: [
        { id: 'info', label: 'Info', Icon: Info },
        { id: 'note', label: 'Note', Icon: StickyNote, count: taskNotes.length || undefined },
        { id: 'activitate', label: 'Activitate', Icon: History },
        {
          id: 'atasamente',
          label: 'Atașamente',
          Icon: Paperclip,
          count: attachmentsCount || undefined,
        },
      ],
    },
  ];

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

  const showPrimary =
    task && !['completed', 'cancelled'].includes(task.status || '') && perms.canComplete;

  const secondaryActions: HeaderAction[] = [
    ...(showPrimary
      ? [
          {
            label: 'Finalizează',
            icon: CheckCircle2,
            onClick: () => handleStatusChange('completed'),
            disabled: isStatusChanging,
          },
        ]
      : []),
    {
      label: 'Reatribuie',
      icon: UserPlus,
      onClick: () => navigate(`/sarcini/${id}/editare`),
      disabled: !perms.canEdit,
    },
    {
      label: 'Șterge',
      icon: Trash2,
      onClick: () => setDeleteOpen(true),
      destructive: true,
      disabled: !perms.canDelete,
    },
  ];

  // ─── RENDER ─────────────────────────────────────────────────────────

  const header = task ? (
    <DetailPageHeader
      backTo="/sarcini"
      backLabel="Înapoi la sarcini"
      identity={
        <>
          <h1 className="text-xl font-bold truncate">{task.title}</h1>
          {isOverdue && (
            <Badge variant="destructive" className="rounded-md text-[10px] shrink-0">
              Depășit
            </Badge>
          )}
        </>
      }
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
              <InfoTab
                task={task}
                isOverdue={isOverdue}
                isEditingDesc={isEditingDesc}
                descDraft={descDraft}
                isSavingDesc={isSavingDesc}
                perms={perms}
                taskTypeInfo={taskTypeInfo}
                recurrence={recurrence}
                onEditDesc={() => {
                  setDescDraft(task.description || '');
                  setIsEditingDesc(true);
                }}
                onCancelDesc={() => setIsEditingDesc(false)}
                onSaveDesc={handleSaveDescription}
                onDescChange={setDescDraft}
              />
            ) : null,
          },
          { id: 'atasamente', content: task ? <TaskAttachments taskId={task.id} /> : null },
          { id: 'note', content: task ? <TaskNotesTab taskId={task.id} /> : null },
          {
            id: 'activitate',
            content: (
              <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
                <h3 className="text-sm font-semibold flex items-center gap-2 mb-4">
                  <History className="h-4 w-4 text-primary" /> Istoric Activitate
                </h3>
                <ActivityTimeline entries={activityLog} />
              </div>
            ),
          },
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
                poate fi anulată. Toate comentariile, atașamentele și istoricul asociat vor fi
                șterse.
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

// ---------------------------------------------------------------------------
// Shared types for sub-components (based on the query in TaskDetailPage)
// ---------------------------------------------------------------------------

interface TaskDetailCustomer {
  id: string;
  first_name: string | null;
  last_name: string | null;
  company_name: string | null;
  customer_type: string;
  phone: string | null;
  email: string | null;
  city: string | null;
  county: string | null;
  cnp: string | null;
  cui: string | null;
  lead_status: string | null;
}

interface TaskDetailCar {
  id: string;
  make: string;
  model: string;
  year: number | null;
  stock_number: string | null;
  vin: string | null;
  mileage: number | null;
  list_price: number | null;
  fuel_type: string | null;
  transmission: string | null;
  horsepower: number | null;
  status: string | null;
  vehicle_condition: string | null;
  primary_image_url: string | null;
}

interface TaskDetailData {
  id: string;
  title: string;
  description: string | null;
  task_type: string | null;
  priority: string;
  status: string;
  due_date: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string | null;
  created_by: string | null;
  recurrence_type: string | null;
  recurrence_interval: number | null;
  recurrence_end_date: string | null;
  related_sale_id: string | null;
  task_assignees: {
    user_id: string;
    profile: { id: string; full_name: string; avatar_url: string | null } | null;
  }[];
  assigned_profile: { id: string; full_name: string; avatar_url: string | null } | null;
  creator: { id: string; full_name: string } | null;
  customer: TaskDetailCustomer | null;
  car: TaskDetailCar | null;
}

// ---------------------------------------------------------------------------
// Info Tab
// ---------------------------------------------------------------------------

function InfoTab({
  task,
  isOverdue,
  isEditingDesc,
  descDraft,
  isSavingDesc,
  perms,
  taskTypeInfo,
  recurrence,
  onEditDesc,
  onCancelDesc,
  onSaveDesc,
  onDescChange,
}: {
  task: TaskDetailData;
  isOverdue: boolean;
  isEditingDesc: boolean;
  descDraft: string;
  isSavingDesc: boolean;
  perms: { canEdit: boolean };
  taskTypeInfo: { label: string } | undefined;
  recurrence: string | null;
  onEditDesc: () => void;
  onCancelDesc: () => void;
  onSaveDesc: () => void;
  onDescChange: (v: string) => void;
}) {
  return (
    <div className="space-y-5">
      <div className="grid gap-5 md:grid-cols-2">
        {/* Task Details */}
        <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
          <h3 className="text-sm font-semibold flex items-center gap-2 mb-4">
            <FileText className="h-4 w-4 text-primary" /> Detalii Task
          </h3>
          <div className="space-y-0">
            {task.description && (
              <div className="pb-2 mb-2 border-b group/desc relative">
                <p className="text-sm whitespace-pre-line break-words">{task.description}</p>
              </div>
            )}
            <DetailRow label="Tip task">{taskTypeInfo?.label || task.task_type || EMPTY}</DetailRow>
            <DetailRow label="Prioritate">
              <TaskPriorityBadge priority={task.priority} className="text-sm" />
            </DetailRow>
            <DetailRow label="Scadență">
              <span className={isOverdue ? 'text-red-700 dark:text-red-400' : ''}>
                {safeFormat(task.due_date, 'dd MMMM yyyy, HH:mm')}
              </span>
            </DetailRow>
            {recurrence && <DetailRow label="Recurență">{recurrence}</DetailRow>}
            <DetailRow label="Creat de">{task.creator?.full_name || EMPTY}</DetailRow>
            <DetailRow label="Data creării">
              {safeFormat(task.created_at, 'dd MMM yyyy, HH:mm')}
            </DetailRow>
            {task.completed_at && (
              <DetailRow label="Finalizat la">
                {safeFormat(task.completed_at, 'dd MMMM yyyy, HH:mm')}
              </DetailRow>
            )}
          </div>
        </div>

        {/* Assignment */}
        <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
          <h3 className="text-sm font-semibold flex items-center gap-2 mb-4">
            <User className="h-4 w-4 text-primary" /> Asignare
          </h3>
          <div className="space-y-0">
            <DetailRow label="Responsabili">
              {task.task_assignees?.length > 0
                ? formatAssigneeNames(task.task_assignees, 5)
                : task.assigned_profile?.full_name || EMPTY}
            </DetailRow>
            <DetailRow label="Creat de">{task.creator?.full_name || EMPTY}</DetailRow>
            <DetailRow label="Status">
              <TaskStatusBadge status={task.status} className="text-sm" />
            </DetailRow>
            <DetailRow label="Creat la">
              {safeFormat(task.created_at, 'dd MMM yyyy, HH:mm')}
            </DetailRow>
          </div>
        </div>
      </div>

      {(task.customer || task.car) && (
        <div
          className={`grid grid-cols-1 ${task.customer && task.car ? 'md:grid-cols-2' : ''} gap-5`}
        >
          {task.customer && <CustomerCard customer={task.customer} />}
          {task.car && <CarCard car={task.car} />}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function DetailRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between py-1.5 px-2 -mx-2 rounded-md hover:bg-muted/50 transition-colors">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className="text-sm font-medium text-right max-w-[60%]">{children}</span>
    </div>
  );
}

function CustomerCard({ customer }: { customer: TaskDetailCustomer }) {
  return (
    <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          {customer.customer_type === 'business' ? (
            <Building2 className="h-4 w-4 text-primary" />
          ) : (
            <User className="h-4 w-4 text-primary" />
          )}
          Client
        </h3>
        <Link to={`/clienti/${customer.id}`} target="_blank" rel="noopener noreferrer">
          <Button variant="ghost" size="icon" className="h-6 w-6" tabIndex={-1}>
            <ExternalLink className="h-3.5 w-3.5" />
          </Button>
        </Link>
      </div>
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <Link
            to={`/clienti/${customer.id}`}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-sm hover:underline"
          >
            {customerDisplayName(customer)}
          </Link>
        </div>
        {customer.phone && (
          <p className="text-sm text-muted-foreground flex items-center gap-1.5">
            <Phone className="h-3.5 w-3.5 shrink-0" />
            <a href={`tel:${customer.phone}`} className="hover:underline">
              {customer.phone}
            </a>
          </p>
        )}
        {customer.email && (
          <p className="text-sm text-muted-foreground flex items-center gap-1.5">
            <Mail className="h-3.5 w-3.5 shrink-0" />
            <a href={`mailto:${customer.email}`} className="hover:underline truncate">
              {customer.email}
            </a>
          </p>
        )}
        {customer.city && (
          <p className="text-sm text-muted-foreground flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 shrink-0" />
            {customer.city}
            {customer.county ? `, ${customer.county}` : ''}
          </p>
        )}
      </div>
    </div>
  );
}

function TaskVinCopy({ vin }: { vin: string }) {
  const [copied, setCopied] = useState(false);
  const timeoutRef = useRef<ReturnType<typeof setTimeout>>();
  return (
    <button
      type="button"
      className="text-sm text-muted-foreground inline-flex items-center gap-1.5 font-mono cursor-pointer rounded-md hover:bg-muted/50 transition-colors"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(vin);
          setCopied(true);
          toast.success('VIN copiat');
          clearTimeout(timeoutRef.current);
          timeoutRef.current = setTimeout(() => setCopied(false), 2000);
        } catch {
          toast.error('Nu s-a putut copia VIN-ul');
        }
      }}
    >
      <ShieldCheck className="h-3.5 w-3.5 shrink-0" /> {vin}
      {copied ? (
        <Check className="h-3.5 w-3.5 text-green-600 ml-1" />
      ) : (
        <Copy className="h-3.5 w-3.5 ml-1 hover:text-foreground" />
      )}
    </button>
  );
}

function CarCard({ car }: { car: TaskDetailCar }) {
  return (
    <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <Car className="h-4 w-4 text-primary" /> Mașină
        </h3>
        <Link to={`/masini/${car.id}`} target="_blank" rel="noopener noreferrer">
          <Button variant="ghost" size="icon" className="h-6 w-6" tabIndex={-1}>
            <ExternalLink className="h-3.5 w-3.5" />
          </Button>
        </Link>
      </div>
      <div className="space-y-2">
        <div className="flex items-start gap-3">
          {car.primary_image_url ? (
            <img
              src={car.primary_image_url}
              alt={`${car.make} ${car.model}`}
              className="w-16 h-12 rounded-md object-cover shrink-0 border"
            />
          ) : (
            <div className="w-16 h-12 rounded-md bg-muted flex items-center justify-center shrink-0 border">
              <Car className="h-5 w-5 text-muted-foreground" />
            </div>
          )}
          <div className="min-w-0">
            <Link
              to={`/masini/${car.id}`}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-sm hover:underline"
            >
              {car.make} {car.model} {car.year ? `(${car.year})` : ''}
            </Link>
            {(car.horsepower || car.transmission || car.fuel_type) && (
              <p className="text-sm text-muted-foreground mt-0.5">
                {[car.horsepower ? `${car.horsepower} CP` : null, car.transmission, car.fuel_type]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            )}
          </div>
        </div>
        <div className="space-y-1.5 pt-1">
          {car.stock_number && (
            <p className="text-sm text-muted-foreground flex items-center gap-1.5">
              <Hash className="h-3.5 w-3.5 shrink-0" /> Stoc: {car.stock_number}
            </p>
          )}
          {car.vin && <TaskVinCopy vin={car.vin} />}
          {car.mileage != null && (
            <p className="text-sm text-muted-foreground flex items-center gap-1.5">
              <Gauge className="h-3.5 w-3.5 shrink-0" /> {car.mileage.toLocaleString('ro-RO')} km
            </p>
          )}
          {car.list_price != null && (
            <p className="text-sm text-muted-foreground flex items-center gap-1.5">
              <CreditCard className="h-3.5 w-3.5 shrink-0" />{' '}
              {new Intl.NumberFormat('ro-RO', {
                style: 'currency',
                currency: 'EUR',
                minimumFractionDigits: 0,
              }).format(car.list_price)}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
