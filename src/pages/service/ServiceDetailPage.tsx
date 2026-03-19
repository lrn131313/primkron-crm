import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  Camera,
  Car,
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  CreditCard,
  ExternalLink,
  FileText,
  Gauge,
  HandCoins,
  Hash,
  Loader2,
  Mail,
  MessageSquare,
  Pencil,
  Phone,
  Plus,
  ShieldCheck,
  StickyNote,
  Target,
  Trash2,
  User as UserIcon,
  Wrench,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { CarStatusBadge } from '@/components/cars/CarStatusBadge';
import { ServicePhotosTab } from '@/components/service/ServicePhotosTab';
import { ServiceStatusBadge } from '@/components/service/ServiceStatusBadge';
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/hooks/useAuth';
import {
  CHANNEL_LABELS,
  DIRECTION_LABELS,
  useCommunicationLogs,
} from '@/hooks/useCommunicationLogs';
import { useServiceNotes } from '@/hooks/useServiceNotes';
import {
  SERVICE_ITEM_TYPES,
  SERVICE_PRIORITIES,
  SERVICE_STATUSES,
  type ServiceOrderStatus,
  useServiceOrderById,
  useServiceOrders,
} from '@/hooks/useServiceOrders';
import { TASK_PRIORITIES, TASK_TYPES, useTasks } from '@/hooks/useTasks';
import { supabase } from '@/integrations/supabase/client';

const EMPTY = '—';

const safeFormat = (dateStr: string | null | undefined, fmt: string): string => {
  if (!dateStr) return EMPTY;
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return EMPTY;
  return format(d, fmt, { locale: ro });
};

const formatCurrency = (value: number, currency: string = 'RON') =>
  new Intl.NumberFormat('ro-RO', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);

const priorityBadge = (priority: string) => {
  const info = SERVICE_PRIORITIES.find((p) => p.value === priority);
  if (!info) return null;
  const colorMap: Record<string, string> = {
    gray: 'bg-gray-100 text-gray-700 border-gray-200 dark:bg-gray-950 dark:text-gray-300 dark:border-gray-800',
    blue: 'bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800',
    orange:
      'bg-orange-100 text-orange-700 border-orange-200 dark:bg-orange-950 dark:text-orange-300 dark:border-orange-800',
  };
  return (
    <Badge variant="outline" className={`rounded-md text-xs ${colorMap[info.color] || ''}`}>
      {info.label}
    </Badge>
  );
};

