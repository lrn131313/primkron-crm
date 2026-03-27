import { useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import {
  AlertCircle,
  AlignLeft,
  ArrowLeft,
  Building2,
  Calendar,
  Car,
  CheckCircle2,
  ExternalLink,
  FileText,
  Gauge,
  Hash,
  History,
  Loader2,
  Mail,
  MapPin,
  MessageSquare,
  Paperclip,
  Pencil,
  Phone,
  StickyNote,
  Trash2,
  User,
  Wrench,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { CarStatusBadge } from '@/components/cars/CarStatusBadge';
import { CustomerTypeBadge } from '@/components/customers/CustomerTypeBadge';
import { TaskAttachments } from '@/components/tasks/TaskAttachments';
import { TaskComments } from '@/components/tasks/TaskComments';
import { TaskPriorityBadge } from '@/components/tasks/TaskPriorityBadge';
import { TaskStatusBadge } from '@/components/tasks/TaskStatusBadge';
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
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ErrorCard } from '@/components/ui/error-card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { useIsMobile } from '@/hooks/use-mobile';
import { useAuth } from '@/hooks/useAuth';
import { useTaskHistory } from '@/hooks/useTaskHistory';
import {
  canCompleteTask,
  canDeleteTask,
  canEditTask,
  formatAssigneeNames,
  normalizeTaskStatus,
  useOwnerIds,
  TASK_STATUSES,
  TASK_TYPES,
  type TaskWithRelations,
} from '@/hooks/useTasks';
import { supabase } from '@/integrations/supabase/client';
import { logActivity } from '@/lib/activityLogger';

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

const VALID_TABS = ['overview', 'description', 'comments', 'attachments', 'activity'];
const TAB_LABELS: Record<string, string> = {
  overview: 'Sumar',
  description: 'Descriere',
  comments: 'Comentarii',
  attachments: 'Atașamente',
  activity: 'Activitate',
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

export default function TaskDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();

  const { profile, role } = useAuth();
  const isOwner = role === 'owner' || role === 'admin';
  const ownerIds = useOwnerIds();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isStatusChanging, setIsStatusChanging] = useState(false);
  const [isEditingDesc, setIsEditingDesc] = useState(false);
  const [descDraft, setDescDraft] = useState('');
  const [isSavingDesc, setIsSavingDesc] = useState(false);

  // Fetch single task with relations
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

  // Activity history for sidebar
  const { history: activityLog } = useTaskHistory(id ?? null);

  // Tab state from URL hash
  const isMobile = useIsMobile();
  const hashTab = location.hash.replace('#', '');
  const resolvedHash = hashTab === 'activity' && !isMobile ? 'overview' : hashTab;
  const activeTab = VALID_TABS.includes(resolvedHash) ? resolvedHash : 'overview';
  const changeTab = (val: string) => navigate(`#${val}`, { replace: true });

  // Status change handler
  const handleStatusChange = async (newStatus: string) => {
    if (!task || isStatusChanging) return;
    const oldStatus = task.status;
    const snapshot = queryClient.getQueryData(['task', id]);
    setIsStatusChanging(true);

    const now = new Date().toISOString();
    const updates: Record<string, unknown> = { status: newStatus, updated_at: now };
    if (newStatus === 'completed') updates.completed_at = now;
    else updates.completed_at = null;

    // Optimistic: update cache immediately so UI reflects instantly
    queryClient.setQueryData(['task', id], (old: Record<string, unknown> | null | undefined) =>
      old ? { ...old, ...updates } : old
    );

    try {
      // Check if agent can direct-update or needs RPC (owner-created task)
      const canDirectUpdate = isOwner || task.created_by === profile?.id;

      if (canDirectUpdate) {
        const { error } = await supabase.from('tasks').update(updates).eq('id', task.id);
        if (error) throw error;
      } else if (newStatus === 'completed' || newStatus === 'cancelled') {
        // Agent assigned to owner-created task — use RPC for status change
        const { error } = await supabase.rpc('complete_assigned_task', {
          p_task_id: task.id,
          p_status: newStatus,
        });
        if (error) throw error;
      } else {
        // Agent can't change to other statuses on owner-created tasks
        throw new Error('Nu ai permisiunea să modifici acest task.');
      }

      toast.success('Statusul a fost actualizat.');

      // Activity log (fire-and-forget — don't block UI)
      if (profile?.dealership_id && profile?.id) {
        logActivity({
          dealershipId: profile.dealership_id,
          userId: profile.id,
          userName: profile.full_name || 'Utilizator',
          actionType: newStatus === 'completed' ? 'task_completed' : 'task_updated',
          entityType: 'tasks',
          entityId: task.id,
          customerId: task.related_customer_id || undefined,
          carId: task.related_car_id || undefined,
          description: `Status schimbat: ${oldStatus} → ${newStatus}`,
        });
      }

      // Refetch server state (task-history is populated by DB trigger, needs a moment)
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      queryClient.invalidateQueries({ queryKey: ['activity-log'] });
      await queryClient.refetchQueries({ queryKey: ['task', id] });
      // Small delay to let DB trigger insert history row before refetching
      setTimeout(() => {
        queryClient.refetchQueries({ queryKey: ['task-history', id] });
      }, 300);
    } catch (err: unknown) {
      // Revert optimistic update to full original state
      if (snapshot) queryClient.setQueryData(['task', id], snapshot);
      toast.error(err instanceof Error ? err.message : 'Nu s-a putut actualiza statusul.');
    } finally {
      setIsStatusChanging(false);
    }
  };

  // Complete handler (quick action)
  const handleComplete = async () => {
    if (!task) return;
    await handleStatusChange('completed');
  };

  // Delete handler
  const handleDelete = async () => {
    if (!task || isDeleting) return;
    setIsDeleting(true);
    try {
      const { error } = await supabase.from('tasks').delete().eq('id', task.id);
      if (error) throw error;

      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      setDeleteOpen(false);
      toast.success('Task-ul a fost șters.');
      navigate('/tasks');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Nu s-a putut șterge task-ul.');
    } finally {
      setIsDeleting(false);
    }
  };

  // Save description handler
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

      // Optimistically update cache so description is visible immediately
      queryClient.setQueryData(['task', id], (old: Record<string, unknown> | null | undefined) =>
        old ? { ...old, description: newDesc } : old
      );
      // Close editor before background refetch to prevent stale UI
      setIsEditingDesc(false);
      setIsSavingDesc(false);
      toast.success('Descrierea a fost salvată.');
      queryClient.invalidateQueries({ queryKey: ['task', id] });
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      queryClient.invalidateQueries({ queryKey: ['task-history', id] });
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Nu s-a putut salva descrierea.');
      setIsSavingDesc(false);
    }
  };

  // Overdue check
  const isOverdue = useMemo(() => {
    if (!task?.due_date || ['completed', 'cancelled'].includes(task.status || '')) return false;
    const due = new Date(task.due_date);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    due.setHours(0, 0, 0, 0);
    return due < today;
  }, [task?.due_date, task?.status]);

  // Loading
  if (isLoading) {
    return (
      <div className="flex gap-6 lg:h-[calc(100vh-100px)]">
        <div className="flex-1 min-w-0 flex flex-col gap-6">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      </div>
    );
  }

  // Error / Not found
  if (error || !task) {
    return (
      <div className="flex gap-6">
        <div className="flex-1 min-w-0 flex flex-col gap-6">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate('/tasks')}
            className="gap-2 shrink-0 self-start"
          >
            <ArrowLeft className="h-4 w-4" />
            Înapoi la task-uri
          </Button>
          <ErrorCard message="Task-ul nu a fost găsit." onRetry={() => navigate('/tasks')} />
        </div>
      </div>
    );
  }

  // Derived values
  const taskTypeInfo = TASK_TYPES.find((t) => t.value === task.task_type);
  const recurrence = recurrenceLabel(task.recurrence_type, task.recurrence_interval);

  return (
    <div className="flex gap-6 lg:h-[calc(100vh-100px)]">
      {/* Left: Main Content */}
      <div className="flex-1 min-w-0 flex flex-col gap-6 overflow-auto lg:overflow-hidden">
        {/* Back button */}
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate('/tasks')}
          className="gap-2 shrink-0 self-start"
        >
          <ArrowLeft className="h-4 w-4" />
          Înapoi la task-uri
        </Button>

        {/* Header Card */}
        <Card className={`shrink-0 ${isOverdue ? 'border-red-300 dark:border-red-700' : ''}`}>
          <CardContent className="p-4 sm:p-6 pt-4 sm:pt-6">
            <div className="space-y-2">
              {/* Top row: priority+title left, actions right */}
              <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2">
                <div className="flex flex-col gap-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <TaskPriorityBadge priority={task.priority} />
                    <TaskStatusBadge status={task.status} />
                  </div>
                  <h1 className="text-lg font-bold">{task.title}</h1>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  {canCompleteTask(
                    task as unknown as TaskWithRelations,
                    profile?.id || '',
                    isOwner
                  ) &&
                    (() => {
                      const canFullEdit = canEditTask(
                        task as unknown as TaskWithRelations,
                        profile?.id || '',
                        isOwner,
                        ownerIds
                      );
                      // Agent on owner-created task: only completed/cancelled via RPC
                      const availableStatuses = canFullEdit
                        ? TASK_STATUSES
                        : TASK_STATUSES.filter(
                            (s) => s.value === 'completed' || s.value === 'cancelled'
                          );
                      return (
                        <Select
                          value={normalizeTaskStatus(task.status)}
                          onValueChange={handleStatusChange}
                          disabled={isStatusChanging}
                        >
                          <SelectTrigger
                            className="w-auto min-w-[140px] h-8 text-sm"
                            aria-label="Status task"
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {availableStatuses.map((s) => {
                              const dotColors: Record<string, string> = {
                                gray: 'bg-gray-500',
                                green: 'bg-green-500',
                                red: 'bg-red-500',
                              };
                              return (
                                <SelectItem key={s.value} value={s.value}>
                                  <span className="flex items-center gap-2">
                                    <span
                                      className={`h-2 w-2 rounded-full ${dotColors[s.color] || 'bg-gray-500'}`}
                                    />
                                    {s.label}
                                  </span>
                                </SelectItem>
                              );
                            })}
                          </SelectContent>
                        </Select>
                      );
                    })()}
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8"
                    disabled={
                      !canEditTask(
                        task as unknown as TaskWithRelations,
                        profile?.id || '',
                        isOwner,
                        ownerIds
                      )
                    }
                    onClick={() => navigate(`/tasks/${task.id}/edit`)}
                  >
                    <Pencil className="h-3.5 w-3.5 mr-1.5" />
                    Editează
                  </Button>
                  {canDeleteTask(
                    task as unknown as TaskWithRelations,
                    profile?.id || '',
                    isOwner
                  ) && (
                    <Button
                      variant="destructive"
                      size="icon"
                      className="h-8 w-8"
                      aria-label="Șterge task-ul"
                      onClick={() => setDeleteOpen(true)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              </div>

              {/* Overdue warning */}
              {isOverdue && (
                <div className="flex items-center gap-2 text-sm text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-950/30 rounded-md px-3 py-1.5 border border-red-200 dark:border-red-800">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>Termen depășit — scadență: {safeFormat(task.due_date, 'dd MMM yyyy')}</span>
                </div>
              )}

              {/* Subtitle: assigned agent + due date */}
              <div className="flex flex-col gap-1 text-sm text-muted-foreground">
                {(task.task_assignees?.length > 0 || task.assigned_profile) && (
                  <span className="flex items-center gap-1.5">
                    <Wrench className="h-3.5 w-3.5 shrink-0" />
                    {task.task_assignees?.length > 0
                      ? formatAssigneeNames(task.task_assignees, 5)
                      : task.assigned_profile?.full_name}
                  </span>
                )}
                {task.due_date && (
                  <span className="flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 shrink-0" />
                    {safeFormat(task.due_date, 'dd MMMM yyyy, HH:mm')}
                  </span>
                )}
              </div>

              {/* Dates */}
              <div className="flex items-center gap-4 text-xs text-muted-foreground mt-1">
                <span>Adăugat: {safeFormat(task.created_at, 'dd MMM yyyy')}</span>
                {task.updated_at && task.updated_at !== task.created_at && (
                  <span>Ultima modificare: {safeFormat(task.updated_at, 'dd MMM yyyy')}</span>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Tabs */}
        <Tabs
          value={activeTab}
          onValueChange={changeTab}
          className="w-full flex-1 min-h-0 min-w-0 flex flex-col"
        >
          {/* Mobile: dropdown */}
          <div className="sm:hidden shrink-0">
            <Select value={activeTab} onValueChange={changeTab}>
              <SelectTrigger className="w-full h-9">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {VALID_TABS.map((t) => (
                  <SelectItem key={t} value={t}>
                    {TAB_LABELS[t]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Desktop: tabs */}
          <TabsList className="w-full justify-start overflow-x-auto flex-nowrap shrink-0 gap-1 hidden sm:flex">
            <TabsTrigger value="overview" className="gap-1.5 px-3">
              <FileText className="h-4 w-4" /> Sumar
            </TabsTrigger>
            <TabsTrigger value="description" className="gap-1.5 px-3">
              <AlignLeft className="h-4 w-4" /> Descriere
            </TabsTrigger>
            <TabsTrigger value="comments" className="gap-1.5 px-3">
              <MessageSquare className="h-4 w-4" /> Comentarii
            </TabsTrigger>
            <TabsTrigger value="attachments" className="gap-1.5 px-3">
              <Paperclip className="h-4 w-4" /> Atașamente
            </TabsTrigger>
            <TabsTrigger value="activity" className="gap-1.5 px-3 lg:hidden">
              <History className="h-4 w-4" /> Activitate
            </TabsTrigger>
          </TabsList>

          {/* ─── TAB: Sumar ─── */}
          <TabsContent
            value="overview"
            className="flex-1 min-h-0 overflow-auto data-[state=inactive]:hidden"
          >
            <div className="space-y-4">
              {/* Row 1: Task Details */}
              <div className="grid gap-4 md:grid-cols-2">
                {/* Task Details Card */}
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base flex items-center gap-2">
                      <FileText className="h-4 w-4" /> Detalii Task
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-0">
                    {task.description && (
                      <div className="pb-2 mb-1 border-b">
                        <p className="text-sm whitespace-pre-line break-words">
                          {task.description}
                        </p>
                      </div>
                    )}

                    <DetailRow label="Tip task">
                      {taskTypeInfo ? (
                        <Badge variant="outline" className="rounded-md text-xs">
                          {taskTypeInfo.label}
                        </Badge>
                      ) : (
                        task.task_type || EMPTY
                      )}
                    </DetailRow>

                    <DetailRow label="Scadență">
                      <span className={isOverdue ? 'text-red-700 dark:text-red-400' : ''}>
                        {safeFormat(task.due_date, 'dd MMMM yyyy, HH:mm')}
                      </span>
                    </DetailRow>

                    {recurrence && <DetailRow label="Recurență">{recurrence}</DetailRow>}

                    <DetailRow label="Creat de">{task.creator?.full_name || EMPTY}</DetailRow>

                    {task.completed_at && (
                      <DetailRow label="Finalizat la">
                        {safeFormat(task.completed_at, 'dd MMMM yyyy, HH:mm')}
                      </DetailRow>
                    )}
                  </CardContent>
                </Card>
              </div>

              {/* Row: Client + Car enriched cards */}
              {(task.customer || task.car) && (
                <div
                  className={`grid grid-cols-1 ${task.customer && task.car ? 'md:grid-cols-2' : ''} gap-4`}
                >
                  {/* Client Card */}
                  {task.customer && (
                    <Card className="relative">
                      <CardHeader className="pb-2 pt-4 px-4">
                        <CardTitle className="text-sm font-medium text-muted-foreground flex items-center justify-between">
                          <span className="flex items-center gap-1.5">
                            {task.customer.customer_type === 'business' ? (
                              <Building2 className="h-4 w-4" />
                            ) : (
                              <User className="h-4 w-4" />
                            )}
                            Client
                          </span>
                          <Link
                            to={`/customers/${task.customer?.id}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label="Deschide profil client"
                          >
                            <Button variant="ghost" size="icon" className="h-6 w-6" tabIndex={-1}>
                              <ExternalLink className="h-3.5 w-3.5" />
                            </Button>
                          </Link>
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="px-4 pb-4 space-y-2">
                        <div className="flex items-center gap-2">
                          <Link
                            to={`/customers/${task.customer.id}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-semibold text-sm hover:underline"
                          >
                            {customerDisplayName(task.customer)}
                          </Link>
                          <CustomerTypeBadge type={task.customer.customer_type} />
                        </div>
                        {(task.customer.cnp || task.customer.cui) && (
                          <p className="text-xs text-muted-foreground font-mono">
                            {task.customer.customer_type === 'business' ? 'CUI' : 'CNP'}:{' '}
                            {task.customer.customer_type === 'business'
                              ? task.customer.cui
                              : task.customer.cnp}
                          </p>
                        )}
                        {task.customer.phone && (
                          <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                            <Phone className="h-3 w-3 shrink-0" />
                            <a href={`tel:${task.customer.phone}`} className="hover:underline">
                              {task.customer.phone}
                            </a>
                          </p>
                        )}
                        {task.customer.email && (
                          <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                            <Mail className="h-3 w-3 shrink-0" />
                            <a
                              href={`mailto:${task.customer.email}`}
                              className="hover:underline truncate"
                            >
                              {task.customer.email}
                            </a>
                          </p>
                        )}
                        {task.customer.city && (
                          <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                            <MapPin className="h-3 w-3 shrink-0" />
                            {task.customer.city}
                            {task.customer.county ? `, ${task.customer.county}` : ''}
                          </p>
                        )}
                        {task.customer.lead_status && (
                          <div className="pt-1">
                            <Badge variant="outline" className="rounded-md text-[10px]">
                              {task.customer.lead_status}
                            </Badge>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  )}

                  {/* Car Card */}
                  {task.car && (
                    <Card className="relative">
                      <CardHeader className="pb-2 pt-4 px-4">
                        <CardTitle className="text-sm font-medium text-muted-foreground flex items-center justify-between">
                          <span className="flex items-center gap-1.5">
                            <Car className="h-4 w-4" /> Mașină
                          </span>
                          <Link
                            to={`/cars/${task.car?.id}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label="Deschide detalii mașină"
                          >
                            <Button variant="ghost" size="icon" className="h-6 w-6" tabIndex={-1}>
                              <ExternalLink className="h-3.5 w-3.5" />
                            </Button>
                          </Link>
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="px-4 pb-4 space-y-2">
                        <div className="flex items-start gap-3">
                          {task.car.primary_image_url ? (
                            <img
                              src={task.car.primary_image_url}
                              alt={`${task.car.make} ${task.car.model}`}
                              className="w-16 h-12 rounded-md object-cover shrink-0 border"
                            />
                          ) : (
                            <div className="w-16 h-12 rounded-md bg-muted flex items-center justify-center shrink-0 border">
                              <Car className="h-5 w-5 text-muted-foreground" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <Link
                              to={`/cars/${task.car.id}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-semibold text-sm hover:underline"
                            >
                              {task.car.make} {task.car.model}{' '}
                              {task.car.year ? `(${task.car.year})` : ''}
                            </Link>
                            {(task.car.horsepower ||
                              task.car.transmission ||
                              task.car.fuel_type) && (
                              <p className="text-xs text-muted-foreground mt-0.5">
                                {[
                                  task.car.horsepower ? `${task.car.horsepower} CP` : null,
                                  task.car.transmission,
                                  task.car.fuel_type,
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </p>
                            )}
                          </div>
                        </div>
                        <div className="space-y-1.5 pt-1">
                          {task.car.stock_number && (
                            <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                              <Hash className="h-3 w-3 shrink-0" /> Stoc: {task.car.stock_number}
                            </p>
                          )}
                          {task.car.mileage != null && (
                            <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                              <Gauge className="h-3 w-3 shrink-0" />{' '}
                              {task.car.mileage.toLocaleString('ro-RO')} km
                            </p>
                          )}
                          {task.car.list_price != null && (
                            <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                              <StickyNote className="h-3 w-3 shrink-0" />{' '}
                              {new Intl.NumberFormat('ro-RO', {
                                style: 'currency',
                                currency: 'EUR',
                                minimumFractionDigits: 0,
                              }).format(task.car.list_price)}
                            </p>
                          )}
                        </div>
                        {(task.car.status || task.car.vehicle_condition) && (
                          <div className="flex items-center gap-1.5 pt-1">
                            {task.car.status && <CarStatusBadge status={task.car.status} />}
                            {task.car.vehicle_condition && (
                              <Badge variant="outline" className="rounded-md text-[10px]">
                                {task.car.vehicle_condition === 'new' ? 'Nou' : 'Second-hand'}
                              </Badge>
                            )}
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  )}
                </div>
              )}

              {/* Row 2: Status/Priority + Assignment */}
              <div className="grid gap-4 md:grid-cols-2">
                {/* Status / Priority / Due date */}
                <Card>
                  <CardContent className="p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-muted-foreground">Status</span>
                      <TaskStatusBadge status={task.status} />
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-muted-foreground">Prioritate</span>
                      <TaskPriorityBadge priority={task.priority} />
                    </div>
                    {task.due_date && (
                      <div className="flex items-center justify-between">
                        <span className="text-sm text-muted-foreground">Scadență</span>
                        <span
                          className={`text-sm font-medium ${isOverdue ? 'text-red-700 dark:text-red-400' : ''}`}
                        >
                          {safeFormat(task.due_date, 'dd MMM yyyy')}
                        </span>
                      </div>
                    )}
                    {task.completed_at && (
                      <div className="flex items-center justify-between">
                        <span className="text-sm text-muted-foreground">Finalizat</span>
                        <span className="text-sm font-medium">
                          {safeFormat(task.completed_at, 'dd MMM yyyy')}
                        </span>
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Assignment */}
                <Card>
                  <CardHeader className="pb-2 pt-4 px-4">
                    <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-1.5">
                      <User className="h-4 w-4" /> Asignare
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="px-4 pb-4 space-y-2">
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">Asignat la</span>
                      <span className="font-medium">
                        {task.task_assignees?.length > 0
                          ? formatAssigneeNames(task.task_assignees, 5)
                          : task.assigned_profile?.full_name || EMPTY}
                      </span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">Creat de</span>
                      <span className="font-medium">{task.creator?.full_name || EMPTY}</span>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </div>
          </TabsContent>

          {/* ─── TAB: Descriere ─── */}
          <TabsContent
            value="description"
            className="flex-1 min-h-0 overflow-auto data-[state=inactive]:hidden"
          >
            <Card>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base flex items-center gap-2">
                    <AlignLeft className="h-4 w-4" /> Descriere
                  </CardTitle>
                  {!isEditingDesc && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-muted-foreground"
                      disabled={
                        !canEditTask(
                          task as unknown as TaskWithRelations,
                          profile?.id || '',
                          isOwner,
                          ownerIds
                        )
                      }
                      onClick={() => {
                        setDescDraft(task.description || '');
                        setIsEditingDesc(true);
                      }}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              </CardHeader>
              <CardContent>
                {isEditingDesc ? (
                  <div className="space-y-3">
                    <Textarea
                      value={descDraft}
                      onChange={(e) => setDescDraft(e.target.value)}
                      placeholder="Adaugă o descriere..."
                      className="min-h-[120px] resize-y"
                      autoFocus
                    />
                    <div className="flex items-center gap-2 justify-end">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setIsEditingDesc(false)}
                        disabled={isSavingDesc}
                      >
                        Anulează
                      </Button>
                      <Button size="sm" onClick={handleSaveDescription} disabled={isSavingDesc}>
                        {isSavingDesc && <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />}
                        Salvează
                      </Button>
                    </div>
                  </div>
                ) : task.description ? (
                  <p className="text-sm whitespace-pre-line break-words leading-relaxed">
                    {task.description}
                  </p>
                ) : (
                  <p className="text-sm text-muted-foreground text-center py-8">Nicio descriere.</p>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* ─── TAB: Comentarii ─── */}
          <TabsContent
            value="comments"
            className="flex-1 min-h-0 overflow-auto data-[state=inactive]:hidden"
          >
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <MessageSquare className="h-4 w-4" /> Comentarii
                </CardTitle>
              </CardHeader>
              <CardContent>
                <TaskComments taskId={task.id} />
              </CardContent>
            </Card>
          </TabsContent>

          {/* ─── TAB: Atașamente ─── */}
          <TabsContent
            value="attachments"
            className="flex-1 min-h-0 overflow-auto data-[state=inactive]:hidden"
          >
            <TaskAttachments taskId={task.id} />
          </TabsContent>

          {/* ─── TAB: Istoric ─── */}

          {/* ─── TAB: Activitate (mobile only) ─── */}
          <TabsContent
            value="activity"
            className="flex-1 min-h-0 overflow-auto data-[state=inactive]:hidden lg:hidden"
          >
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <History className="h-4 w-4" />
                  Istoric Activitate
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ActivityTimeline entries={activityLog} formatDate={safeFormat} />
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>

      {/* Right Sidebar (desktop only) */}
      <div className="hidden lg:flex lg:flex-col w-96 shrink-0 gap-4 overflow-auto">
        {/* Quick Actions */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Acțiuni Rapide</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <Button
              variant="outline"
              size="sm"
              className="w-full justify-start"
              disabled={
                !canEditTask(
                  task as unknown as TaskWithRelations,
                  profile?.id || '',
                  isOwner,
                  ownerIds
                )
              }
              onClick={() => navigate(`/tasks/${task.id}/edit`)}
            >
              <Pencil className="h-4 w-4 mr-2" /> Editează
            </Button>
            {task.status !== 'completed' &&
              task.status !== 'cancelled' &&
              canCompleteTask(task as unknown as TaskWithRelations, profile?.id || '', isOwner) && (
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full justify-start"
                  onClick={handleComplete}
                  disabled={isStatusChanging}
                >
                  <CheckCircle2 className="h-4 w-4 mr-2" /> Finalizează
                </Button>
              )}
            <Separator />
            <Button
              variant="destructive"
              size="sm"
              className="w-full justify-start"
              disabled={
                !canDeleteTask(task as unknown as TaskWithRelations, profile?.id || '', isOwner)
              }
              onClick={() => setDeleteOpen(true)}
            >
              <Trash2 className="h-4 w-4 mr-2" /> Șterge
            </Button>
          </CardContent>
        </Card>

        {/* Activity History — customer-style simple dots timeline */}
        <Card className="flex-1 flex flex-col min-h-0 overflow-hidden">
          <CardHeader className="pb-3 shrink-0">
            <CardTitle className="text-base flex items-center gap-2">
              <History className="h-4 w-4" />
              Istoric Activitate
            </CardTitle>
          </CardHeader>
          <CardContent className="flex-1 overflow-auto pb-4">
            <ActivityTimeline entries={activityLog} formatDate={safeFormat} />
          </CardContent>
        </Card>
      </div>

      {/* Delete Confirmation */}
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
              Ești sigur că vrei să ștergi task-ul <strong>{task.title}</strong>? Acțiunea nu poate
              fi anulată. Toate comentariile, atașamentele și istoricul asociat vor fi șterse.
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
    </div>
  );
}

// Helper component
function DetailRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between py-1.5">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className="text-sm font-medium text-right max-w-[60%]">{children}</span>
    </div>
  );
}

const DOT_COLORS: Record<string, string> = {
  completed: 'bg-green-500',
  status_changed: 'bg-blue-500',
  assigned: 'bg-purple-500',
  created: 'bg-emerald-500',
  comment_added: 'bg-amber-500',
  attachment_added: 'bg-cyan-500',
  deleted: 'bg-red-500',
};

function ActivityTimeline({
  entries,
  formatDate,
}: {
  entries: {
    id: string;
    action: string;
    description: string | null;
    created_at: string;
    changer?: { full_name: string } | null;
  }[];
  formatDate: (d: string | null | undefined, fmt: string) => string;
}) {
  if (entries.length === 0) {
    return (
      <p className="text-sm text-muted-foreground text-center py-8">
        Nicio activitate înregistrată.
      </p>
    );
  }
  return (
    <div className="relative pl-6 space-y-4">
      <div className="absolute left-2 top-2 bottom-2 w-px bg-border" />
      {entries.map((entry) => (
        <div key={entry.id} className="relative flex items-start gap-3">
          <div
            className={`absolute -left-6 top-1.5 h-2.5 w-2.5 rounded-full border-2 border-background ${DOT_COLORS[entry.action] ?? 'bg-muted-foreground'}`}
          />
          <div className="flex-1 min-w-0">
            <p className="text-sm">{entry.description ?? entry.action}</p>
            <p className="text-xs text-muted-foreground">
              {entry.changer?.full_name ? <span>{entry.changer.full_name} &middot; </span> : null}
              {formatDate(entry.created_at, 'dd MMM yyyy, HH:mm')}
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}
