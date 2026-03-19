import {
  ArrowLeft,
  Calendar,
  CalendarClock,
  Car,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  Handshake,
  History,
  ListTodo,
  MessageSquare,
  Pencil,
  Phone,
  Plus,
  StickyNote,
  Target,
  Trash2,
  TrendingUp,
  User as UserIcon,
  X,
} from 'lucide-react';
import { Fragment, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { CustomerCommunicationTab } from '@/components/customers/CustomerCommunicationTab';
import { PipelineStageBadge } from '@/components/pipeline/PipelineStageBadge';
import { TaskFormDialog } from '@/components/tasks/TaskFormDialog';
import { TaskViewDialog } from '@/components/tasks/TaskViewDialog';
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
import { useAuth } from '@/hooks/useAuth';
import { useDealActivityLog } from '@/hooks/useDealActivityLog';
import { useDealNotes } from '@/hooks/useDealNotes';
import {
  DEAL_PRIORITIES,
  LEAD_SOURCES,
  PIPELINE_STAGES,
  type PipelineDeal,
  usePipeline,
} from '@/hooks/usePipeline';
import { TASK_PRIORITIES, TASK_TYPES, type TaskWithRelations, useTasks } from '@/hooks/useTasks';
import { cn, safeFormatDate } from '@/lib/utils';

const EmptyState = ({ icon: Icon, message }: { icon: React.ElementType; message: string }) => (
  <div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
    <Icon className="h-8 w-8 mb-2 opacity-50" />
    <p className="text-sm">{message}</p>
  </div>
);

/**
 * Returns whether a deal's follow-up date is overdue (open deal + past date).
 */
function isFollowUpOverdue(stage: string | null, followUpDate: string | null): boolean {
  if (!followUpDate) return false;
  const isOpen = stage !== 'castigat' && stage !== 'pierdut';
  const fDate = new Date(followUpDate);
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return isOpen && fDate < now;
}

const VALID_TABS = ['info', 'notes', 'tasks', 'comunicare', 'activity'];

const DealDetailPage = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { profile } = useAuth();

  // Hash-based tab navigation
  const hashTab = location.hash.replace('#', '');
  const activeTab = VALID_TABS.includes(hashTab) ? hashTab : 'info';
  const changeTab = (val: string) => navigate(`#${val}`, { replace: true });

  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [newNote, setNewNote] = useState('');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingNoteContent, setEditingNoteContent] = useState('');
  const [isTaskFormOpen, setIsTaskFormOpen] = useState(false);
  const [viewTask, setViewTask] = useState<TaskWithRelations | null>(null);

  const { deals, isLoading, updateStage, deleteDeal } = usePipeline({ showClosed: true });
  const deal = deals.find((d) => d.id === id) || null;

  const {
    notes: dealNotes,
    isLoading: notesLoading,
    addNote,
    updateNote,
    deleteNote,
  } = useDealNotes(id || null);
  const { data: activityLog = [] } = useDealActivityLog(id);

  const {
    tasks: dealTasks,
    addTask,
    updateTask,
  } = useTasks({
    customerId: deal?.customer_id,
    carId: deal?.car_id,
  });

  const handleDelete = async () => {
    if (!deal) return;
    try {
      await deleteDeal.mutateAsync(deal.id);
      toast.success('Lead șters cu succes!');
      navigate('/pipeline');
    } catch {
      toast.error('Eroare la ștergerea lead-ului');
    }
  };

  const handleStageChange = (stage: string) => {
    if (!deal) return;
    updateStage.mutate({ id: deal.id, stage });
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!deal) {
    return <ErrorCard message="Lead-ul nu a fost găsit." onRetry={() => navigate('/pipeline')} />;
  }

  const getCustomerName = (d: PipelineDeal) => {
    if (!d.customer) return '—';
    if (d.customer.customer_type === 'business') return d.customer.company_name || '—';
    return `${d.customer.first_name || ''} ${d.customer.last_name || ''}`.trim() || '—';
  };

  const getCarInfo = (d: PipelineDeal) => {
    if (!d.car) return null;
    return `${d.car.make} ${d.car.model} (${d.car.year})`;
  };

  const _getStageLabel = (stage: string | null) =>
    PIPELINE_STAGES.find((s) => s.value === stage)?.label || stage || '—';

  const getSourceLabel = (source: string | null) =>
    LEAD_SOURCES.find((s) => s.value === source)?.label || source || '—';

  const getPriorityLabel = (priority: string | null) =>
    DEAL_PRIORITIES.find((p) => p.value === priority)?.label || priority || '—';

  const getPriorityColor = (priority: string | null) => {
    switch (priority) {
      case 'high':
        return 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300';
      case 'medium':
        return 'bg-yellow-100 text-yellow-800 dark:bg-yellow-950 dark:text-yellow-300';
      case 'low':
        return 'bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-300';
      default:
        return '';
    }
  };

  const weightedValue = (deal.expected_price || 0) * ((deal.probability_percentage || 0) / 100);
  const activeTasks = dealTasks.filter((t) => t.status !== 'completed' && t.status !== 'cancelled');

  return (
    <div className="flex gap-6 lg:h-[calc(100vh-100px)]">
      {/* Left: Main Content */}
      <div className="flex-1 min-w-0 flex flex-col gap-6 overflow-auto lg:overflow-hidden">
        {/* Back button */}
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate('/pipeline')}
          className="gap-2 shrink-0 self-start"
        >
          <ArrowLeft className="h-4 w-4" />
          Înapoi la lead-uri
        </Button>

        {/* Header Card */}
        <Card className="shrink-0">
          <CardContent className="p-4 sm:p-6 pt-4 sm:pt-6">
            <div className="space-y-2">
              {/* Top row */}
              <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <Handshake className="h-5 w-5 text-muted-foreground" />
                  <h1 className="text-lg font-bold">{deal.deal_name}</h1>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <Select
                    value={deal.stage || 'nou'}
                    onValueChange={handleStageChange}
                    disabled={updateStage.isPending}
                  >
                    <SelectTrigger
                      className="w-auto min-w-[140px] h-8 text-sm"
                      aria-label="Etapă deal"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {PIPELINE_STAGES.map((s) => {
                        const dotColors: Record<string, string> = {
                          slate: 'bg-slate-500',
                          blue: 'bg-blue-500',
                          cyan: 'bg-cyan-500',
                          yellow: 'bg-yellow-500',
                          amber: 'bg-amber-500',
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
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8"
                    onClick={() => navigate(`/pipeline/deals/${deal.id}/edit`)}
                  >
                    <Pencil className="h-3.5 w-3.5 mr-1.5" />
                    Editează
                  </Button>
                  <Button
                    variant="destructive"
                    size="icon"
                    className="h-8 w-8"
                    onClick={() => setShowDeleteDialog(true)}
                    aria-label="Șterge lead"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>

              {/* Customer + Car info */}
              <div className="flex flex-col gap-1 text-sm text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <UserIcon className="h-3.5 w-3.5 shrink-0" />
                  {deal.customer ? (
                    <Link
                      to={`/customers/${deal.customer.id}`}
                      className="hover:underline text-left"
                    >
                      {getCustomerName(deal)}
                    </Link>
                  ) : (
                    <span>{getCustomerName(deal)}</span>
                  )}
                </span>
                {deal.car && (
                  <span className="flex items-center gap-1.5">
                    <Car className="h-3.5 w-3.5 shrink-0" />
                    <Link to={`/cars/${deal.car.id}`} className="hover:underline text-left">
                      {getCarInfo(deal)}
                    </Link>
                  </span>
                )}
                {deal.assigned && (
                  <span className="flex items-center gap-1.5">
                    <Target className="h-3.5 w-3.5 shrink-0" />
                    Agent: {deal.assigned.full_name}
                  </span>
                )}
              </div>

              {/* Dates */}
              <div className="flex items-center gap-4 text-xs text-muted-foreground mt-1">
                {deal.created_at && (
                  <span>Creat: {safeFormatDate(deal.created_at, 'dd MMM yyyy')}</span>
                )}
                {deal.stage_changed_at && (
                  <span>
                    Etapă schimbată: {safeFormatDate(deal.stage_changed_at, 'dd MMM yyyy')}
                  </span>
                )}
                {deal.closed_date && (
                  <span>Închis: {safeFormatDate(deal.closed_date, 'dd MMM yyyy')}</span>
                )}
                {deal.follow_up_date &&
                  (() => {
                    const overdue = isFollowUpOverdue(deal.stage, deal.follow_up_date);
                    return (
                      <span
                        className={
                          overdue ? 'text-orange-600 dark:text-orange-400 font-medium' : ''
                        }
                      >
                        Follow-up: {safeFormatDate(deal.follow_up_date, 'dd MMM yyyy')}
                        {overdue && ' (restant)'}
                      </span>
                    );
                  })()}
              </div>
            </div>

            {/* Mini KPIs */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6">
              <div className="rounded-md border bg-muted/30 px-3 py-2 text-center">
                <p className="text-lg font-bold">
                  {deal.expected_price != null
                    ? `${deal.expected_price.toLocaleString('ro-RO')} €`
                    : '—'}
                </p>
                <p className="text-xs text-muted-foreground">Valoare estimată</p>
              </div>
              <div className="rounded-md border bg-muted/30 px-3 py-2 text-center">
                <p className="text-lg font-bold">{deal.probability_percentage ?? 0}%</p>
                <p className="text-xs text-muted-foreground">Probabilitate</p>
              </div>
              <div className="rounded-md border bg-muted/30 px-3 py-2 text-center">
                <p className="text-lg font-bold">
                  {weightedValue > 0
                    ? `${Math.round(weightedValue).toLocaleString('ro-RO')} €`
                    : '—'}
                </p>
                <p className="text-xs text-muted-foreground">Valoare ponderată</p>
              </div>
              <div className="rounded-md border bg-muted/30 px-3 py-2 text-center">
                {notesLoading ? (
                  <Skeleton className="h-7 w-8 mx-auto" />
                ) : (
                  <p className="text-lg font-bold">{dealNotes?.length || 0}</p>
                )}
                <p className="text-xs text-muted-foreground">Notițe</p>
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
                <SelectItem value="info">
                  <span className="flex items-center gap-2">
                    <StickyNote className="h-4 w-4" />
                    Informații
                  </span>
                </SelectItem>
                <SelectItem value="notes">
                  <span className="flex items-center gap-2">
                    <MessageSquare className="h-4 w-4" />
                    Note
                  </span>
                </SelectItem>
                <SelectItem value="tasks">
                  <span className="flex items-center gap-2">
                    <ListTodo className="h-4 w-4" />
                    Taskuri ({activeTasks.length})
                  </span>
                </SelectItem>
                {deal.customer_id && (
                  <SelectItem value="comunicare">
                    <span className="flex items-center gap-2">
                      <Phone className="h-4 w-4" />
                      Comunicare
                    </span>
                  </SelectItem>
                )}
                <SelectItem value="activity" className="lg:hidden">
                  <span className="flex items-center gap-2">
                    <History className="h-4 w-4" />
                    Activitate
                  </span>
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
          {/* Desktop: tabs */}
          <TabsList className="w-full justify-start overflow-x-auto shrink-0 gap-1 hidden sm:flex">
            <TabsTrigger value="info" className="gap-1.5 px-3">
              <StickyNote className="h-4 w-4" />
              Informații
            </TabsTrigger>
            <TabsTrigger value="notes" className="gap-1.5 px-3">
              <MessageSquare className="h-4 w-4" />
              Note
            </TabsTrigger>
            <TabsTrigger value="tasks" className="gap-1.5 px-3">
              <ListTodo className="h-4 w-4" />
              Taskuri ({activeTasks.length})
            </TabsTrigger>
            {deal.customer_id && (
              <TabsTrigger value="comunicare" className="gap-1.5 px-3">
                <Phone className="h-4 w-4" />
                Comunicare
              </TabsTrigger>
            )}
            <TabsTrigger value="activity" className="gap-1.5 px-3 lg:hidden">
              <History className="h-4 w-4" />
              Activitate
            </TabsTrigger>
          </TabsList>

          {/* Info Tab */}
          <TabsContent
            value="info"
            className="flex-1 min-h-0 overflow-auto data-[state=inactive]:hidden"
          >
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Detalii Lead</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Stage */}
                  <div className="space-y-1">
                    <p className="text-xs text-muted-foreground font-medium">Etapă</p>
                    <PipelineStageBadge stage={deal.stage} />
                  </div>
                  {/* Priority */}
                  <div className="space-y-1">
                    <p className="text-xs text-muted-foreground font-medium">Prioritate</p>
                    {deal.priority ? (
                      <Badge className={`rounded-md ${getPriorityColor(deal.priority)}`}>
                        {getPriorityLabel(deal.priority)}
                      </Badge>
                    ) : (
                      <span className="text-sm">—</span>
                    )}
                  </div>
                  {/* Source */}
                  <div className="space-y-1">
                    <p className="text-xs text-muted-foreground font-medium">Sursă</p>
                    <p className="text-sm">{getSourceLabel(deal.source)}</p>
                  </div>
                  {/* Expected Price */}
                  <div className="space-y-1">
                    <p className="text-xs text-muted-foreground font-medium">Valoare estimată</p>
                    <p className="text-sm">
                      {deal.expected_price != null
                        ? `${deal.expected_price.toLocaleString('ro-RO')} €`
                        : '—'}
                    </p>
                  </div>
                  {/* Probability */}
                  <div className="space-y-1">
                    <p className="text-xs text-muted-foreground font-medium">Probabilitate</p>
                    <p className="text-sm">{deal.probability_percentage ?? 0}%</p>
                  </div>
                  {/* Agent */}
                  <div className="space-y-1">
                    <p className="text-xs text-muted-foreground font-medium">Agent responsabil</p>
                    <p className="text-sm">{deal.assigned?.full_name || '—'}</p>
                  </div>
                </div>

                {/* Customer Section */}
                {deal.customer && (
                  <>
                    <Separator />
                    <div className="space-y-2">
                      <p className="text-xs text-muted-foreground font-medium">Client asociat</p>
                      <div className="rounded-md border p-3 space-y-1">
                        <div className="flex items-center justify-between">
                          <p className="text-sm font-medium">{getCustomerName(deal)}</p>
                          <Button variant="ghost" size="sm" className="h-7" asChild>
                            <Link to={`/customers/${deal.customer.id}`}>
                              <ExternalLink className="h-3 w-3 mr-1" />
                              Vezi
                            </Link>
                          </Button>
                        </div>
                        <p className="text-xs text-muted-foreground capitalize">
                          {deal.customer.customer_type === 'business'
                            ? 'Persoană juridică'
                            : 'Persoană fizică'}
                        </p>
                      </div>
                    </div>
                  </>
                )}

                {/* Car Section */}
                {deal.car && (
                  <>
                    <Separator />
                    <div className="space-y-2">
                      <p className="text-xs text-muted-foreground font-medium">Mașină asociată</p>
                      <div className="rounded-md border p-3 space-y-1">
                        <div className="flex items-center justify-between">
                          <p className="text-sm font-medium">{getCarInfo(deal)}</p>
                          <Button variant="ghost" size="sm" className="h-7" asChild>
                            <Link to={`/cars/${deal.car.id}`}>
                              <ExternalLink className="h-3 w-3 mr-1" />
                              Vezi
                            </Link>
                          </Button>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          Preț:{' '}
                          {deal.car.list_price
                            ? `${deal.car.list_price.toLocaleString('ro-RO')} €`
                            : '—'}
                        </p>
                      </div>
                    </div>
                  </>
                )}

                {/* Notes/Loss Reason */}
                {deal.notes && (
                  <>
                    <Separator />
                    <div className="space-y-1">
                      <p className="text-xs text-muted-foreground font-medium">Observații</p>
                      <p className="text-sm whitespace-pre-line">{deal.notes}</p>
                    </div>
                  </>
                )}
                {deal.loss_reason && (
                  <>
                    <Separator />
                    <div className="space-y-1">
                      <p className="text-xs text-muted-foreground font-medium">Motiv pierdere</p>
                      <p className="text-sm whitespace-pre-line">{deal.loss_reason}</p>
                    </div>
                  </>
                )}

                {/* Dates */}
                <Separator />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <p className="text-xs text-muted-foreground font-medium">Data creării</p>
                    <p className="text-sm flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5" />
                      {safeFormatDate(deal.created_at, 'dd MMM yyyy, HH:mm') || '—'}
                    </p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs text-muted-foreground font-medium">Ultima actualizare</p>
                    <p className="text-sm flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5" />
                      {safeFormatDate(deal.updated_at, 'dd MMM yyyy, HH:mm') || '—'}
                    </p>
                  </div>
                  {deal.stage_changed_at && (
                    <div className="space-y-1">
                      <p className="text-xs text-muted-foreground font-medium">
                        Etapă schimbată la
                      </p>
                      <p className="text-sm flex items-center gap-1.5">
                        <TrendingUp className="h-3.5 w-3.5" />
                        {safeFormatDate(deal.stage_changed_at, 'dd MMM yyyy, HH:mm') || '—'}
                      </p>
                    </div>
                  )}
                  {deal.closed_date && (
                    <div className="space-y-1">
                      <p className="text-xs text-muted-foreground font-medium">Data închiderii</p>
                      <p className="text-sm flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5" />
                        {safeFormatDate(deal.closed_date, 'dd MMM yyyy') || '—'}
                      </p>
                    </div>
                  )}
                  {deal.follow_up_date &&
                    (() => {
                      const overdue = isFollowUpOverdue(deal.stage, deal.follow_up_date);
                      return (
                        <div className="space-y-1">
                          <p className="text-xs text-muted-foreground font-medium">
                            Data Follow-up
                          </p>
                          <p
                            className={cn(
                              'text-sm flex items-center gap-1.5',
                              overdue && 'text-orange-600 dark:text-orange-400'
                            )}
                          >
                            <CalendarClock className="h-3.5 w-3.5" />
                            {safeFormatDate(deal.follow_up_date, 'dd MMM yyyy') || '—'}
                            {overdue && <span className="text-xs font-medium">(restant)</span>}
                          </p>
                        </div>
                      );
                    })()}
                </div>

                {/* Stage Journey */}
                <Separator />
                <div className="space-y-2">
                  <p className="text-xs text-muted-foreground font-medium">Parcurs Etape</p>
                  <div className="flex items-center gap-1">
                    {PIPELINE_STAGES.filter((s) => s.value !== 'pierdut').map((stage, idx, arr) => {
                      const currentIdx = arr.findIndex((s) => s.value === deal.stage);
                      const isActive = idx <= currentIdx;
                      const isCurrent = stage.value === deal.stage;
                      const isWon = deal.stage === 'castigat';
                      const isLost = deal.stage === 'pierdut';
                      return (
                        <Fragment key={stage.value}>
                          <div className="flex flex-col items-center gap-1">
                            <div
                              className={cn(
                                'h-3 w-3 rounded-full border-2',
                                isCurrent
                                  ? isWon
                                    ? 'bg-green-500 border-green-500'
                                    : isLost
                                      ? 'bg-red-500 border-red-500'
                                      : 'bg-primary border-primary'
                                  : isActive
                                    ? 'bg-primary/60 border-primary/60'
                                    : 'bg-muted border-border'
                              )}
                            />
                            <span
                              className={cn(
                                'text-[10px]',
                                isCurrent ? 'font-medium text-foreground' : 'text-muted-foreground'
                              )}
                            >
                              {stage.label}
                            </span>
                          </div>
                          {idx < arr.length - 1 && (
                            <div
                              className={cn(
                                'flex-1 h-0.5 -mt-4',
                                isActive && idx < currentIdx ? 'bg-primary/60' : 'bg-border'
                              )}
                            />
                          )}
                        </Fragment>
                      );
                    })}
                  </div>
                  {deal.stage === 'pierdut' && (
                    <div className="flex items-center gap-1.5 mt-1">
                      <div className="h-3 w-3 rounded-full bg-red-500 border-2 border-red-500" />
                      <span className="text-[10px] font-medium text-red-600 dark:text-red-400">
                        Pierdut
                      </span>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Notes Tab */}
          <TabsContent
            value="notes"
            className="flex-1 min-h-0 overflow-auto data-[state=inactive]:hidden"
          >
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Note</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 px-4 sm:px-6">
                {/* Add note form */}
                <div className="space-y-2">
                  <Textarea
                    value={newNote}
                    onChange={(e) => setNewNote(e.target.value)}
                    placeholder="Scrie o notă..."
                    rows={3}
                  />
                  <div className="flex justify-end">
                    <Button
                      size="sm"
                      disabled={!newNote.trim() || addNote.isPending}
                      onClick={() => {
                        if (!newNote.trim()) return;
                        addNote.mutate(newNote.trim(), {
                          onSuccess: () => setNewNote(''),
                        });
                      }}
                    >
                      {addNote.isPending ? 'Se adaugă...' : 'Adaugă notă'}
                    </Button>
                  </div>
                </div>

                <Separator />

                {/* Notes list */}
                {dealNotes.length === 0 ? (
                  <EmptyState icon={MessageSquare} message="Nicio notă pentru acest lead." />
                ) : (
                  <div className="space-y-3">
                    {dealNotes.map((note) => (
                      <div
                        key={note.id}
                        className="rounded-md border p-3 space-y-2 overflow-hidden"
                      >
                        {editingNoteId === note.id ? (
                          <div className="space-y-2">
                            <Textarea
                              value={editingNoteContent}
                              onChange={(e) => setEditingNoteContent(e.target.value)}
                              rows={3}
                            />
                            <div className="flex gap-2 justify-end">
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-7"
                                onClick={() => setEditingNoteId(null)}
                              >
                                <X className="h-3 w-3 mr-1" />
                                Anulează
                              </Button>
                              <Button
                                size="sm"
                                className="h-7"
                                disabled={!editingNoteContent.trim() || updateNote.isPending}
                                onClick={() => {
                                  updateNote.mutate(
                                    { noteId: note.id, content: editingNoteContent.trim() },
                                    { onSuccess: () => setEditingNoteId(null) }
                                  );
                                }}
                              >
                                <Check className="h-3 w-3 mr-1" />
                                {updateNote.isPending ? 'Se salvează...' : 'Salvează'}
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <p className="text-sm whitespace-pre-line break-words">{note.content}</p>
                        )}
                        <div className="flex items-center justify-between text-xs text-muted-foreground">
                          <span>
                            {note.author?.full_name || 'Necunoscut'} &middot;{' '}
                            {safeFormatDate(note.created_at, 'dd MMM yyyy, HH:mm')}
                            {note.updated_at && note.updated_at !== note.created_at && ' (editat)'}
                          </span>
                          {note.created_by === profile?.id && editingNoteId !== note.id && (
                            <div className="flex gap-1">
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-6 px-2"
                                onClick={() => {
                                  setEditingNoteId(note.id);
                                  setEditingNoteContent(note.content);
                                }}
                              >
                                <Pencil className="h-3 w-3 mr-1" />
                                Editează
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-6 px-2 text-destructive hover:text-destructive"
                                onClick={() => deleteNote.mutate(note.id)}
                                disabled={deleteNote.isPending}
                              >
                                <Trash2 className="h-3 w-3 mr-1" />
                                Șterge
                              </Button>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Tasks Tab */}
          <TabsContent
            value="tasks"
            className="flex-1 min-h-0 overflow-auto data-[state=inactive]:hidden"
          >
            <Card>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base flex items-center gap-2">
                    <ListTodo className="h-4 w-4" />
                    Taskuri
                  </CardTitle>
                  <Button size="sm" variant="outline" onClick={() => setIsTaskFormOpen(true)}>
                    <Plus className="h-4 w-4 mr-1" />
                    Adaugă task
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                {activeTasks.length === 0 ? (
                  <EmptyState icon={ListTodo} message="Niciun task pentru acest lead." />
                ) : (
                  <div className="space-y-2">
                    {activeTasks.map((task) => {
                      const priorityInfo = TASK_PRIORITIES.find((p) => p.value === task.priority);
                      const typeLabel = TASK_TYPES.find((tp) => tp.value === task.task_type)?.label;
                      return (
                        <div
                          key={task.id}
                          role="button"
                          tabIndex={0}
                          className="flex w-full items-center justify-between gap-3 rounded-md border p-3 hover:bg-muted/50 transition-colors cursor-pointer text-left"
                          onClick={() => setViewTask(task)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setViewTask(task);
                            }
                          }}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm font-medium">{task.title}</span>
                              {typeLabel && (
                                <Badge variant="outline" className="text-xs">
                                  {typeLabel}
                                </Badge>
                              )}
                            </div>
                            <div className="flex items-center gap-2 mt-1 text-xs text-muted-foreground">
                              {task.due_date && (
                                <span className="flex items-center gap-1">
                                  <Calendar className="h-3 w-3" />
                                  {safeFormatDate(task.due_date, 'dd MMM yyyy')}
                                </span>
                              )}
                              {task.assigned_profile && (
                                <span className="flex items-center gap-1">
                                  <UserIcon className="h-3 w-3" />
                                  {task.assigned_profile.full_name}
                                </span>
                              )}
                            </div>
                            {task.description && (
                              <p className="text-xs text-muted-foreground mt-1 line-clamp-1">
                                {task.description}
                              </p>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            {priorityInfo && (
                              <Badge variant="outline" className="text-xs">
                                {priorityInfo.label}
                              </Badge>
                            )}
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 w-7 p-0 text-green-600 hover:text-green-700 hover:bg-green-50"
                              onClick={(e) => {
                                e.stopPropagation();
                                updateTask.mutate({ id: task.id, status: 'completed' });
                              }}
                            >
                              <CheckCircle2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Communication Tab */}
          {deal.customer_id && (
            <TabsContent
              value="comunicare"
              className="flex-1 min-h-0 overflow-auto data-[state=inactive]:hidden"
            >
              <CustomerCommunicationTab customerId={deal.customer_id} />
            </TabsContent>
          )}

          {/* Activity Tab (mobile/tablet only) */}
          <TabsContent
            value="activity"
            className="flex-1 min-h-0 flex flex-col data-[state=inactive]:hidden lg:hidden"
          >
            <Card className="flex flex-col min-h-[350px] max-h-[60vh]">
              <CardHeader className="pb-3 shrink-0">
                <CardTitle className="text-base flex items-center gap-2">
                  <History className="h-4 w-4" />
                  Istoric Activitate
                </CardTitle>
              </CardHeader>
              <CardContent className="flex-1 overflow-auto">
                {activityLog.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-8">
                    Nicio activitate înregistrată.
                  </p>
                ) : (
                  <ActivityTimeline entries={activityLog} />
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>

      {/* Right Sidebar (desktop only) */}
      <div className="hidden lg:flex lg:flex-col w-96 shrink-0 gap-4">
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
              onClick={() => navigate(`/pipeline/deals/${deal.id}/edit`)}
            >
              <Pencil className="h-4 w-4 mr-2" />
              Editează lead
            </Button>
            {deal.customer && (
              <Button variant="outline" size="sm" className="w-full justify-start" asChild>
                <Link to={`/customers/${deal.customer.id}`}>
                  <UserIcon className="h-4 w-4 mr-2" />
                  Vezi client
                </Link>
              </Button>
            )}
            {deal.car && (
              <Button variant="outline" size="sm" className="w-full justify-start" asChild>
                <Link to={`/cars/${deal.car.id}`}>
                  <Car className="h-4 w-4 mr-2" />
                  Vezi mașină
                </Link>
              </Button>
            )}
          </CardContent>
        </Card>

        {/* Activity Log */}
        <Card className="flex-1 flex flex-col min-h-0 overflow-hidden">
          <CardHeader className="pb-3 shrink-0">
            <CardTitle className="text-base flex items-center gap-2">
              <History className="h-4 w-4" />
              Istoric Activitate
            </CardTitle>
          </CardHeader>
          <CardContent className="flex-1 overflow-auto pb-4">
            {activityLog.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-8">
                Nicio activitate înregistrată.
              </p>
            ) : (
              <ActivityTimeline entries={activityLog} />
            )}
          </CardContent>
        </Card>
      </div>

      {/* Delete Confirmation */}
      <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmare ștergere</AlertDialogTitle>
            <AlertDialogDescription>
              Sigur doriți să ștergeți lead-ul <strong>{deal.deal_name}</strong>? Această acțiune nu
              poate fi anulată.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Anulează</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => handleDelete()}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Șterge
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Task Form Dialog */}
      {isTaskFormOpen && (
        <TaskFormDialog
          open={isTaskFormOpen}
          onOpenChange={setIsTaskFormOpen}
          onSubmit={async (formData) => {
            await addTask.mutateAsync({
              ...formData,
              related_customer_id: deal.customer_id,
              related_car_id: deal.car_id,
              assigned_to: formData.assigned_to,
            });
            setIsTaskFormOpen(false);
          }}
          fixedCustomerId={deal.customer_id}
          fixedCarId={deal.car_id}
        />
      )}

      {/* Task View Dialog */}
      {viewTask && (
        <TaskViewDialog
          task={viewTask}
          open={!!viewTask}
          onOpenChange={(open) => !open && setViewTask(null)}
        />
      )}
    </div>
  );
};

/* Activity Timeline — shared between mobile tab and desktop sidebar */
function ActivityTimeline({
  entries,
}: {
  entries: Array<{
    id: string;
    action_type: string;
    entity_type: string | null;
    description: string | null;
    user_name: string | null;
    created_at: string | null;
  }>;
}) {
  return (
    <div className="relative pl-6 space-y-4">
      <div className="absolute left-2 top-2 bottom-2 w-px bg-border" />
      {entries.map((entry) => {
        const dotColor = entry.action_type.includes('stage')
          ? 'bg-blue-500'
          : entry.action_type.includes('note')
            ? 'bg-purple-500'
            : entry.action_type.includes('created')
              ? 'bg-green-500'
              : entry.action_type.includes('deleted')
                ? 'bg-red-500'
                : 'bg-muted-foreground';
        return (
          <div key={entry.id} className="relative flex items-start gap-3">
            <div
              className={`absolute -left-6 top-1.5 h-2.5 w-2.5 rounded-full border-2 border-background ${dotColor}`}
            />
            <div className="flex-1 min-w-0">
              <p className="text-sm">{entry.description}</p>
              <p className="text-xs text-muted-foreground">
                {entry.user_name && <span>{entry.user_name} &middot; </span>}
                {safeFormatDate(entry.created_at, 'dd MMM yyyy, HH:mm')}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default DealDetailPage;
