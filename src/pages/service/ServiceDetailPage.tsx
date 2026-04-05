import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import {
  AlertCircle,
  Banknote,
  Boxes,
  Calendar,
  CalendarCheck,
  Camera,
  Car,
  Check,
  Copy,
  CreditCard,
  ExternalLink,
  FileText,
  Gauge,
  HandCoins,
  Hash,
  History,
  Info,
  Loader2,
  MessageSquare,
  Package,
  Pencil,
  Phone,
  Plus,
  Receipt,
  Shield,
  ShieldCheck,
  StickyNote,
  Target,
  Trash2,
  User as UserIcon,
  Wrench,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { CarStatusBadge } from '@/components/cars/CarStatusBadge';
import {
  DetailPageLayout,
  DetailPageHeader,
  useDetailPageTabs,
  kpiColors,
  type SidebarSection,
  type StatusOption,
  type HeaderAction,
  type KPICardConfig,
} from '@/components/detail-pages';
import { ServicePhotosTab } from '@/components/service/ServicePhotosTab';
import { ServiceStatusBadge } from '@/components/service/ServiceStatusBadge';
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
import { supabase } from '@/integrations/supabase/client';

/* ─── Helpers ─── */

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

/* ─── Tab config ─── */

const VALID_TABS = [
  'info',
  'items',
  'warranty',
  'notes',
  'activity',
  'documents',
  'billing',
  'photos',
  'communication',
];

/* ─── Status trigger colors ─── */

const statusTriggerColors: Record<string, string> = {
  blue: 'bg-blue-100 text-blue-700 border-blue-200 hover:bg-blue-200',
  orange: 'bg-orange-100 text-orange-700 border-orange-200 hover:bg-orange-200',
  green: 'bg-green-100 text-green-700 border-green-200 hover:bg-green-200',
  red: 'bg-red-100 text-red-700 border-red-200 hover:bg-red-200',
};

/* ═══════════════════════════════════════════════════
   ServiceDetailPage — L-frame layout (shared components)
   ═══════════════════════════════════════════════════ */

export default function ServiceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { activeTab, changeTab } = useDetailPageTabs({ validTabs: VALID_TABS });
  const { data: order, isLoading, error } = useServiceOrderById(id);
  const { updateStatus, deleteOrder } = useServiceOrders({});

  const [displayCurrency, setDisplayCurrency] = useState<'EUR' | 'RON'>('RON');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [newNote, setNewNote] = useState('');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingNoteContent, setEditingNoteContent] = useState('');

  const { profile } = useAuth();
  const {
    notes: serviceNotes,
    isLoading: notesLoading,
    addNote,
    updateNote,
    deleteNote,
  } = useServiceNotes(id || null);

  const { logs: commLogs } = useCommunicationLogs(order?.customer_id ?? null);

  // Activity log for this service order
  const { data: activityLogs = [] } = useQuery({
    queryKey: ['activity-log', 'service_order', id],
    queryFn: async () => {
      if (!id) return [];
      const { data, error } = await supabase
        .from('activity_log')
        .select('*')
        .eq('entity_type', 'service_order')
        .eq('entity_id', id)
        .order('created_at', { ascending: false })
        .limit(50);
      if (error) throw error;
      return data || [];
    },
    enabled: !!id,
  });

  // Check if the car has an active sale
  const { data: linkedSale } = useQuery({
    queryKey: ['sale-for-car', order?.car_id],
    queryFn: async () => {
      if (!order?.car_id) return null;
      const { data, error } = await supabase
        .from('sales')
        .select('id, status')
        .eq('car_id', order.car_id)
        .is('deleted_at', null)
        .neq('status', 'cancelled')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!order?.car_id,
  });

  // Event handlers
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

  /* ─── Derived values (only when order exists) ─── */
  const carLabel = order?.car
    ? `${order.car.make} ${order.car.model}${order.car.year ? ` (${order.car.year})` : ''}`
    : EMPTY;
  const carSpecs = order?.car
    ? [
        order.car.engine,
        order.car.horsepower ? `${order.car.horsepower} CP` : null,
        transmissionLabel(order.car.transmission),
        fuelLabel(order.car.fuel_type),
      ]
        .filter(Boolean)
        .join(' · ')
    : null;
  const itemCount = order?.service_items?.length || 0;
  const partCount = order?.service_parts?.length || 0;

  const computedTotal = order
    ? (order.total_amount ?? 0) > 0
      ? order.total_amount
      : (order.labor_total || 0) + (order.parts_total || 0)
    : 0;

  const baseCur = (order?.currency || 'RON') as 'EUR' | 'RON';
  const exRate = order?.exchange_rate || 5.0;
  const convertPrice = (val: number): number => {
    if (baseCur === displayCurrency) return val;
    return baseCur === 'EUR' ? Math.round(val * exRate) : Math.round((val / exRate) * 100) / 100;
  };
  const cur = displayCurrency;

  const isOverdue = (() => {
    if (!order?.estimated_completion || ['completed', 'cancelled'].includes(order.status))
      return false;
    const est = new Date(order.estimated_completion);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    est.setHours(0, 0, 0, 0);
    return est < today;
  })();

  const customerName = order?.customer
    ? order.customer.customer_type === 'business'
      ? order.customer.company_name
      : `${order.customer.first_name || ''} ${order.customer.last_name || ''}`.trim()
    : null;

  /* ─── Sidebar sections ─── */
  const SIDEBAR_SECTIONS: SidebarSection[] = [
    {
      key: 'general',
      label: 'General',
      items: [
        { id: 'info', label: 'Info', Icon: Info },
        {
          id: 'items',
          label: 'Lucrări & Piese',
          Icon: Wrench,
          count: itemCount + partCount || undefined,
        },
        { id: 'warranty', label: 'Garanție', Icon: Shield },
        {
          id: 'notes',
          label: 'Note',
          Icon: StickyNote,
          count: serviceNotes.length || undefined,
        },
        { id: 'activity', label: 'Activitate', Icon: History },
      ],
    },
    {
      key: 'financiar',
      label: 'Financiar',
      items: [
        { id: 'documents', label: 'Documente', Icon: FileText },
        { id: 'billing', label: 'Facturare', Icon: Receipt },
      ],
    },
    {
      key: 'media',
      label: 'Media',
      items: [
        { id: 'photos', label: 'Fotografii', Icon: Camera },
        { id: 'communication', label: 'Comunicare', Icon: MessageSquare },
      ],
    },
  ];

  /* ─── Status options for DetailPageHeader ─── */
  const statusOptions: StatusOption[] = SERVICE_STATUSES.map((s) => ({
    value: s.value,
    label: s.label,
    triggerClass: statusTriggerColors[s.color] || statusTriggerColors.blue,
  }));

  /* ─── Secondary actions for DetailPageHeader ─── */
  const secondaryActions: HeaderAction[] = [
    {
      label: 'Adaugă Lucrare',
      icon: Wrench,
      onClick: () => order && navigate(`/service/${order.id}/edit?tab=items`),
    },
    {
      label: 'Adaugă Piesă',
      icon: Plus,
      onClick: () => order && navigate(`/service/${order.id}/edit?tab=parts`),
    },
    ...(order && !linkedSale && order.car_id && order.status !== 'cancelled'
      ? [
          {
            label: 'Adaugă la pipeline',
            icon: Target,
            onClick: () =>
              navigate(
                `/pipeline/deals/new?car_id=${order.car_id}${order.customer_id ? `&customer_id=${order.customer_id}` : ''}`
              ),
          },
        ]
      : []),
    {
      label: 'Șterge comanda',
      icon: Trash2,
      onClick: () => setDeleteOpen(true),
      destructive: true,
    },
  ];

  /* ─── Extra controls (currency toggle) ─── */
  const extraControls = (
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
  );

  /* ─── Header identity slot ─── */
  const headerIdentity = order ? (
    <>
      <ServiceStatusBadge status={order.status} />
      {priorityBadge(order.priority)}
      <h1 className="text-xl font-bold truncate">{order.order_number}</h1>
    </>
  ) : null;

  /* ─── Contextual alerts ─── */
  const headerAlerts = order ? (
    <>
      {isOverdue && (
        <div className="flex items-center gap-2 text-sm text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-950/30 rounded-md px-3 py-1.5 border border-red-200 dark:border-red-800">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>
            Termen depășit — estimare finalizare:{' '}
            {safeFormat(order.estimated_completion, 'dd MMM yyyy')}
          </span>
        </div>
      )}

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
    </>
  ) : null;

  /* ─── KPI configs (config-driven, per tab) ─── */
  const kpiConfigs: Record<string, KPICardConfig[]> = order
    ? {
        default: [
          {
            label: 'Recepție',
            value: safeFormat(order.reception_date, 'dd MMM'),
            icon: CalendarCheck,
            iconBg: kpiColors.blue.bg,
            iconColor: kpiColors.blue.text,
          },
          {
            label: 'Manoperă',
            value: formatCurrency(convertPrice(order.labor_total || 0), cur),
            icon: Wrench,
            iconBg: kpiColors.amber.bg,
            iconColor: kpiColors.amber.text,
          },
          {
            label: 'Piese',
            value: formatCurrency(convertPrice(order.parts_total || 0), cur),
            icon: Boxes,
            iconBg: kpiColors.purple.bg,
            iconColor: kpiColors.purple.text,
          },
          {
            label: isOverdue ? 'Total (depășit)' : 'Total',
            value: formatCurrency(convertPrice(computedTotal || 0), cur),
            icon: CreditCard,
            iconBg: isOverdue ? kpiColors.red.bg : kpiColors.emerald.bg,
            iconColor: isOverdue ? kpiColors.red.text : kpiColors.emerald.text,
          },
        ],
        items: [
          {
            label: 'Lucrări',
            value: String(itemCount),
            icon: Wrench,
            iconBg: kpiColors.blue.bg,
            iconColor: kpiColors.blue.text,
          },
          {
            label: 'Piese',
            value: String(partCount),
            icon: Boxes,
            iconBg: kpiColors.purple.bg,
            iconColor: kpiColors.purple.text,
          },
          {
            label: 'Manoperă',
            value: formatCurrency(convertPrice(order.labor_total || 0), cur),
            icon: CreditCard,
            iconBg: kpiColors.amber.bg,
            iconColor: kpiColors.amber.text,
          },
          {
            label: 'Total',
            value: formatCurrency(convertPrice(computedTotal || 0), cur),
            icon: CreditCard,
            iconBg: kpiColors.emerald.bg,
            iconColor: kpiColors.emerald.text,
          },
        ],
      }
    : {};

  /* ─── Tab content definitions ─── */
  const tabContents = order
    ? [
        {
          id: 'info',
          content: (
            <div className="space-y-5 pt-3">
              {/* Header subtitle info */}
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
                {customerName && (
                  <button
                    type="button"
                    className="flex items-center gap-1.5 hover:text-foreground transition-colors text-left"
                    onClick={() =>
                      order.customer_id && navigate(`/customers/${order.customer_id}`)
                    }
                  >
                    <UserIcon className="h-3.5 w-3.5 shrink-0" />
                    <span className="hover:underline">{customerName}</span>
                    {order.customer?.phone && (
                      <span className="text-xs">({order.customer.phone})</span>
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

              {/* Car + Order Details */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Car Card */}
                <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5 relative">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-sm font-semibold flex items-center gap-2">
                      <Car className="h-4 w-4 text-primary" /> Mașină
                    </h3>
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
                  </div>
                  <div className="space-y-2">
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
                          <FileText className="h-3 w-3 shrink-0" />{' '}
                          {order.car.registration_number}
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
                  </div>
                </div>

                {/* Order Details Card */}
                <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
                  <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                    <FileText className="h-4 w-4 text-primary" /> Detalii Comandă
                  </h3>
                  <div className="space-y-0">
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
                    <DetailRow
                      label="Prioritate"
                      value={
                        SERVICE_PRIORITIES.find((p) => p.value === order.priority)?.label ||
                        order.priority
                      }
                    />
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
                  </div>
                </div>
              </div>

              {/* Financial Summary */}
              <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
                <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                  <Banknote className="h-4 w-4 text-primary" /> Sumar Financiar
                </h3>
                <div className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">
                      Manoperă ({itemCount} lucrări)
                    </span>
                    <span className="font-medium">
                      {formatCurrency(convertPrice(order.labor_total || 0), cur)}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Piese ({partCount} piese)</span>
                    <span className="font-medium">
                      {formatCurrency(convertPrice(order.parts_total || 0), cur)}
                    </span>
                  </div>
                  <Separator />
                  <div className="flex justify-between text-lg font-bold">
                    <span>Total</span>
                    <span>{formatCurrency(convertPrice(computedTotal || 0), cur)}</span>
                  </div>
                  {baseCur !== displayCurrency && exRate > 0 && (
                    <p className="text-xs text-muted-foreground text-right">
                      Curs: 1 EUR = {exRate} RON
                    </p>
                  )}
                </div>
              </div>

              {/* Customer Card */}
              {order.customer && (
                <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-sm font-semibold flex items-center gap-2">
                      <UserIcon className="h-4 w-4 text-primary" /> Client
                    </h3>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6"
                      onClick={() => navigate(`/customers/${order.customer?.id}`)}
                      aria-label="Deschide detalii client"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                  <div className="space-y-1.5">
                    <p className="font-semibold text-sm">{customerName}</p>
                    {order.customer.phone && (
                      <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                        <Phone className="h-3 w-3 shrink-0" />
                        <a href={`tel:${order.customer.phone}`} className="hover:underline">
                          {order.customer.phone}
                        </a>
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* Dates */}
              <div className="flex items-center gap-4 text-xs text-muted-foreground">
                <span>Adăugat: {safeFormat(order.created_at, 'dd MMM yyyy')}</span>
                {order.updated_at && order.updated_at !== order.created_at && (
                  <span>Ultima modificare: {safeFormat(order.updated_at, 'dd MMM yyyy')}</span>
                )}
              </div>
            </div>
          ),
        },
        {
          id: 'items',
          content: (
            <div className="space-y-5 pt-3">
              {/* Lucrări */}
              <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-semibold flex items-center gap-2">
                    <Wrench className="h-4 w-4 text-primary" /> Lucrări ({itemCount})
                  </h3>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => navigate(`/service/${order.id}/edit?tab=items`)}
                  >
                    <Plus className="h-4 w-4 mr-1" /> Adaugă
                  </Button>
                </div>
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
                                {formatCurrency(convertPrice(item.unit_price), cur)}
                              </TableCell>
                              <TableCell className="text-right font-medium">
                                {formatCurrency(convertPrice(item.total_price), cur)}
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
                    {formatCurrency(convertPrice(order.labor_total || 0), cur)}
                  </div>
              </div>

              {/* Piese */}
              <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-semibold flex items-center gap-2">
                    <Package className="h-4 w-4 text-primary" /> Piese ({partCount})
                  </h3>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => navigate(`/service/${order.id}/edit?tab=parts`)}
                  >
                    <Plus className="h-4 w-4 mr-1" /> Adaugă
                  </Button>
                </div>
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
                                {formatCurrency(convertPrice(part.unit_price), cur)}
                              </TableCell>
                              <TableCell className="text-right font-medium">
                                {formatCurrency(convertPrice(part.total_price), cur)}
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
                    Subtotal Piese: {formatCurrency(convertPrice(order.parts_total || 0), cur)}
                  </div>
              </div>

              <div className="flex justify-end text-lg font-bold border-t pt-3">
                Total: {formatCurrency(convertPrice(computedTotal || 0), cur)}
              </div>
            </div>
          ),
        },
        {
          id: 'warranty',
          content: (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <Shield className="h-10 w-10 text-muted-foreground/40 mb-3" />
              <p className="text-sm text-muted-foreground">
                Secțiunea Garanție va fi disponibilă în curând.
              </p>
            </div>
          ),
        },
        {
          id: 'notes',
          content: (
            <div className="pt-3">
              <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
                <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                  <MessageSquare className="h-4 w-4 text-primary" /> Note
                </h3>
                <div className="space-y-4">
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
                            <p className="text-sm whitespace-pre-line break-words">
                              {note.content}
                            </p>
                          )}
                          <div className="flex items-center justify-between text-xs text-muted-foreground">
                            <span>
                              {note.author?.full_name || 'Necunoscut'} &middot;{' '}
                              {safeFormat(note.created_at, 'dd MMM yyyy, HH:mm')}
                              {note.updated_at &&
                                note.updated_at !== note.created_at &&
                                ' (editat)'}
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
                </div>
              </div>
            </div>
          ),
        },
        {
          id: 'activity',
          content: (
            <div className="pt-3">
              <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
                <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                  <History className="h-4 w-4 text-primary" />
                  Activitate
                </h3>
                  {activityLogs.length === 0 ? (
                    <p className="text-sm text-muted-foreground text-center py-6">
                      Nicio activitate înregistrată.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {activityLogs.map((log) => (
                        <div key={log.id} className="flex items-start gap-3 rounded-md border p-3">
                          <History className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
                          <div className="min-w-0 flex-1">
                            <p className="text-sm">{log.description || log.action_type}</p>
                            <p className="text-xs text-muted-foreground mt-1">
                              {log.user_name || 'Sistem'} &middot;{' '}
                              {log.created_at
                                ? format(new Date(log.created_at), 'dd MMM yyyy, HH:mm', {
                                    locale: ro,
                                  })
                                : '—'}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
              </div>
            </div>
          ),
        },
        {
          id: 'documents',
          content: (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <FileText className="h-10 w-10 text-muted-foreground/40 mb-3" />
              <p className="text-sm text-muted-foreground">
                Secțiunea Documente va fi disponibilă în curând.
              </p>
            </div>
          ),
        },
        {
          id: 'billing',
          content: (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <Receipt className="h-10 w-10 text-muted-foreground/40 mb-3" />
              <p className="text-sm text-muted-foreground">
                Secțiunea Facturare va fi disponibilă în curând.
              </p>
            </div>
          ),
        },
        {
          id: 'photos',
          content: (
            <div className="pt-3">
              <ServicePhotosTab serviceOrderId={order.id} />
            </div>
          ),
        },
        {
          id: 'communication',
          content: (
            <div className="pt-3">
              <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
                <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                  <MessageSquare className="h-4 w-4 text-primary" />
                  Comunicare ({commLogs.length})
                </h3>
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
                              <p className="text-xs text-muted-foreground mt-1">
                                {log.body_preview}
                              </p>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground shrink-0">
                            {log.started_at
                              ? format(new Date(log.started_at), 'dd MMM yyyy, HH:mm', {
                                  locale: ro,
                                })
                              : '—'}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
              </div>
            </div>
          ),
        },
      ]
    : [];

  return (
    <>
      <DetailPageLayout
        isLoading={isLoading}
        entityExists={!error && !!order}
        notFoundRedirect="/service"
        notFoundMessage="Comanda de service nu a fost găsită."
        header={
          <DetailPageHeader
            backTo="/service"
            backLabel="Înapoi la service"
            identity={headerIdentity}
            status={order?.status || 'scheduled'}
            statusOptions={statusOptions}
            onStatusChange={handleStatusChange}
            isStatusDisabled={updateStatus.isPending}
            primaryAction={{
              label: 'Editează',
              icon: Pencil,
              onClick: () => order && navigate(`/service/${order.id}/edit`),
            }}
            secondaryActions={secondaryActions}
            extraControls={extraControls}
            alerts={headerAlerts}
          />
        }
        sidebarSections={SIDEBAR_SECTIONS}
        sidebarStorageKey="service-nav-collapsed"
        activeTab={activeTab}
        onTabChange={changeTab}
        kpiConfigs={kpiConfigs}
        tabs={tabContents}
      />

      {/* ── Delete Confirmation ── */}
      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Șterge comanda de service</AlertDialogTitle>
            <AlertDialogDescription>
              Ești sigur că vrei să ștergi comanda <strong>{order?.order_number}</strong>? Acțiunea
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
    </>
  );
}

/* ─── Helper component ─── */
function DetailRow({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="flex items-center justify-between py-1.5">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className="text-sm font-medium text-right max-w-[60%]">{value || EMPTY}</span>
    </div>
  );
}
