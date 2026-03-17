import { useQuery } from '@tanstack/react-query';
import { addMinutes, format } from 'date-fns';
import { ro } from 'date-fns/locale';
import {
  Activity,
  ArrowLeft,
  Briefcase,
  Building2,
  Calendar,
  Car,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Copy,
  CreditCard,
  ExternalLink,
  FileText,
  Gauge,
  HandCoins,
  Hash,
  ListTodo,
  Loader2,
  Mail,
  MapPin,
  MessageSquare,
  Pencil,
  Phone,
  Plus,
  Printer,
  RefreshCw,
  ShieldCheck,
  StickyNote,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { CarStatusBadge } from '@/components/cars/CarStatusBadge';
import { CustomerTypeBadge } from '@/components/customers/CustomerTypeBadge';
import { CustomerStatusBadge } from '@/components/customers/LeadStatusBadge';
import { TaskFormDialog } from '@/components/tasks/TaskFormDialog';
import { TaskViewDialog } from '@/components/tasks/TaskViewDialog';
import { TestDriveActivityLog } from '@/components/test-drives/TestDriveActivityLog';
import { TestDriveChecklistCard } from '@/components/test-drives/TestDriveChecklist';
import { TestDriveDocumentsCard } from '@/components/test-drives/TestDriveDocuments';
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
import { DateTimePicker } from '@/components/ui/date-time-picker';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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
import {
  useCreateTestDrive,
  useDeleteTestDrive,
  useTestDriveById,
  useUpdateTestDrive,
  useUpdateTestDriveInterested,
  useUpdateTestDriveStatus,
} from '@/hooks/useAllTestDrives';
import { useAuth } from '@/hooks/useAuth';
import { TASK_PRIORITIES, TASK_TYPES, type TaskWithRelations, useTasks } from '@/hooks/useTasks';
import { parseChecklist, useLogTestDriveActivity } from '@/hooks/useTestDriveExtras';
import { type TestDriveNote, useTestDriveNotes } from '@/hooks/useTestDriveNotes';
import { supabase } from '@/integrations/supabase/client';

const EMPTY = '—';

const VALID_TABS = ['overview', 'checklist', 'notes', 'documents', 'tasks', 'activity'];

const TAB_LABELS: Record<string, string> = {
  overview: 'Sumar',
  checklist: 'Verificări',
  notes: 'Note & Feedback',
  documents: 'Documente',
  tasks: 'Task-uri',
  activity: 'Activitate',
};

const safeFormat = (dateStr: string | null | undefined, fmt: string): string => {
  if (!dateStr) return EMPTY;
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return EMPTY;
  return format(d, fmt, { locale: ro });
};

const getStatusBadge = (status: string | null) => {
  switch (status) {
    case 'in_progress':
      return (
        <Badge
          variant="outline"
          className="rounded-md bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800"
        >
          În desfășurare
        </Badge>
      );
    case 'completed':
      return (
        <Badge
          variant="outline"
          className="rounded-md bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800"
        >
          Finalizat
        </Badge>
      );
    case 'cancelled':
      return (
        <Badge
          variant="outline"
          className="rounded-md bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800"
        >
          Anulat
        </Badge>
      );
    case 'no_show':
      return (
        <Badge
          variant="outline"
          className="rounded-md bg-gray-100 text-gray-700 border-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-700"
        >
          Neprezentat
        </Badge>
      );
    default:
      return (
        <Badge
          variant="outline"
          className="rounded-md bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800"
        >
          Programat
        </Badge>
      );
  }
};

const statusLabels: Record<string, string> = {
  scheduled: 'Programat',
  in_progress: 'În desfășurare',
  completed: 'Finalizat',
  cancelled: 'Anulat',
  no_show: 'Neprezentat',
};

const statusOptions = [
  { value: 'scheduled', label: 'Programat' },
  { value: 'in_progress', label: 'În desfășurare' },
  { value: 'completed', label: 'Finalizat' },
  { value: 'cancelled', label: 'Anulat' },
  { value: 'no_show', label: 'Neprezentat' },
];

const transmissionLabel = (t: string | null) => {
  if (!t) return EMPTY;
  if (t.toLowerCase().includes('auto')) return 'Automată';
  if (t.toLowerCase().includes('manual')) return 'Manuală';
  return t;
};

const fuelLabel = (f: string | null) => {
  if (!f) return null;
  const map: Record<string, string> = {
    diesel: 'Diesel',
    petrol: 'Benzină',
    gasoline: 'Benzină',
    electric: 'Electric',
    hybrid: 'Hibrid',
    'plug-in hybrid': 'Plug-in Hibrid',
    lpg: 'GPL',
    cng: 'CNG',
  };
  return map[f.toLowerCase()] || f;
};

export default function TestDriveDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { data: td, isLoading, error } = useTestDriveById(id);
  const updateStatus = useUpdateTestDriveStatus();
  const updateTd = useUpdateTestDrive();
  const deleteTd = useDeleteTestDrive();
  const updateInterested = useUpdateTestDriveInterested();
  const logActivity = useLogTestDriveActivity();
  const createTestDriveMutation = useCreateTestDrive();
  const { profile } = useAuth();

  // Check if a sale exists for same customer + car
  const { data: linkedSale } = useQuery({
    queryKey: ['td-linked-sale', td?.customer_id, td?.car_id],
    queryFn: async () => {
      if (!td?.customer_id || !td?.car_id) return null;
      const { data, error } = await supabase
        .from('sales')
        .select('id, status')
        .eq('customer_id', td.customer_id)
        .eq('car_id', td.car_id)
        .neq('status', 'cancelled')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!td?.customer_id && !!td?.car_id,
  });

  // Notes & Feedback hooks
  const {
    notes: internalNotes,
    isLoading: notesLoading,
    addNote,
    updateNote,
    deleteNote,
  } = useTestDriveNotes(id || null, 'note');
  const {
    notes: feedbackNotes,
    isLoading: feedbackLoading,
    addNote: addFeedback,
    updateNote: updateFeedback,
    deleteNote: deleteFeedback,
  } = useTestDriveNotes(id || null, 'feedback');

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleRoute, setRescheduleRoute] = useState('');
  const [rescheduleDuration, setRescheduleDuration] = useState('');
  const [newNote, setNewNote] = useState('');
  const [newFeedback, setNewFeedback] = useState('');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingNoteContent, setEditingNoteContent] = useState('');
  const [editingFeedbackId, setEditingFeedbackId] = useState<string | null>(null);
  const [editingFeedbackContent, setEditingFeedbackContent] = useState('');
  const [isTaskFormOpen, setIsTaskFormOpen] = useState(false);
  const [viewTask, setViewTask] = useState<TaskWithRelations | null>(null);

  const {
    tasks: tdTasks,
    addTask,
    updateTask,
  } = useTasks({
    customerId: td?.customer_id,
    carId: td?.car_id,
  });

  // Tab state derived from URL hash (single source of truth)
  const hashTab = location.hash.replace('#', '');
  const activeTab = VALID_TABS.includes(hashTab) ? hashTab : 'overview';

  const changeTab = (val: string) => {
    navigate(`#${val}`, { replace: true });
  };

  const handleStatusChange = async (status: string) => {
    if (!td || updateStatus.isPending) return;
    const oldStatus = td.status || 'scheduled';
    try {
      await updateStatus.mutateAsync({ id: td.id, status });
      logActivity.mutate({
        testDriveId: td.id,
        actionType: 'status_change',
        description: `${statusLabels[oldStatus] || oldStatus} → ${statusLabels[status] || status}`,
        metadata: { old_status: oldStatus, new_status: status },
        customerId: td.customer_id,
        carId: td.car_id,
      });
    } catch {
      // Error handled by mutation
    }
  };

  const handleDelete = async () => {
    if (!td || deleteTd.isPending) return;
    try {
      await deleteTd.mutateAsync(td.id);
      setDeleteOpen(false);
      navigate('/test-drives');
    } catch {
      // Error handled by mutation
    }
  };

  const handleReschedule = async () => {
    if (!td || !rescheduleDate || updateTd.isPending) return;
    try {
      const updates: Record<string, unknown> = {
        test_drive_date: rescheduleDate,
        status: 'scheduled',
      };
      if (rescheduleRoute) updates.test_drive_route = rescheduleRoute;
      if (rescheduleDuration) updates.test_drive_duration = parseInt(rescheduleDuration, 10);

      await updateTd.mutateAsync({ id: td.id, ...updates });
      setRescheduleOpen(false);
      setRescheduleDate('');
      setRescheduleRoute('');
      setRescheduleDuration('');
      toast.success('Test drive reprogramat cu succes');
      logActivity.mutate({
        testDriveId: td.id,
        actionType: 'rescheduled',
        description: `Reprogramat pentru ${safeFormat(rescheduleDate, 'dd MMM yyyy, HH:mm')}`,
        customerId: td.customer_id,
        carId: td.car_id,
      });
    } catch {
      /* Error handled by mutation */
    }
  };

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

  if (error || !td) {
    return (
      <div className="flex gap-6">
        <div className="flex-1 min-w-0 flex flex-col gap-6">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate('/test-drives')}
            className="gap-2 shrink-0 self-start"
          >
            <ArrowLeft className="h-4 w-4" />
            Înapoi la test drive-uri
          </Button>
          <Card>
            <CardContent className="pt-6">
              <p className="text-muted-foreground text-center py-8">
                Test drive-ul nu a fost găsit sau nu aveți acces.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  // Derived values
  const carLabel = td.car ? `${td.car.make} ${td.car.model} (${td.car.year})` : EMPTY;
  const customerName = td.customer
    ? td.customer.customer_type === 'business'
      ? td.customer.company_name || EMPTY
      : `${td.customer.first_name || ''} ${td.customer.last_name || ''}`.trim() || EMPTY
    : EMPTY;
  const agentLabel = td.agent
    ? td.agent.full_name ||
      `${td.agent.first_name || ''} ${td.agent.last_name || ''}`.trim() ||
      EMPTY
    : EMPTY;
  const kmStart = td.test_drive_km_start;
  const kmEnd = td.test_drive_km_end;
  const kmDriven = kmStart != null && kmEnd != null && kmEnd >= kmStart ? kmEnd - kmStart : null;
  const kmError = kmStart != null && kmEnd != null && kmEnd < kmStart;

  const endTime =
    td.test_drive_date && td.test_drive_duration
      ? (() => {
          const start = new Date(td.test_drive_date);
          return Number.isNaN(start.getTime())
            ? null
            : format(addMinutes(start, td.test_drive_duration), 'HH:mm');
        })()
      : null;

  const carSpecs = td.car
    ? [
        td.car.engine,
        td.car.horsepower ? `${td.car.horsepower} CP` : null,
        transmissionLabel(td.car.transmission),
        fuelLabel(td.car.fuel_type),
      ]
        .filter(Boolean)
        .join(' · ')
    : null;

  return (
    <div className="flex gap-6 lg:h-[calc(100vh-100px)]">
      {/* Left: Main Content */}
      <div className="flex-1 min-w-0 flex flex-col gap-6 overflow-auto lg:overflow-hidden">
        {/* Back button */}
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate('/test-drives')}
          className="gap-2 shrink-0 self-start"
        >
          <ArrowLeft className="h-4 w-4" />
          Înapoi la test drive-uri
        </Button>

        {/* Header Card — compact, same as Customer/Car */}
        <Card className="shrink-0">
          <CardContent className="p-4 sm:p-6 pt-4 sm:pt-6">
            <div className="space-y-2">
              {/* Top row: badge+title left, actions right */}
              <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2">
                <div className="flex items-center gap-2">
                  {getStatusBadge(td.status)}
                  <h1 className="text-lg font-bold">{carLabel}</h1>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <Select
                    value={td.status || 'scheduled'}
                    onValueChange={handleStatusChange}
                    disabled={updateStatus.isPending}
                  >
                    <SelectTrigger className="w-[140px] h-8 text-sm" aria-label="Status test drive">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {statusOptions.map((o) => (
                        <SelectItem key={o.value} value={o.value}>
                          {o.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8"
                    onClick={() => window.print()}
                  >
                    <Printer className="h-3.5 w-3.5 mr-1.5" />
                    Printează
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8"
                    onClick={() => navigate(`/test-drives/${td.id}/edit`)}
                  >
                    <Pencil className="h-3.5 w-3.5 mr-1.5" />
                    Editează
                  </Button>
                  <Button
                    variant="destructive"
                    size="icon"
                    className="h-8 w-8"
                    aria-label="Șterge test drive"
                    onClick={() => setDeleteOpen(true)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>

              {/* Subtitle: customer + date */}
              <div className="flex flex-col gap-1 text-sm text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <UserIcon className="h-3.5 w-3.5 shrink-0" />
                  Test drive cu {customerName}
                </span>
                <span className="flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 shrink-0" />
                  {safeFormat(td.test_drive_date, 'dd MMMM yyyy, HH:mm')}
                  {td.test_drive_duration && ` · ${td.test_drive_duration} min`}
                </span>
                {td.test_drive_route && (
                  <span className="flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 shrink-0" />
                    {td.test_drive_route}
                  </span>
                )}
              </div>

              {/* Dates */}
              <div className="flex items-center gap-4 text-xs text-muted-foreground mt-1">
                <span>Adăugat: {safeFormat(td.created_at, 'dd MMM yyyy')}</span>
                {td.updated_at && td.updated_at !== td.created_at && (
                  <span>Ultima modificare: {safeFormat(td.updated_at, 'dd MMM yyyy')}</span>
                )}
              </div>
            </div>

            {/* KPI Row */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6">
              <div className="rounded-md border bg-muted/30 px-3 py-2 text-center">
                <p className="text-lg font-bold">{safeFormat(td.test_drive_date, 'dd MMM')}</p>
                <p className="text-xs text-muted-foreground">Data</p>
              </div>
              <div className="rounded-md border bg-muted/30 px-3 py-2 text-center">
                <p className="text-lg font-bold">
                  {td.test_drive_duration ? `${td.test_drive_duration} min` : EMPTY}
                </p>
                <p className="text-xs text-muted-foreground">Durată</p>
              </div>
              <div className="rounded-md border bg-muted/30 px-3 py-2 text-center">
                <p className="text-lg font-bold">
                  {kmError ? (
                    <span className="text-amber-600">Eroare</span>
                  ) : kmDriven != null ? (
                    `${kmDriven.toLocaleString('ro-RO')} km`
                  ) : (
                    EMPTY
                  )}
                </p>
                <p className="text-xs text-muted-foreground">Distanță</p>
              </div>
              <div className="rounded-md border bg-muted/30 px-3 py-2 text-center">
                <p className="text-lg font-bold">
                  {td.test_drive_interested === true ? (
                    <span className="text-emerald-700 flex items-center justify-center gap-1">
                      <ThumbsUp className="h-4 w-4" /> Da
                    </span>
                  ) : td.test_drive_interested === false ? (
                    <span className="text-red-600 flex items-center justify-center gap-1">
                      <ThumbsDown className="h-4 w-4" /> Nu
                    </span>
                  ) : (
                    EMPTY
                  )}
                </p>
                <p className="text-xs text-muted-foreground">Interesat</p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Pre-drive checklist warning */}
        {(() => {
          const cl = parseChecklist(td.test_drive_checklist);
          const labels: Record<string, string> = {
            id_verified: 'Act de identitate verificat',
            agreement_signed: 'Acord semnat',
            insurance_active: 'Asigurare activă',
          };
          const missing = Object.entries(labels).filter(([key]) => !cl[key as keyof typeof cl]);
          if (missing.length === 0 || td.status === 'cancelled' || td.status === 'no_show')
            return null;
          return (
            <div className="rounded-md border border-amber-300 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-700 px-4 py-3 shrink-0">
              <p className="text-sm font-medium text-amber-800 dark:text-amber-300">
                {missing.length === Object.keys(labels).length
                  ? 'Nicio verificare pre-drive completată'
                  : `${missing.length} verificăr${missing.length === 1 ? 'e' : 'i'} incomplet${missing.length === 1 ? 'ă' : 'e'}`}
              </p>
              <ul className="mt-1 space-y-0.5">
                {missing.map(([key, label]) => (
                  <li
                    key={key}
                    className="text-xs text-amber-700 dark:text-amber-400 flex items-center gap-1.5"
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-amber-500 shrink-0" />
                    {label}
                  </li>
                ))}
              </ul>
              <button
                type="button"
                className="mt-2 text-xs font-medium text-amber-800 dark:text-amber-300 underline hover:no-underline lg:hidden"
                onClick={() => changeTab('checklist')}
              >
                Completează verificările →
              </button>
            </div>
          );
        })()}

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
              <Activity className="h-4 w-4" /> Sumar
            </TabsTrigger>
            <TabsTrigger value="checklist" className="gap-1.5 px-3 lg:hidden">
              <ClipboardCheck className="h-4 w-4" /> Verificări
            </TabsTrigger>
            <TabsTrigger value="notes" className="gap-1.5 px-3">
              <StickyNote className="h-4 w-4" /> Note & Feedback
            </TabsTrigger>
            <TabsTrigger value="documents" className="gap-1.5 px-3">
              <FileText className="h-4 w-4" /> Documente
            </TabsTrigger>
            <TabsTrigger value="tasks" className="gap-1.5 px-3">
              <ListTodo className="h-4 w-4" /> Task-uri (
              {tdTasks.filter((t) => t.status !== 'completed' && t.status !== 'cancelled').length})
            </TabsTrigger>
            <TabsTrigger value="activity" className="gap-1.5 px-3 lg:hidden">
              <Clock className="h-4 w-4" /> Activitate
            </TabsTrigger>
          </TabsList>

          {/* ─── TAB: Sumar ─── */}
          <TabsContent
            value="overview"
            className="flex-1 min-h-0 overflow-auto data-[state=inactive]:hidden"
          >
            <div className="space-y-4">
              {/* Sale back-link banner */}
              {linkedSale && (
                <div className="flex items-center justify-between gap-2 text-sm text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 rounded-md px-3 py-1.5 border border-emerald-200 dark:border-emerald-800">
                  <span className="flex items-center gap-2">
                    <HandCoins className="h-4 w-4 shrink-0" />
                    Acest client a cumpărat această mașină
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 text-emerald-700 dark:text-emerald-300 hover:text-emerald-900 dark:hover:text-emerald-100 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 px-2"
                    onClick={() => navigate(`/sales/${linkedSale.id}`)}
                  >
                    Vezi vânzarea
                    <ExternalLink className="h-3.5 w-3.5 ml-1" />
                  </Button>
                </div>
              )}
              {/* Client + Car enriched cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Client Card */}
                <Card className="relative">
                  <CardHeader className="pb-2 pt-4 px-4">
                    <CardTitle className="text-sm font-medium text-muted-foreground flex items-center justify-between">
                      <span className="flex items-center gap-1.5">
                        {td.customer?.customer_type === 'business' ? (
                          <Building2 className="h-4 w-4" />
                        ) : (
                          <UserIcon className="h-4 w-4" />
                        )}
                        Client
                      </span>
                      {td.customer && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6"
                          onClick={() => window.open(`/customers/${td.customer?.id}`, '_blank')}
                          aria-label="Deschide profil client"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="px-4 pb-4 space-y-2">
                    <div className="flex items-center gap-2">
                      <a
                        href={`/customers/${td.customer?.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold text-sm hover:underline"
                      >
                        {customerName}
                      </a>
                      {td.customer && <CustomerTypeBadge type={td.customer.customer_type} />}
                    </div>
                    {td.customer?.customer_type === 'business' &&
                      ((td.customer as any).representative_first_name ||
                        (td.customer as any).representative_last_name ||
                        td.customer.representative_name) && (
                        <p className="text-xs text-muted-foreground">
                          Repr:{' '}
                          {`${(td.customer as any).representative_first_name || ''} ${(td.customer as any).representative_last_name || ''}`.trim() ||
                            td.customer.representative_name}
                        </p>
                      )}
                    {td.customer?.customer_type === 'business' &&
                      ((td.customer as any).representative_id_series ||
                        (td.customer as any).representative_id_number) && (
                        <p className="text-xs text-muted-foreground font-mono">
                          CI Repr: seria {(td.customer as any).representative_id_series || '—'} nr.{' '}
                          {(td.customer as any).representative_id_number || '—'}
                        </p>
                      )}
                    {(td.customer?.cnp_cui ||
                      (td.customer as any)?.cnp ||
                      (td.customer as any)?.cui) && (
                      <p className="text-xs text-muted-foreground font-mono">
                        {td.customer.customer_type === 'business' ? 'CUI' : 'CNP'}:{' '}
                        {td.customer.customer_type === 'business'
                          ? (td.customer as any).cui || td.customer.cnp_cui
                          : (td.customer as any).cnp || td.customer.cnp_cui}
                      </p>
                    )}
                    {td.customer?.phone && (
                      <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                        <Phone className="h-3 w-3 shrink-0" />
                        <a href={`tel:${td.customer.phone}`} className="hover:underline">
                          {td.customer.phone}
                        </a>
                      </p>
                    )}
                    {td.customer?.email && (
                      <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                        <Mail className="h-3 w-3 shrink-0" />
                        <a
                          href={`mailto:${td.customer.email}`}
                          className="hover:underline truncate"
                        >
                          {td.customer.email}
                        </a>
                      </p>
                    )}
                    {td.customer?.city && (
                      <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                        <MapPin className="h-3 w-3 shrink-0" />
                        {td.customer.city}
                        {td.customer.county ? `, ${td.customer.county}` : ''}
                      </p>
                    )}
                    {td.customer?.lead_status && (
                      <div className="pt-1">
                        <CustomerStatusBadge
                          status={td.customer.lead_status}
                          className="text-[10px]"
                        />
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Car Card */}
                <Card className="relative">
                  <CardHeader className="pb-2 pt-4 px-4">
                    <CardTitle className="text-sm font-medium text-muted-foreground flex items-center justify-between">
                      <span className="flex items-center gap-1.5">
                        <Car className="h-4 w-4" /> Mașină
                      </span>
                      {td.car && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6"
                          onClick={() => window.open(`/cars/${td.car?.id}`, '_blank')}
                          aria-label="Deschide detalii mașină"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="px-4 pb-4 space-y-2">
                    <div className="flex items-start gap-3">
                      {td.car?.primary_image_url ? (
                        <img
                          src={td.car.primary_image_url}
                          alt={carLabel}
                          className="w-16 h-12 rounded-md object-cover shrink-0 border"
                        />
                      ) : (
                        <div className="w-16 h-12 rounded-md bg-muted flex items-center justify-center shrink-0 border">
                          <Car className="h-5 w-5 text-muted-foreground" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <a
                          href={`/cars/${td.car?.id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-semibold text-sm hover:underline"
                        >
                          {carLabel}
                        </a>
                        {carSpecs && (
                          <p className="text-xs text-muted-foreground mt-0.5">{carSpecs}</p>
                        )}
                      </div>
                    </div>
                    <div className="space-y-1.5 pt-1">
                      {td.car?.stock_number && (
                        <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                          <Hash className="h-3 w-3 shrink-0" /> Stoc: {td.car.stock_number}
                        </p>
                      )}
                      {td.car?.vin && (
                        <p className="text-xs text-muted-foreground flex items-center gap-1.5 font-mono">
                          <ShieldCheck className="h-3 w-3 shrink-0" /> {td.car.vin}
                          <button
                            type="button"
                            className="ml-1 hover:text-foreground transition-colors"
                            onClick={async () => {
                              try {
                                await navigator.clipboard.writeText(td.car?.vin);
                                toast.success('VIN copiat');
                              } catch {
                                toast.error('Nu s-a putut copia VIN-ul');
                              }
                            }}
                            aria-label="Copiază VIN"
                          >
                            <Copy className="h-3 w-3" />
                          </button>
                        </p>
                      )}
                      {td.car?.registration_number && (
                        <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                          <FileText className="h-3 w-3 shrink-0" /> {td.car.registration_number}
                        </p>
                      )}
                      {td.car?.mileage != null && (
                        <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                          <Gauge className="h-3 w-3 shrink-0" />{' '}
                          {td.car.mileage.toLocaleString('ro-RO')} km
                        </p>
                      )}
                      {td.car?.list_price != null && (
                        <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                          <CreditCard className="h-3 w-3 shrink-0" />{' '}
                          {td.car.list_price.toLocaleString('ro-RO')} €
                        </p>
                      )}
                    </div>
                    {td.car && (
                      <div className="flex items-center gap-2 pt-1">
                        <CarStatusBadge status={td.car.status} className="text-[10px]" />
                        <Badge variant="outline" className="text-[10px]">
                          {td.car.vehicle_condition === 'new' ? 'Nou' : 'Second-hand'}
                        </Badge>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>

              {/* Detalii Test Drive + Document (2 equal cols on desktop) */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base">Detalii Test Drive</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-0">
                    <DetailRow icon={Calendar} label="Data și ora">
                      {safeFormat(td.test_drive_date, 'dd MMMM yyyy, HH:mm')}
                    </DetailRow>
                    <DetailRow icon={MapPin} label="Rută">
                      {td.test_drive_route || EMPTY}
                    </DetailRow>
                    <DetailRow icon={Clock} label="Durată">
                      {td.test_drive_duration ? `${td.test_drive_duration} minute` : EMPTY}
                      {endTime && (
                        <span className="text-muted-foreground ml-1">(sfârșit ~{endTime})</span>
                      )}
                    </DetailRow>
                    <Separator className="my-2" />
                    <DetailRow icon={Gauge} label="KM start">
                      {kmStart != null ? kmStart.toLocaleString('ro-RO') : EMPTY}
                    </DetailRow>
                    <DetailRow icon={Gauge} label="KM final">
                      {kmEnd != null ? kmEnd.toLocaleString('ro-RO') : EMPTY}
                    </DetailRow>
                    {kmDriven != null && (
                      <DetailRow icon={Gauge} label="Distanță">
                        <span className="font-medium">{kmDriven.toLocaleString('ro-RO')} km</span>
                      </DetailRow>
                    )}
                    {kmError && (
                      <p className="text-xs text-amber-600 pl-7 pb-1">
                        KM final este mai mic decât KM start
                      </p>
                    )}
                    <Separator className="my-2" />
                    <DetailRow
                      icon={
                        td.test_drive_interested === true
                          ? ThumbsUp
                          : td.test_drive_interested === false
                            ? ThumbsDown
                            : ThumbsUp
                      }
                      label="Interesat"
                    >
                      {td.test_drive_interested === true ? (
                        <span className="text-emerald-700 font-medium">Da</span>
                      ) : td.test_drive_interested === false ? (
                        <span className="text-red-600 font-medium">Nu</span>
                      ) : (
                        EMPTY
                      )}
                    </DetailRow>
                    {(td.notes || td.customer_feedback) && (
                      <>
                        <Separator className="my-2" />
                        {td.notes && (
                          <DetailRow icon={StickyNote} label="Observații">
                            <span className="whitespace-pre-line">{td.notes}</span>
                          </DetailRow>
                        )}
                        {td.customer_feedback && (
                          <DetailRow icon={MessageSquare} label="Feedback client">
                            <span className="whitespace-pre-line">{td.customer_feedback}</span>
                          </DetailRow>
                        )}
                      </>
                    )}
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="pb-2 pt-4 px-4">
                    <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-1.5">
                      <FileText className="h-4 w-4" /> Informații
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="px-4 pb-4 space-y-1.5">
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">Creat</span>
                      <span>{safeFormat(td.created_at, 'dd.MM.yyyy, HH:mm')}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">Actualizat</span>
                      <span>{safeFormat(td.updated_at, 'dd.MM.yyyy, HH:mm')}</span>
                    </div>
                  </CardContent>
                </Card>
              </div>

              {/* Agent responsabil — mobile/tablet only (on desktop it's in the sidebar) */}
              <Card className="lg:hidden">
                <CardHeader className="pb-2 pt-4 px-4">
                  <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-1.5">
                    <UserIcon className="h-4 w-4" /> Agent responsabil
                  </CardTitle>
                </CardHeader>
                <CardContent className="px-4 pb-4">
                  <p className="font-semibold text-sm">{agentLabel}</p>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* ─── TAB: Verificări ─── */}
          <TabsContent
            value="checklist"
            className="flex-1 min-h-0 overflow-auto data-[state=inactive]:hidden"
          >
            <div className="max-w-2xl">
              <TestDriveChecklistCard testDriveId={td.id} rawChecklist={td.test_drive_checklist} />
            </div>
          </TabsContent>

          {/* ─── TAB: Note & Feedback ─── */}
          <TabsContent
            value="notes"
            className="flex-1 min-h-0 overflow-auto data-[state=inactive]:hidden"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Observații interne */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Observații interne</CardTitle>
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
                  {notesLoading ? (
                    <div className="space-y-3">
                      <Skeleton className="h-16 w-full" />
                      <Skeleton className="h-16 w-full" />
                    </div>
                  ) : internalNotes.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-12 text-center">
                      <div className="rounded-full bg-muted p-3">
                        <StickyNote className="h-8 w-8 text-muted-foreground" />
                      </div>
                      <p className="mt-3 text-sm text-muted-foreground">
                        Nicio observație adăugată.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {internalNotes.map((note) => (
                        <NoteCard
                          key={note.id}
                          note={note}
                          isEditing={editingNoteId === note.id}
                          editContent={editingNoteContent}
                          onEditContentChange={setEditingNoteContent}
                          onStartEdit={() => {
                            setEditingNoteId(note.id);
                            setEditingNoteContent(note.content);
                          }}
                          onCancelEdit={() => setEditingNoteId(null)}
                          onSave={() => {
                            updateNote.mutate(
                              { noteId: note.id, content: editingNoteContent.trim() },
                              { onSuccess: () => setEditingNoteId(null) }
                            );
                          }}
                          onDelete={() => deleteNote.mutate(note.id)}
                          isSaving={updateNote.isPending}
                          isDeleting={deleteNote.isPending}
                          currentUserId={profile?.id}
                        />
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Feedback client */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Feedback client</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4 px-4 sm:px-6">
                  {/* Add feedback form */}
                  <div className="space-y-2">
                    <Textarea
                      value={newFeedback}
                      onChange={(e) => setNewFeedback(e.target.value)}
                      placeholder="Ce a spus clientul despre mașină, experiență..."
                      rows={3}
                    />
                    <div className="flex justify-end">
                      <Button
                        size="sm"
                        disabled={!newFeedback.trim() || addFeedback.isPending}
                        onClick={() => {
                          if (!newFeedback.trim()) return;
                          addFeedback.mutate(newFeedback.trim(), {
                            onSuccess: () => setNewFeedback(''),
                          });
                        }}
                      >
                        {addFeedback.isPending ? 'Se adaugă...' : 'Adaugă feedback'}
                      </Button>
                    </div>
                  </div>

                  <Separator />

                  {/* Feedback list */}
                  {feedbackLoading ? (
                    <div className="space-y-3">
                      <Skeleton className="h-16 w-full" />
                      <Skeleton className="h-16 w-full" />
                    </div>
                  ) : feedbackNotes.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-12 text-center">
                      <div className="rounded-full bg-muted p-3">
                        <MessageSquare className="h-8 w-8 text-muted-foreground" />
                      </div>
                      <p className="mt-3 text-sm text-muted-foreground">
                        Niciun feedback înregistrat.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {feedbackNotes.map((note) => (
                        <NoteCard
                          key={note.id}
                          note={note}
                          isEditing={editingFeedbackId === note.id}
                          editContent={editingFeedbackContent}
                          onEditContentChange={setEditingFeedbackContent}
                          onStartEdit={() => {
                            setEditingFeedbackId(note.id);
                            setEditingFeedbackContent(note.content);
                          }}
                          onCancelEdit={() => setEditingFeedbackId(null)}
                          onSave={() => {
                            updateFeedback.mutate(
                              { noteId: note.id, content: editingFeedbackContent.trim() },
                              { onSuccess: () => setEditingFeedbackId(null) }
                            );
                          }}
                          onDelete={() => deleteFeedback.mutate(note.id)}
                          isSaving={updateFeedback.isPending}
                          isDeleting={deleteFeedback.isPending}
                          currentUserId={profile?.id}
                        />
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* ─── TAB: Documente ─── */}
          <TabsContent
            value="documents"
            className="flex-1 min-h-0 overflow-auto data-[state=inactive]:hidden"
          >
            <div className="max-w-2xl">
              <TestDriveDocumentsCard testDriveId={td.id} />
            </div>
          </TabsContent>

          {/* ─── TAB: Task-uri ─── */}
          <TabsContent
            value="tasks"
            className="flex-1 min-h-0 overflow-auto data-[state=inactive]:hidden"
          >
            <Card>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base flex items-center gap-2">
                    <ListTodo className="h-4 w-4" />
                    Task-uri
                  </CardTitle>
                  <Button size="sm" variant="outline" onClick={() => setIsTaskFormOpen(true)}>
                    <Plus className="h-4 w-4 mr-1" />
                    Adaugă task
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                {tdTasks.filter((t) => t.status !== 'completed' && t.status !== 'cancelled')
                  .length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-6">
                    Niciun task activ.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {tdTasks
                      .filter((t) => t.status !== 'completed' && t.status !== 'cancelled')
                      .map((task) => {
                        const priorityInfo = TASK_PRIORITIES.find((p) => p.value === task.priority);
                        const typeLabel = TASK_TYPES.find(
                          (tp) => tp.value === task.task_type
                        )?.label;
                        return (
                          <button
                            key={task.id}
                            type="button"
                            className="flex w-full items-center justify-between gap-3 rounded-md border p-3 hover:bg-muted/50 transition-colors cursor-pointer text-left"
                            onClick={() => setViewTask(task)}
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
                          </button>
                        );
                      })}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* ─── TAB: Activitate ─── */}
          <TabsContent
            value="activity"
            className="flex-1 min-h-0 overflow-auto data-[state=inactive]:hidden"
          >
            <div className="max-w-2xl">
              <TestDriveActivityLog testDriveId={td.id} />
            </div>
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
              onClick={() => setRescheduleOpen(true)}
            >
              <RefreshCw className="h-4 w-4 mr-2" /> Reprogramează
            </Button>

            {td.status === 'completed' && td.test_drive_interested && (
              <Button
                variant="default"
                size="sm"
                className="w-full justify-start"
                onClick={() => {
                  const params = new URLSearchParams();
                  params.set('customerId', td.customer_id);
                  if (td.car_id) params.set('carId', td.car_id);
                  params.set('source', 'test_drive');
                  navigate(`/pipeline/deals/new?${params.toString()}`);
                }}
              >
                <Briefcase className="h-4 w-4 mr-2" /> Creează Ofertă
              </Button>
            )}

            {td.customer && (
              <Button
                variant="outline"
                size="sm"
                className="w-full justify-start"
                onClick={() => window.open(`/customers/${td.customer?.id}`, '_blank')}
              >
                <UserIcon className="h-4 w-4 mr-2" /> Vezi clientul
              </Button>
            )}
            {td.car && (
              <Button
                variant="outline"
                size="sm"
                className="w-full justify-start"
                onClick={() => window.open(`/cars/${td.car?.id}`, '_blank')}
              >
                <Car className="h-4 w-4 mr-2" /> Vezi mașina
              </Button>
            )}
            <Separator />
            <Button
              variant="destructive"
              size="sm"
              className="w-full justify-start"
              onClick={() => setDeleteOpen(true)}
            >
              <Trash2 className="h-4 w-4 mr-2" /> Șterge test drive
            </Button>
          </CardContent>
        </Card>

        {/* Interesat toggle */}
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">Clientul este interesat?</span>
              <div className="flex items-center gap-1.5">
                <Button
                  variant={td.test_drive_interested === true ? 'default' : 'outline'}
                  size="sm"
                  className="h-7 px-2.5"
                  disabled={updateInterested.isPending}
                  onClick={() => updateInterested.mutate({ id: td.id, interested: true })}
                >
                  <ThumbsUp className="h-3.5 w-3.5 mr-1" /> Da
                </Button>
                <Button
                  variant={td.test_drive_interested === false ? 'destructive' : 'outline'}
                  size="sm"
                  className="h-7 px-2.5"
                  disabled={updateInterested.isPending}
                  onClick={() => updateInterested.mutate({ id: td.id, interested: false })}
                >
                  <ThumbsDown className="h-3.5 w-3.5 mr-1" /> Nu
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Agent responsabil */}
        <Card>
          <CardHeader className="pb-2 pt-4 px-4">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-1.5">
              <UserIcon className="h-4 w-4" /> Agent responsabil
            </CardTitle>
          </CardHeader>
          <CardContent className="px-4 pb-4">
            <p className="font-semibold text-sm">{agentLabel}</p>
          </CardContent>
        </Card>

        {/* Pre-drive Checklist */}
        <TestDriveChecklistCard testDriveId={td.id} rawChecklist={td.test_drive_checklist} />

        {/* Istoric Activitate */}
        <div className="flex-1 min-h-0 flex flex-col overflow-auto">
          <TestDriveActivityLog testDriveId={td.id} />
        </div>
      </div>

      {/* Delete Confirmation */}
      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Șterge test drive</AlertDialogTitle>
            <AlertDialogDescription>
              Ești sigur că vrei să ștergi acest test drive? Acțiunea nu poate fi anulată.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Anulează</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                handleDelete();
              }}
              disabled={deleteTd.isPending}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteTd.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />} Șterge
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Reschedule Dialog */}
      <Dialog
        open={rescheduleOpen}
        onOpenChange={(open) => {
          setRescheduleOpen(open);
          if (!open) {
            setRescheduleDate('');
            setRescheduleRoute('');
            setRescheduleDuration('');
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Reprogramează Test Drive</DialogTitle>
            <DialogDescription>
              Se va anula acest test drive și se va crea unul nou cu același client și mașină.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>Data și ora *</Label>
              <DateTimePicker
                value={rescheduleDate ? new Date(rescheduleDate) : undefined}
                onChange={(date) => setRescheduleDate(date?.toISOString() || '')}
                placeholder="Selectează data și ora"
                minHour={6}
                maxHour={21}
                maxMinute={30}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="reschedule-route">Rută</Label>
              <Input
                id="reschedule-route"
                placeholder={td.test_drive_route || 'ex: Centru → Periferie'}
                value={rescheduleRoute}
                onChange={(e) => setRescheduleRoute(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>Durată</Label>
              {(() => {
                const CLOSING_MINUTES = 22 * 60;
                let maxDur = 120;
                if (rescheduleDate) {
                  try {
                    const start = new Date(rescheduleDate);
                    if (!Number.isNaN(start.getTime())) {
                      const startMin = start.getHours() * 60 + start.getMinutes();
                      maxDur = Math.min(maxDur, Math.max(CLOSING_MINUTES - startMin, 0));
                    }
                  } catch {
                    /* ignore */
                  }
                }
                const opts = Array.from({ length: Math.floor(maxDur / 5) }, (_, i) => (i + 1) * 5);
                return (
                  <Select value={rescheduleDuration} onValueChange={setRescheduleDuration}>
                    <SelectTrigger>
                      <SelectValue placeholder="Selectează durata" />
                    </SelectTrigger>
                    <SelectContent>
                      {opts.length > 0 ? (
                        opts.map((min) => (
                          <SelectItem key={min} value={String(min)}>
                            {min >= 60
                              ? `${Math.floor(min / 60)}h ${min % 60 ? `${min % 60}min` : ''}`
                              : `${min} min`}
                          </SelectItem>
                        ))
                      ) : (
                        <SelectItem value="0" disabled>
                          {rescheduleDate && maxDur <= 0
                            ? 'Ora depășește programul (22:00)'
                            : 'Selectează mai întâi data'}
                        </SelectItem>
                      )}
                    </SelectContent>
                  </Select>
                );
              })()}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRescheduleOpen(false)}>
              Anulează
            </Button>
            <Button
              onClick={handleReschedule}
              disabled={!rescheduleDate || createTestDriveMutation.isPending}
            >
              {createTestDriveMutation.isPending && (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              )}
              Reprogramează
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {isTaskFormOpen && (
        <TaskFormDialog
          open={isTaskFormOpen}
          onOpenChange={setIsTaskFormOpen}
          onSubmit={async (formData) => {
            await addTask.mutateAsync({
              ...formData,
              related_customer_id: td.customer_id,
              related_car_id: td.car_id,
              assigned_to: formData.assigned_to,
              due_date: formData.due_date?.toISOString() || null,
            });
            setIsTaskFormOpen(false);
          }}
          fixedCustomerId={td.customer_id}
          fixedCarId={td.car_id}
        />
      )}

      {viewTask && (
        <TaskViewDialog
          task={viewTask}
          open={!!viewTask}
          onOpenChange={(open) => !open && setViewTask(null)}
        />
      )}
    </div>
  );
}

function DetailRow({
  icon: Icon,
  label,
  children,
}: {
  icon: React.ElementType;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-3 py-2">
      <Icon className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
      <div className="grid grid-cols-[120px_1fr] gap-2 flex-1 min-w-0">
        <span className="text-sm text-muted-foreground font-medium">{label}</span>
        <span className="text-sm text-foreground">{children}</span>
      </div>
    </div>
  );
}

function NoteCard({
  note,
  isEditing,
  editContent,
  onEditContentChange,
  onStartEdit,
  onCancelEdit,
  onSave,
  onDelete,
  isSaving,
  isDeleting,
  currentUserId,
}: {
  note: TestDriveNote;
  isEditing: boolean;
  editContent: string;
  onEditContentChange: (v: string) => void;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onSave: () => void;
  onDelete: () => void;
  isSaving: boolean;
  isDeleting: boolean;
  currentUserId?: string;
}) {
  const [confirmDelete, setConfirmDelete] = useState(false);

  const createdTs = note.created_at ? new Date(note.created_at).getTime() : 0;
  const updatedTs = note.updated_at ? new Date(note.updated_at).getTime() : 0;
  const wasEdited = updatedTs > createdTs;

  return (
    <div className="rounded-md border p-3 space-y-2 overflow-hidden">
      {isEditing ? (
        <div className="space-y-2">
          <Textarea
            value={editContent}
            onChange={(e) => onEditContentChange(e.target.value)}
            rows={3}
          />
          <div className="flex gap-2 justify-end">
            <Button variant="ghost" size="sm" className="h-7" onClick={onCancelEdit}>
              <X className="h-3 w-3 mr-1" /> Anulează
            </Button>
            <Button
              size="sm"
              className="h-7"
              disabled={!editContent.trim() || isSaving}
              onClick={onSave}
            >
              <Check className="h-3 w-3 mr-1" /> {isSaving ? 'Se salvează...' : 'Salvează'}
            </Button>
          </div>
        </div>
      ) : (
        <p className="text-sm whitespace-pre-line break-words">{note.content}</p>
      )}
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>
          {note.author?.full_name || 'Necunoscut'} &middot;{' '}
          {safeFormat(note.created_at, 'dd MMM yyyy, HH:mm')}
          {wasEdited && ' (editat)'}
        </span>
        {note.created_by === currentUserId && !isEditing && (
          <div className="flex gap-1">
            <Button variant="ghost" size="sm" className="h-6 px-2" onClick={onStartEdit}>
              <Pencil className="h-3 w-3 mr-1" /> Editează
            </Button>
            {confirmDelete ? (
              <div className="flex items-center gap-1">
                <span className="text-destructive text-xs">Sigur?</span>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-6 px-1.5 text-destructive hover:text-destructive"
                  onClick={onDelete}
                  disabled={isDeleting}
                >
                  <Check className="h-3 w-3" />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-6 px-1.5"
                  onClick={() => setConfirmDelete(false)}
                >
                  <X className="h-3 w-3" />
                </Button>
              </div>
            ) : (
              <Button
                variant="ghost"
                size="sm"
                className="h-6 px-2 text-destructive hover:text-destructive"
                onClick={() => setConfirmDelete(true)}
              >
                <Trash2 className="h-3 w-3 mr-1" /> Șterge
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