const transmissionLabel = (t: string | null) => {
  if (!t) return null;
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

const VALID_TABS = ['overview', 'items', 'photos', 'notes', 'tasks', 'communication'];
const TAB_LABELS: Record<string, string> = {
  overview: 'Sumar',
  items: 'Lucrări & Piese',
  photos: 'Fotografii',
  notes: 'Note',
  tasks: 'Task-uri',
  communication: 'Comunicare',
};

export default function ServiceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { data: order, isLoading, error } = useServiceOrderById(id);
  const { updateStatus, deleteOrder } = useServiceOrders({});

  const [displayCurrency, setDisplayCurrency] = useState<'EUR' | 'RON'>('EUR');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [newNote, setNewNote] = useState('');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingNoteContent, setEditingNoteContent] = useState('');
  const [isTaskFormOpen, setIsTaskFormOpen] = useState(false);
  const [viewTask, setViewTask] = useState<any>(null);

  const { profile } = useAuth();
  const {
    notes: serviceNotes,
    isLoading: notesLoading,
    addNote,
    updateNote,
    deleteNote,
  } = useServiceNotes(id || null);

  const {
    tasks: serviceTasks,
    addTask,
    updateTask,
  } = useTasks({
    carId: order?.car_id,
  });

  const { logs: commLogs } = useCommunicationLogs(order?.customer_id ?? null);

  // Check if the car has an active sale
  const { data: linkedSale } = useQuery({
    queryKey: ['sale-for-car', order?.car_id],
    queryFn: async () => {
      if (!order?.car_id) return null;
      const { data, error } = await supabase
        .from('sales')
        .select('id, status')
        .eq('car_id', order.car_id)
        .neq('status', 'cancelled')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!order?.car_id,
  });

  // Tab state from URL hash
  const hashTab = location.hash.replace('#', '');
  const activeTab = VALID_TABS.includes(hashTab) ? hashTab : 'overview';
  const changeTab = (val: string) => navigate(`#${val}`, { replace: true });

  const handleStatusChange = async (status: string) => {
    if (!order || updateStatus.isPending) return;
    try {
      await updateStatus.mutateAsync({ id: order.id, status: status as ServiceOrderStatus });
    } catch {
      // toast shown by mutation
    }
  };

  const handleDelete = async () => {
    if (!order || deleteOrder.isPending) return;
    try {
      await deleteOrder.mutateAsync(order.id);
      setDeleteOpen(false);
      navigate('/service');
    } catch {
      // toast shown by mutation
    }
  };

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
  if (error || !order) {
    return (
      <div className="flex gap-6">
        <div className="flex-1 min-w-0 flex flex-col gap-6">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate('/service')}
            className="gap-2 shrink-0 self-start"
          >
            <ArrowLeft className="h-4 w-4" />
            Înapoi la service
          </Button>
          <ErrorCard
            message="Comanda de service nu a fost găsită."
            onRetry={() => navigate('/service')}
          />
        </div>
      </div>
    );
  }

  // Derived values
  const carLabel = order.car
    ? `${order.car.make} ${order.car.model}${order.car.year ? ` (${order.car.year})` : ''}`
    : EMPTY;
  const carSpecs = order.car
    ? [
        order.car.engine,
        order.car.horsepower ? `${order.car.horsepower} CP` : null,
        transmissionLabel(order.car.transmission),
        fuelLabel(order.car.fuel_type),
      ]
        .filter(Boolean)
        .join(' · ')
    : null;
  const priorityInfo = SERVICE_PRIORITIES.find((p) => p.value === order.priority);
  const itemCount = order.service_items?.length || 0;
  const partCount = order.service_parts?.length || 0;

  // Fix stale total_amount: if subtotals exist but total is 0, compute it
  const computedTotal =
    (order.total_amount ?? 0) > 0
      ? order.total_amount
      : (order.labor_total || 0) + (order.parts_total || 0);

  // Overdue check — if estimated_completion date has passed and not completed/cancelled
  const isOverdue = (() => {
    if (!order.estimated_completion || ['completed', 'cancelled'].includes(order.status))
      return false;
    const est = new Date(order.estimated_completion);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    est.setHours(0, 0, 0, 0);
    return est < today;
  })();

  return (
    <div className="flex gap-6 lg:h-[calc(100vh-100px)]">
      {/* Left: Main Content */}
      <div className="flex-1 min-w-0 flex flex-col gap-6 overflow-auto lg:overflow-hidden">
        {/* Back button */}
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate('/service')}
          className="gap-2 shrink-0 self-start"
        >
          <ArrowLeft className="h-4 w-4" />
          Înapoi la service
        </Button>

        {/* Header Card */}
        <Card className={`shrink-0 ${isOverdue ? 'border-red-300 dark:border-red-700' : ''}`}>
          <CardContent className="p-4 sm:p-6 pt-4 sm:pt-6">
            <div className="space-y-2">
              {/* Top row: badge+title left, actions right */}
              <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ServiceStatusBadge status={order.status} />
                  {priorityBadge(order.priority)}
                  <h1 className="text-lg font-bold font-mono">{order.order_number}</h1>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <Select
                    value={order.status || 'scheduled'}
                    onValueChange={handleStatusChange}
                    disabled={updateStatus.isPending}
                  >
                    <SelectTrigger
                      className="w-auto min-w-[140px] h-8 text-sm"
                      aria-label="Status comandă"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {SERVICE_STATUSES.map((s) => {
                        const dotColors: Record<string, string> = {
                          blue: 'bg-blue-500',
                          orange: 'bg-orange-500',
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
                    onClick={() => navigate(`/service/${order.id}/edit`)}
                  >
                    <Pencil className="h-3.5 w-3.5 mr-1.5" />
                    Editează
                  </Button>
                  <Button
                    variant="destructive"
                    size="icon"
                    className="h-8 w-8"
                    aria-label="Șterge comanda"
                    onClick={() => setDeleteOpen(true)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>

              {/* Overdue warning */}
              {isOverdue && (
                <div className="flex items-center gap-2 text-sm text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-950/30 rounded-md px-3 py-1.5 border border-red-200 dark:border-red-800">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>
                    Termen depășit — estimare finalizare:{' '}
                    {safeFormat(order.estimated_completion, 'dd MMM yyyy')}
                  </span>
                </div>
              )}

              {/* Linked sale banner */}
              {linkedSale && (
                <div className="flex items-center justify-between gap-2 text-sm text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 rounded-md px-3 py-1.5 border border-emerald-200 dark:border-emerald-800">
                  <span className="flex items-center gap-2">
                    <HandCoins className="h-4 w-4 shrink-0" />
                    Această mașină face parte dintr-o vânzare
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

              {/* Equity mining — high-cost service */}
              {!linkedSale && (computedTotal ?? 0) >= 2000 && order.status !== 'cancelled' && (
                <div className="flex items-center justify-between gap-2 text-sm text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 rounded-md px-3 py-1.5 border border-amber-200 dark:border-amber-800">
                  <span className="flex items-center gap-2">
                    <Target className="h-4 w-4 shrink-0" />
                    Cost ridicat ({new Intl.NumberFormat('ro-RO').format(computedTotal ?? 0)}{' '}
                    {order.currency || 'RON'}) — oportunitate de vânzare?
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 text-amber-700 dark:text-amber-300 hover:text-amber-900 dark:hover:text-amber-100 hover:bg-amber-100 dark:hover:bg-amber-900/40 px-2"
                    onClick={() =>
                      navigate(
                        `/pipeline/deals/new?car_id=${order.car_id}${order.customer_id ? `&customer_id=${order.customer_id}` : ''}`
                      )
                    }
                  >
                    Crează lead
                    <ExternalLink className="h-3.5 w-3.5 ml-1" />
                  </Button>
                </div>
              )}

              {/* Subtitle: car + mechanic + date */}
              <div className="flex flex-col gap-1 text-sm text-muted-foreground">
                {order.car && (
                  <button
                    type="button"
                    className="flex items-center gap-1.5 hover:text-foreground transition-colors text-left"
                    onClick={() => navigate(`/cars/${order.car?.id}`)}
                  >
                    <Car className="h-3.5 w-3.5 shrink-0" />
                    <span className="hover:underline">{carLabel}</span>
                    {order.car.registration_number && (
                      <span className="text-xs">({order.car.registration_number})</span>
                    )}
                  </button>
                )}
                {order.mechanic_text && (
                  <span className="flex items-center gap-1.5">
                    <Wrench className="h-3.5 w-3.5 shrink-0" />
                    {order.mechanic_text}
                  </span>
                )}
                <span className="flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 shrink-0" />
                  {safeFormat(order.reception_date, 'dd MMMM yyyy, HH:mm')}
                </span>
              </div>

              {/* Dates */}
              <div className="flex items-center gap-4 text-xs text-muted-foreground mt-1">
                <span>Adăugat: {safeFormat(order.created_at, 'dd MMM yyyy')}</span>
                {order.updated_at && order.updated_at !== order.created_at && (
                  <span>Ultima modificare: {safeFormat(order.updated_at, 'dd MMM yyyy')}</span>
                )}
              </div>
            </div>

            {/* KPI Row */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6">
              <div className="rounded-md border bg-muted/30 px-3 py-2 text-center">
                <p className="text-lg font-bold">
                  {formatCurrency(computedTotal || 0, order.currency || 'RON')}
                </p>
                <p className="text-xs text-muted-foreground">Total</p>
              </div>
              <div className="rounded-md border bg-muted/30 px-3 py-2 text-center">
                <p className="text-lg font-bold">{itemCount}</p>
                <p className="text-xs text-muted-foreground">Lucrări</p>
              </div>
              <div className="rounded-md border bg-muted/30 px-3 py-2 text-center">
                <p className="text-lg font-bold">{partCount}</p>
                <p className="text-xs text-muted-foreground">Piese</p>
              </div>
              <div
                className={`rounded-md border px-3 py-2 text-center ${isOverdue ? 'bg-red-50 dark:bg-red-950/20 border-red-200 dark:border-red-800' : 'bg-muted/30'}`}
              >
                <p
                  className={`text-lg font-bold ${isOverdue ? 'text-red-700 dark:text-red-400' : ''}`}
                >
                  {order.estimated_completion
                    ? safeFormat(order.estimated_completion, 'dd MMM')
                    : EMPTY}
                </p>
                <p className="text-xs text-muted-foreground">
                  {isOverdue ? 'Depășit' : 'Estimare'}
                </p>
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
            <TabsTrigger value="items" className="gap-1.5 px-3">
              <Wrench className="h-4 w-4" /> Lucrări & Piese
            </TabsTrigger>
            <TabsTrigger value="photos" className="gap-1.5 px-3">
              <Camera className="h-4 w-4" /> Fotografii
            </TabsTrigger>
            <TabsTrigger value="notes" className="gap-1.5 px-3">
              <StickyNote className="h-4 w-4" /> Note
            </TabsTrigger>
            <TabsTrigger value="tasks" className="gap-1.5 px-3">
              <ClipboardList className="h-4 w-4" /> Task-uri (
              {
                serviceTasks.filter((t) => t.status !== 'completed' && t.status !== 'cancelled')
                  .length
              }
              )
            </TabsTrigger>
            <TabsTrigger value="communication" className="gap-1.5 px-3">
              <MessageSquare className="h-4 w-4" /> Comunicare ({commLogs.length})
            </TabsTrigger>
          </TabsList>

          {/* ─── TAB: Sumar ─── */}
          <TabsContent
            value="overview"
            className="flex-1 min-h-0 overflow-auto data-[state=inactive]:hidden"
          >
            <div className="space-y-4">
              {/* Car + Order Details — 2 cols on desktop */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Car Card */}
                <Card className="relative">
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base flex items-center justify-between">
                      <span className="flex items-center gap-2">
                        <Car className="h-4 w-4" /> Mașină
                      </span>
                      {order.car && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6"
                          onClick={() => window.open(`/cars/${order.car?.id}`, '_blank')}
                          aria-label="Deschide detalii mașină"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="px-4 pb-4 space-y-2">
                    {/* Car Image + Make/Model/Year + Specs */}
                    <div className="flex items-start gap-3">
                      {order.car?.primary_image_url ? (
                        <img
                          src={order.car.primary_image_url}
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
                          href={`/cars/${order.car?.id}`}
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

                    {/* Details: Stock, VIN, Registration, Mileage, Price */}
                    <div className="space-y-1.5 pt-1">
                      {order.car?.stock_number && (
                        <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                          <Hash className="h-3 w-3 shrink-0" /> Stoc: {order.car.stock_number}
                        </p>
                      )}
                      {order.car?.vin && (
                        <p className="text-xs text-muted-foreground flex items-center gap-1.5 font-mono">
                          <ShieldCheck className="h-3 w-3 shrink-0" /> {order.car.vin}
                          <button
                            type="button"
                            className="ml-1 hover:text-foreground transition-colors"
                            onClick={async () => {
                              try {
                                await navigator.clipboard.writeText(order.car?.vin);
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
                      {order.car?.registration_number && (
                        <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                          <FileText className="h-3 w-3 shrink-0" /> {order.car.registration_number}
                        </p>
                      )}
                      {order.km_at_reception != null && (
                        <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                          <Gauge className="h-3 w-3 shrink-0" />{' '}
                          {order.km_at_reception.toLocaleString('ro-RO')} km la recepție
                        </p>
                      )}
                      {order.car?.mileage != null && !order.km_at_reception && (
                        <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                          <Gauge className="h-3 w-3 shrink-0" />{' '}
                          {order.car.mileage.toLocaleString('ro-RO')} km
                        </p>
                      )}
                      {order.car?.list_price != null && (
                        <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                          <CreditCard className="h-3 w-3 shrink-0" />{' '}
                          {order.car.list_price.toLocaleString('ro-RO')} €
                        </p>
                      )}
                    </div>

                    {/* Status badges */}
                    {order.car && (
                      <div className="flex items-center gap-2 pt-1">
                        <CarStatusBadge status={order.car.status} className="text-[10px]" />
                        {order.car.vehicle_condition && (
                          <Badge variant="outline" className="text-[10px]">
                            {order.car.vehicle_condition === 'new' ? 'Nou' : 'Second-hand'}
                          </Badge>
                        )}
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Order Details Card */}
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base flex items-center gap-2">
                      <FileText className="h-4 w-4" /> Detalii Comandă
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-0">
                    <DetailRow
                      label="Dată recepție"
                      value={safeFormat(order.reception_date, 'dd MMMM yyyy, HH:mm')}
                    />
                    <DetailRow
                      label="Estimare finalizare"
                      value={safeFormat(order.estimated_completion, 'dd MMMM yyyy')}
                    />
                    <DetailRow
                      label="Finalizat la"
                      value={safeFormat(order.completed_at, 'dd MMMM yyyy, HH:mm')}
                    />
                    <Separator className="my-2" />
                    <DetailRow label="Prioritate" value={priorityInfo?.label || order.priority} />
                    <DetailRow label="Mecanic / Service" value={order.mechanic_text || EMPTY} />
                    <DetailRow label="Monedă" value={order.currency || 'RON'} />
                    {order.exchange_rate && order.exchange_rate > 0 && (
                      <DetailRow label="Curs" value={order.exchange_rate.toString()} />
                    )}
                    {order.internal_notes && (
                      <>
                        <Separator className="my-2" />
                        <div className="flex items-start gap-2 py-1.5">
                          <StickyNote className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-muted-foreground mb-0.5">
                              Note interne
                            </p>
                            <p className="text-sm whitespace-pre-line break-words">
                              {order.internal_notes}
                            </p>
                          </div>
                        </div>
                      </>
                    )}
                  </CardContent>
                </Card>
              </div>

              {/* Financial Summary */}
              <Card>
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-base">Sumar Financiar</CardTitle>
                    {order.exchange_rate && order.exchange_rate > 0 && (
                      <div className="inline-flex items-center rounded-md border text-xs">
                        <button
                          type="button"
                          onClick={() => setDisplayCurrency('EUR')}
                          className={`px-2.5 py-1 rounded-l-md transition-colors inline-flex items-center gap-1.5 ${displayCurrency === 'EUR' ? 'bg-primary text-primary-foreground' : 'hover:bg-muted'}`}
                          aria-pressed={displayCurrency === 'EUR'}
                        >
                          {displayCurrency === 'EUR' && (
                            <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
                          )}
                          EUR
                        </button>
                        <button
                          type="button"
                          onClick={() => setDisplayCurrency('RON')}
                          className={`px-2.5 py-1 rounded-r-md transition-colors inline-flex items-center gap-1.5 ${displayCurrency === 'RON' ? 'bg-primary text-primary-foreground' : 'hover:bg-muted'}`}
                          aria-pressed={displayCurrency === 'RON'}
                        >
                          {displayCurrency === 'RON' && (
                            <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
                          )}
                          RON
                        </button>
                      </div>
                    )}
                  </div>
                </CardHeader>
                <CardContent className="space-y-2">
                  {(() => {
                    const baseCurrency = (order.currency || 'RON') as 'EUR' | 'RON';
                    const rate = order.exchange_rate || 5.0;
                    const convert = (val: number): number => {
                      if (baseCurrency === displayCurrency) return val;
                      return baseCurrency === 'EUR'
                        ? Math.round(val * rate)
                        : Math.round((val / rate) * 100) / 100;
                    };
                    const cur = displayCurrency;
                    return (
                      <>
                        <div className="flex justify-between text-sm">
                          <span className="text-muted-foreground">
                            Manoperă ({itemCount} lucrări)
                          </span>
                          <span className="font-medium">
                            {formatCurrency(convert(order.labor_total || 0), cur)}
                          </span>
                        </div>
                        <div className="flex justify-between text-sm">
                          <span className="text-muted-foreground">Piese ({partCount} piese)</span>
                          <span className="font-medium">
                            {formatCurrency(convert(order.parts_total || 0), cur)}
                          </span>
                        </div>
                        <Separator />
                        <div className="flex justify-between text-lg font-bold">
                          <span>Total</span>
                          <span>{formatCurrency(convert(computedTotal || 0), cur)}</span>
                        </div>
                        {baseCurrency !== displayCurrency && rate > 0 && (
                          <p className="text-xs text-muted-foreground text-right">
                            Curs: 1 EUR = {rate} RON
                          </p>
                        )}
                      </>
                    );
                  })()}
                </CardContent>
              </Card>

              {/* Mechanic info — mobile only (desktop in sidebar) */}
              {order.mechanic_text && (
                <Card className="lg:hidden">
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base flex items-center gap-2">
                      <Wrench className="h-4 w-4" /> Mecanic / Service
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="font-semibold text-sm">{order.mechanic_text}</p>
                  </CardContent>
                </Card>
              )}

              {/* Customer Card */}
              {order.customer && (
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base flex items-center justify-between">
                      <span className="flex items-center gap-2">
                        <UserIcon className="h-4 w-4" /> Client
                      </span>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6"
                        onClick={() => navigate(`/customers/${order.customer?.id}`)}
                        aria-label="Deschide detalii client"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </Button>
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-1.5">
                    <p className="font-semibold text-sm">
                      {order.customer.customer_type === 'business'
                        ? order.customer.company_name
                        : `${order.customer.first_name || ''} ${order.customer.last_name || ''}`}
                    </p>
                    {order.customer.phone && (
                      <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                        <Phone className="h-3 w-3 shrink-0" />
                        <a href={`tel:${order.customer.phone}`} className="hover:underline">
                          {order.customer.phone}
                        </a>
                      </p>
                    )}
                  </CardContent>
                </Card>
              )}
            </div>
          </TabsContent>

          {/* ─── TAB: Lucrări & Piese ─── */}
          <TabsContent
            value="items"
            className="flex-1 min-h-0 overflow-auto data-[state=inactive]:hidden"
          >
            <div className="space-y-6">
              {/* Lucrări */}
              <Card>
                <CardHeader className="pb-3 flex flex-row items-center justify-between">
                  <CardTitle className="text-base">Lucrări ({itemCount})</CardTitle>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => navigate(`/service/${order.id}/edit?tab=items`)}
                  >
                    <Plus className="h-4 w-4 mr-1" /> Adaugă
                  </Button>
                </CardHeader>
                <CardContent>
                  {itemCount > 0 ? (
                    <div className="rounded-md border overflow-auto">
                      <Table>
                        <TableHeader>
                          <TableRow className="bg-muted/40 [&>th]:py-1.5 [&>th]:text-[12.5px]">
                            <TableHead>Descriere</TableHead>
                            <TableHead className="w-[100px]">Tip</TableHead>
                            <TableHead className="w-[70px] text-right">Cant.</TableHead>
                            <TableHead className="w-[100px] text-right">Preț unit.</TableHead>
                            <TableHead className="w-[110px] text-right">Total</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {order.service_items?.map((item) => (
                            <TableRow key={item.id}>
                              <TableCell className="font-medium">{item.description}</TableCell>
                              <TableCell className="text-muted-foreground text-sm">
                                {SERVICE_ITEM_TYPES.find((t) => t.value === item.item_type)
                                  ?.label || item.item_type}
                              </TableCell>
                              <TableCell className="text-right">{item.quantity}</TableCell>
                              <TableCell className="text-right">
                                {formatCurrency(item.unit_price, order.currency || 'RON')}
                              </TableCell>
                              <TableCell className="text-right font-medium">
                                {formatCurrency(item.total_price, order.currency || 'RON')}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground text-center py-6">
                      Nicio lucrare adăugată.
                    </p>
                  )}
                  <div className="flex justify-end pt-3 text-sm font-semibold">
                    Subtotal Manoperă:{' '}
                    {formatCurrency(order.labor_total || 0, order.currency || 'RON')}
                  </div>
                </CardContent>
              </Card>

              {/* Piese */}
              <Card>
                <CardHeader className="pb-3 flex flex-row items-center justify-between">
                  <CardTitle className="text-base">Piese ({partCount})</CardTitle>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => navigate(`/service/${order.id}/edit?tab=parts`)}
                  >
                    <Plus className="h-4 w-4 mr-1" /> Adaugă
                  </Button>
                </CardHeader>
                <CardContent>
                  {partCount > 0 ? (
                    <div className="rounded-md border overflow-auto">
                      <Table>
                        <TableHeader>
                          <TableRow className="bg-muted/40 [&>th]:py-1.5 [&>th]:text-[12.5px]">
                            <TableHead>Denumire</TableHead>
                            <TableHead className="w-[70px] text-right">Cant.</TableHead>
                            <TableHead className="w-[100px] text-right">Preț unit.</TableHead>
                            <TableHead className="w-[110px] text-right">Total</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {order.service_parts?.map((part) => (
                            <TableRow key={part.id}>
                              <TableCell className="font-medium">{part.part_name}</TableCell>
                              <TableCell className="text-right">{part.quantity}</TableCell>
                              <TableCell className="text-right">
                                {formatCurrency(part.unit_price, order.currency || 'RON')}
                              </TableCell>
                              <TableCell className="text-right font-medium">
                                {formatCurrency(part.total_price, order.currency || 'RON')}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground text-center py-6">
                      Nicio piesă adăugată.
                    </p>
                  )}
                  <div className="flex justify-end pt-3 text-sm font-semibold">
                    Subtotal Piese:{' '}
                    {formatCurrency(order.parts_total || 0, order.currency || 'RON')}
                  </div>
                </CardContent>
              </Card>

              {/* Grand Total */}
              <div className="flex justify-end text-lg font-bold border-t pt-3">
                Total: {formatCurrency(computedTotal || 0, order.currency || 'RON')}
              </div>
            </div>
          </TabsContent>

          {/* ─── TAB: Fotografii ─── */}
          <TabsContent
            value="photos"
            className="flex-1 min-h-0 overflow-auto data-[state=inactive]:hidden"
          >
            <ServicePhotosTab serviceOrderId={order.id} />
          </TabsContent>

          {/* ─── TAB: Note ─── */}
          <TabsContent
            value="notes"
            className="flex-1 min-h-0 overflow-auto data-[state=inactive]:hidden"
          >
            <Card>
              <CardHeader className="pb-3">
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
                {notesLoading ? (
                  <div className="space-y-3">
                    <Skeleton className="h-16 w-full" />
                    <Skeleton className="h-16 w-full" />
                  </div>
                ) : serviceNotes.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-6">
                    Nicio notă pentru această comandă.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {serviceNotes.map((note) => (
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
                            {safeFormat(note.created_at, 'dd MMM yyyy, HH:mm')}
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

          {/* ─── TAB: Task-uri ─── */}
          <TabsContent
            value="tasks"
            className="flex-1 min-h-0 overflow-auto data-[state=inactive]:hidden"
          >
            <Card>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base flex items-center gap-2">
                    <ClipboardList className="h-4 w-4" />
                    Task-uri
                  </CardTitle>
                  <Button size="sm" variant="outline" onClick={() => setIsTaskFormOpen(true)}>
                    <Plus className="h-4 w-4 mr-1" />
                    Adaugă task
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                {serviceTasks.filter((t) => t.status !== 'completed' && t.status !== 'cancelled')
                  .length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-6">
                    Niciun task activ pentru această mașină.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {serviceTasks
                      .filter((t) => t.status !== 'completed' && t.status !== 'cancelled')
                      .map((task) => {
                        const priorityInfo = TASK_PRIORITIES.find((p) => p.value === task.priority);
                        const typeLabel = TASK_TYPES.find((t) => t.value === task.task_type)?.label;
                        return (
                          <div
                            key={task.id}
                            className="flex items-center justify-between gap-3 rounded-md border p-3 hover:bg-muted/50 transition-colors cursor-pointer"
                            onClick={() => setViewTask(task)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') setViewTask(task);
                            }}
                            role="button"
                            tabIndex={0}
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
                          </div>
                        );
                      })}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* ─── TAB: Comunicare ─── */}
          <TabsContent
            value="communication"
            className="flex-1 min-h-0 overflow-auto data-[state=inactive]:hidden"
          >
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <MessageSquare className="h-4 w-4" />
                  Comunicare ({commLogs.length})
                </CardTitle>
              </CardHeader>
              <CardContent>
                {!order.customer_id ? (
                  <p className="text-sm text-muted-foreground text-center py-6">
                    Niciun client asociat acestei comenzi.
                  </p>
                ) : commLogs.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-6">
                    Nicio comunicare înregistrată cu acest client.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {commLogs.map((log) => (
                      <div key={log.id} className="flex items-start gap-3 rounded-md border p-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <Badge variant="outline" className="text-xs">
                              {CHANNEL_LABELS[log.channel] || log.channel}
                            </Badge>
                            <Badge variant="outline" className="text-xs">
                              {DIRECTION_LABELS[log.direction] || log.direction}
                            </Badge>
                          </div>
                          {log.subject && <p className="text-sm mt-1">{log.subject}</p>}
                          {log.body_preview && (
                            <p className="text-xs text-muted-foreground mt-1">{log.body_preview}</p>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground shrink-0">
                          {log.started_at
                            ? format(new Date(log.started_at), 'dd MMM yyyy, HH:mm', { locale: ro })
                            : '—'}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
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
              onClick={() => navigate(`/service/${order.id}/edit`)}
            >
              <Pencil className="h-4 w-4 mr-2" /> Editează comanda
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="w-full justify-start"
              onClick={() => navigate(`/service/${order.id}/edit?tab=items`)}
            >
              <Plus className="h-4 w-4 mr-2" /> Adaugă lucrare
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="w-full justify-start"
              onClick={() => navigate(`/service/${order.id}/edit?tab=parts`)}
            >
              <Plus className="h-4 w-4 mr-2" /> Adaugă piesă
            </Button>
            {order.car && (
              <Button
                variant="outline"
                size="sm"
                className="w-full justify-start"
                onClick={() => window.open(`/cars/${order.car?.id}`, '_blank')}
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
              <Trash2 className="h-4 w-4 mr-2" /> Șterge comanda
            </Button>
          </CardContent>
        </Card>

        {/* Mecanic / Service */}
        {order.mechanic_text && (
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <Wrench className="h-4 w-4" /> Mecanic / Service
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="font-semibold text-sm">{order.mechanic_text}</p>
            </CardContent>
          </Card>
        )}

        {/* Priority + Status info */}
        <Card>
          <CardContent className="p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">Prioritate</span>
              {priorityBadge(order.priority)}
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">Status</span>
              <ServiceStatusBadge status={order.status} />
            </div>
            {order.estimated_completion && (
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Estimare</span>
                <span className="text-sm font-medium">
                  {safeFormat(order.estimated_completion, 'dd MMM yyyy')}
                </span>
              </div>
            )}
            {order.completed_at && (
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Finalizat</span>
                <span className="text-sm font-medium">
                  {safeFormat(order.completed_at, 'dd MMM yyyy')}
                </span>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Financial quick view */}
        <Card>
          <CardContent className="p-4 space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Manoperă</span>
              <span className="font-medium">
                {formatCurrency(order.labor_total || 0, order.currency || 'RON')}
              </span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Piese</span>
              <span className="font-medium">
                {formatCurrency(order.parts_total || 0, order.currency || 'RON')}
              </span>
            </div>
            <Separator />
            <div className="flex justify-between font-bold">
              <span>Total</span>
              <span>{formatCurrency(computedTotal || 0, order.currency || 'RON')}</span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Delete Confirmation */}
      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Șterge comanda de service</AlertDialogTitle>
            <AlertDialogDescription>
              Ești sigur că vrei să ștergi comanda <strong>{order.order_number}</strong>? Acțiunea
              nu poate fi anulată. Toate lucrările și piesele asociate vor fi șterse.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Anulează</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                handleDelete();
              }}
              disabled={deleteOrder.isPending}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteOrder.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Șterge
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {isTaskFormOpen && (
        <TaskFormDialog
          open={isTaskFormOpen}
          onOpenChange={setIsTaskFormOpen}
          onSubmit={async (formData: any) => {
            await addTask.mutateAsync({
              ...formData,
              related_car_id: order.car_id,
              related_customer_id: order.customer_id || null,
              assigned_to: formData.assigned_to,
              due_date: formData.due_date?.toISOString() || null,
            });
            setIsTaskFormOpen(false);
          }}
          defaultValues={{
            related_car_id: order.car_id,
          }}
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

// Helper component
function DetailRow({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="flex items-center justify-between py-1.5">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className="text-sm font-medium text-right max-w-[60%]">{value || EMPTY}</span>
    </div>
  );
}
