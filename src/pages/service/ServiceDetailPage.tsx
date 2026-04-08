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
import { useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { CarStatusBadge } from '@/components/cars/CarStatusBadge';
import {
  ActivityFeed,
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
  'lucrari',
  'garantie',
  'note',
  'activitate',
  'documente',
  'facturare',
  'fotografii',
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

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [newNote, setNewNote] = useState('');
  const [noteInputFocused, setNoteInputFocused] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingNoteContent, setEditingNoteContent] = useState('');
  const [deleteNoteId, setDeleteNoteId] = useState<string | null>(null);

  const { profile } = useAuth();
  const {
    notes: serviceNotes,
    isLoading: notesLoading,
    addNote,
    updateNote,
    deleteNote,
  } = useServiceNotes(id || null);

  // Activity log for this service order
  const {
    data: activityLogs = [],
    isLoading: activityLoading,
    error: activityError,
  } = useQuery({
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

  const isOverdue = useMemo(() => {
    if (!order?.estimated_completion || ['completed', 'cancelled'].includes(order.status))
      return false;
    const est = new Date(order.estimated_completion);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    est.setHours(0, 0, 0, 0);
    return est < today;
  }, [order?.estimated_completion, order?.status]);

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
          id: 'note',
          label: 'Note',
          Icon: MessageSquare,
          count: serviceNotes.length || undefined,
        },
        { id: 'activitate', label: 'Activitate', Icon: History },
        {
          id: 'lucrari',
          label: 'Lucrări',
          Icon: Wrench,
          count: itemCount + partCount || undefined,
        },
        { id: 'garantie', label: 'Garanție', Icon: Shield },
      ],
    },
    {
      key: 'financiar',
      label: 'Financiar',
      items: [
        { id: 'documente', label: 'Documente', Icon: FileText },
        { id: 'facturare', label: 'Facturare', Icon: Receipt },
      ],
    },
    {
      key: 'media',
      label: 'Media',
      items: [{ id: 'fotografii', label: 'Fotografii', Icon: Camera }],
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
      onClick: () => order && navigate(`/service/${order.id}/editare?tab=lucrari`),
    },
    {
      label: 'Adaugă Piesă',
      icon: Plus,
      onClick: () => order && navigate(`/service/${order.id}/editare?tab=piese`),
    },
    ...(order && !linkedSale && order.car_id && order.status !== 'cancelled'
      ? [
          {
            label: 'Adaugă la pipeline',
            icon: Target,
            onClick: () =>
              navigate(
                `/pipeline/oportunitati/nou?car_id=${order.car_id}${order.customer_id ? `&customer_id=${order.customer_id}` : ''}`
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

  /* ─── Extra controls removed — global currency toggle in header ─── */

  /* ─── Header identity slot ─── */
  const headerIdentity = order ? (
    <>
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
            onClick={() => navigate(`/vanzari/${linkedSale.id}`)}
          >
            Vezi vânzarea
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
            value: formatCurrency(order.labor_total || 0),
            icon: Wrench,
            iconBg: kpiColors.amber.bg,
            iconColor: kpiColors.amber.text,
          },
          {
            label: 'Piese',
            value: formatCurrency(order.parts_total || 0),
            icon: Boxes,
            iconBg: kpiColors.purple.bg,
            iconColor: kpiColors.purple.text,
          },
          {
            label: isOverdue ? 'Total (depășit)' : 'Total',
            value: formatCurrency(computedTotal || 0),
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
            value: formatCurrency(order.labor_total || 0),
            icon: CreditCard,
            iconBg: kpiColors.amber.bg,
            iconColor: kpiColors.amber.text,
          },
          {
            label: 'Total',
            value: formatCurrency(computedTotal || 0),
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
            <div className="space-y-5">
              {/* Header subtitle info */}
              <div className="flex flex-col gap-1 text-sm text-muted-foreground">
                {customerName && (
                  <button
                    type="button"
                    className="flex items-center gap-1.5 hover:text-foreground transition-colors text-left"
                    onClick={() => order.customer_id && navigate(`/clienti/${order.customer_id}`)}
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
              </div>

              {/* Car + Order Details */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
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
                        onClick={() => window.open(`/masini/${order.car?.id}`, '_blank')}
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
                          href={`/masini/${order.car?.id}`}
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
                        <p className="text-sm text-muted-foreground flex items-center gap-1.5">
                          <Hash className="h-3.5 w-3.5 shrink-0" /> Stoc: {order.car.stock_number}
                        </p>
                      )}
                      {order.car?.vin && <VinCopyField vin={order.car.vin} />}
                      {order.car?.registration_number && (
                        <p className="text-sm text-muted-foreground flex items-center gap-1.5">
                          <FileText className="h-3.5 w-3.5 shrink-0" />{' '}
                          {order.car.registration_number}
                        </p>
                      )}
                      {order.km_at_reception != null && (
                        <p className="text-sm text-muted-foreground flex items-center gap-1.5">
                          <Gauge className="h-3.5 w-3.5 shrink-0" />{' '}
                          {order.km_at_reception.toLocaleString('ro-RO')} km la recepție
                        </p>
                      )}
                      {order.car?.mileage != null && !order.km_at_reception && (
                        <p className="text-sm text-muted-foreground flex items-center gap-1.5">
                          <Gauge className="h-3.5 w-3.5 shrink-0" />{' '}
                          {order.car.mileage.toLocaleString('ro-RO')} km
                        </p>
                      )}
                      {order.car?.list_price != null && (
                        <p className="text-sm text-muted-foreground flex items-center gap-1.5">
                          <CreditCard className="h-3.5 w-3.5 shrink-0" />{' '}
                          {order.car.list_price.toLocaleString('ro-RO')} €
                        </p>
                      )}
                    </div>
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
                <div className="space-y-0">
                  <div className="flex justify-between text-sm py-1.5 px-2 -mx-2 rounded-md hover:bg-muted/50 transition-colors">
                    <span className="text-muted-foreground">Manoperă ({itemCount} lucrări)</span>
                    <span className="font-medium">{formatCurrency(order.labor_total || 0)}</span>
                  </div>
                  <div className="flex justify-between text-sm py-1.5 px-2 -mx-2 rounded-md hover:bg-muted/50 transition-colors">
                    <span className="text-muted-foreground">Piese ({partCount} piese)</span>
                    <span className="font-medium">{formatCurrency(order.parts_total || 0)}</span>
                  </div>
                  <Separator className="my-1" />
                  <div className="flex justify-between text-base font-bold py-1.5 px-2 -mx-2 rounded-md hover:bg-muted/50 transition-colors">
                    <span>Total</span>
                    <span>{formatCurrency(computedTotal || 0)}</span>
                  </div>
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
                      onClick={() => navigate(`/clienti/${order.customer?.id}`)}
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
          id: 'lucrari',
          content: (
            <div className="space-y-5">
              {/* Lucrări */}
              <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-semibold flex items-center gap-2">
                    <Wrench className="h-4 w-4 text-primary" /> Lucrări ({itemCount})
                  </h3>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 text-sm"
                    onClick={() => navigate(`/service/${order.id}/editare?tab=lucrari`)}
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
                              {SERVICE_ITEM_TYPES.find((t) => t.value === item.item_type)?.label ||
                                item.item_type}
                            </TableCell>
                            <TableCell className="text-right">{item.quantity}</TableCell>
                            <TableCell className="text-right">
                              {formatCurrency(item.unit_price)}
                            </TableCell>
                            <TableCell className="text-right font-medium">
                              {formatCurrency(item.total_price)}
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
                  Subtotal Manoperă: {formatCurrency(order.labor_total || 0)}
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
                    className="h-8 text-sm"
                    onClick={() => navigate(`/service/${order.id}/editare?tab=piese`)}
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
                              {formatCurrency(part.unit_price)}
                            </TableCell>
                            <TableCell className="text-right font-medium">
                              {formatCurrency(part.total_price)}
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
                  Subtotal Piese: {formatCurrency(order.parts_total || 0)}
                </div>
              </div>

              <div className="flex justify-end text-lg font-bold border-t pt-3">
                Total: {formatCurrency(computedTotal || 0)}
              </div>
            </div>
          ),
        },
        {
          id: 'garantie',
          content: (() => {
            const carWarrantyDate = order.car?.warranty_date
              ? new Date(order.car.warranty_date)
              : null;
            const carWarrantyKm = order.car?.warranty_km;
            const serviceWarrantyDate = order.warranty_until
              ? new Date(order.warranty_until)
              : null;
            const now = new Date();

            const isCarWarrantyActive =
              carWarrantyDate &&
              carWarrantyDate > now &&
              (!carWarrantyKm || !order.km_at_reception || order.km_at_reception <= carWarrantyKm);
            const isCarWarrantyExpiredByDate = carWarrantyDate && carWarrantyDate <= now;
            const isCarWarrantyExpiredByKm =
              carWarrantyKm && order.km_at_reception && order.km_at_reception > carWarrantyKm;

            const isServiceWarrantyActive = serviceWarrantyDate && serviceWarrantyDate > now;

            const hasAnyWarranty = carWarrantyDate || carWarrantyKm || serviceWarrantyDate;

            if (!hasAnyWarranty) {
              return (
                <div className="flex flex-col items-center justify-center py-16 text-center">
                  <Shield className="h-10 w-10 text-muted-foreground/40 mb-3" />
                  <p className="text-sm text-muted-foreground">
                    Nu există informații de garanție pentru acest vehicul sau această comandă.
                  </p>
                </div>
              );
            }

            return (
              <div className="space-y-5">
                {/* Garanție vehicul */}
                {(carWarrantyDate || carWarrantyKm) && (
                  <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
                    <h3 className="text-sm font-semibold flex items-center gap-2 mb-4">
                      <Car className="h-4 w-4 text-primary" /> Garanție vehicul
                    </h3>
                    <div className="flex items-center gap-2 mb-4">
                      {isCarWarrantyActive ? (
                        <Badge
                          variant="outline"
                          className="rounded-md text-xs bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800"
                        >
                          <Check className="h-3 w-3 mr-1" /> Activă
                        </Badge>
                      ) : (
                        <Badge
                          variant="outline"
                          className="rounded-md text-xs bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800"
                        >
                          <AlertCircle className="h-3 w-3 mr-1" /> Expirată
                        </Badge>
                      )}
                      {isCarWarrantyExpiredByKm && !isCarWarrantyExpiredByDate && (
                        <span className="text-xs text-muted-foreground">— km depășiți</span>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                      {carWarrantyDate && (
                        <div>
                          <span className="text-muted-foreground">Expiră la:</span>
                          <p className="font-medium">
                            {safeFormat(order.car!.warranty_date, 'dd MMMM yyyy')}
                          </p>
                        </div>
                      )}
                      {carWarrantyKm != null && (
                        <div>
                          <span className="text-muted-foreground">Limită km:</span>
                          <p className="font-medium">{carWarrantyKm.toLocaleString('ro-RO')} km</p>
                        </div>
                      )}
                      {order.km_at_reception != null && (
                        <div>
                          <span className="text-muted-foreground">Km la recepție:</span>
                          <p className="font-medium">
                            {order.km_at_reception.toLocaleString('ro-RO')} km
                          </p>
                        </div>
                      )}
                      {carWarrantyKm != null && order.km_at_reception != null && (
                        <div>
                          <span className="text-muted-foreground">Km rămași:</span>
                          <p
                            className={`font-medium ${carWarrantyKm - order.km_at_reception <= 0 ? 'text-red-600' : carWarrantyKm - order.km_at_reception < 5000 ? 'text-amber-600' : ''}`}
                          >
                            {Math.max(0, carWarrantyKm - order.km_at_reception).toLocaleString(
                              'ro-RO'
                            )}{' '}
                            km
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Garanție lucrare */}
                {serviceWarrantyDate && (
                  <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
                    <h3 className="text-sm font-semibold flex items-center gap-2 mb-4">
                      <ShieldCheck className="h-4 w-4 text-primary" /> Garanție lucrare
                    </h3>
                    <div className="flex items-center gap-2 mb-4">
                      {isServiceWarrantyActive ? (
                        <Badge
                          variant="outline"
                          className="rounded-md text-xs bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800"
                        >
                          <Check className="h-3 w-3 mr-1" /> Activă
                        </Badge>
                      ) : (
                        <Badge
                          variant="outline"
                          className="rounded-md text-xs bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800"
                        >
                          <AlertCircle className="h-3 w-3 mr-1" /> Expirată
                        </Badge>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                      <div>
                        <span className="text-muted-foreground">Garanție până la:</span>
                        <p className="font-medium">
                          {safeFormat(order.warranty_until, 'dd MMMM yyyy')}
                        </p>
                      </div>
                      {serviceWarrantyDate > now && (
                        <div>
                          <span className="text-muted-foreground">Zile rămase:</span>
                          <p className="font-medium">
                            {Math.ceil(
                              (serviceWarrantyDate.getTime() - now.getTime()) /
                                (1000 * 60 * 60 * 24)
                            )}{' '}
                            zile
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })(),
        },
        {
          id: 'note',
          content: (
            <div>
              <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-sm font-semibold flex items-center gap-2">
                    <MessageSquare className="h-4 w-4 text-primary" /> Note
                  </h3>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 text-sm"
                    onClick={() => setNoteInputFocused(true)}
                  >
                    <Plus className="h-3.5 w-3.5 mr-1" />
                    Adaugă notă
                  </Button>
                </div>
                <div className="space-y-4">
                  {noteInputFocused ? (
                    <div className="space-y-5">
                      <Textarea
                        value={newNote}
                        onChange={(e) => setNewNote(e.target.value)}
                        placeholder="Scrie o notă..."
                        rows={3}
                        maxLength={2000}
                        autoFocus
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                            e.preventDefault();
                            if (!newNote.trim() || addNote.isPending) return;
                            addNote.mutate(newNote.trim(), {
                              onSuccess: () => {
                                setNewNote('');
                                setNoteInputFocused(false);
                              },
                            });
                          }
                          if (e.key === 'Escape') {
                            setNewNote('');
                            setNoteInputFocused(false);
                          }
                        }}
                      />
                      <div className="flex items-center justify-between">
                        <span className="text-xs text-muted-foreground">{newNote.length}/2000</span>
                        <div className="flex gap-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-8 text-sm"
                            onClick={() => {
                              setNewNote('');
                              setNoteInputFocused(false);
                            }}
                          >
                            Anulează
                          </Button>
                          <Button
                            size="sm"
                            className="h-8 text-sm"
                            disabled={!newNote.trim() || addNote.isPending}
                            onClick={() => {
                              if (!newNote.trim()) return;
                              addNote.mutate(newNote.trim(), {
                                onSuccess: () => {
                                  setNewNote('');
                                  setNoteInputFocused(false);
                                },
                              });
                            }}
                          >
                            {addNote.isPending ? 'Se adaugă...' : 'Adaugă'}
                          </Button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setNoteInputFocused(true)}
                      className="w-full flex items-center gap-3 rounded-md border border-border/60 bg-background px-3 h-10 text-sm text-muted-foreground hover:border-border hover:bg-muted/30 transition-colors text-left"
                    >
                      Scrie o notă...
                    </button>
                  )}
                  <Separator />
                  {notesLoading ? (
                    <div className="space-y-3">
                      <Skeleton className="h-16 w-full" />
                      <Skeleton className="h-16 w-full" />
                    </div>
                  ) : serviceNotes.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-12 text-center">
                      <MessageSquare className="h-12 w-12 text-muted-foreground/40 mb-3" />
                      <p className="text-sm text-muted-foreground">
                        Nicio notă pentru această comandă.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {serviceNotes.map((note) => (
                        <div
                          key={note.id}
                          className="group py-3 border border-border/60 hover:border-border hover:shadow-sm transition-all rounded-md px-3 bg-background overflow-hidden"
                        >
                          {editingNoteId === note.id ? (
                            <div className="space-y-5">
                              <div className="flex items-center gap-1.5 text-xs text-muted-foreground mb-1">
                                <span className="font-medium text-foreground">
                                  {note.author?.full_name || 'Necunoscut'}
                                </span>
                                <span>&middot;</span>
                                <span>{safeFormat(note.created_at, 'dd MMM yyyy, HH:mm')}</span>
                              </div>
                              <Textarea
                                value={editingNoteContent}
                                onChange={(e) => setEditingNoteContent(e.target.value)}
                                rows={3}
                                autoFocus
                                onKeyDown={(e) => {
                                  if (e.key === 'Escape') setEditingNoteId(null);
                                }}
                              />
                              <div className="flex gap-2 justify-end">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="h-8"
                                  onClick={() => setEditingNoteId(null)}
                                >
                                  Anulează
                                </Button>
                                <Button
                                  size="sm"
                                  className="h-8"
                                  disabled={!editingNoteContent.trim() || updateNote.isPending}
                                  onClick={() => {
                                    updateNote.mutate(
                                      { noteId: note.id, content: editingNoteContent.trim() },
                                      { onSuccess: () => setEditingNoteId(null) }
                                    );
                                  }}
                                >
                                  {updateNote.isPending ? 'Se salvează...' : 'Salvează'}
                                </Button>
                              </div>
                            </div>
                          ) : (
                            <>
                              <div className="flex items-center justify-between group/note">
                                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                                  <span className="font-medium text-foreground">
                                    {note.author?.full_name || 'Necunoscut'}
                                  </span>
                                  <span>&middot;</span>
                                  <span>{safeFormat(note.created_at, 'dd MMM yyyy, HH:mm')}</span>
                                  {note.updated_at && note.updated_at !== note.created_at && (
                                    <span className="italic">(editat)</span>
                                  )}
                                </div>
                                {note.created_by === profile?.id && (
                                  <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-7 w-7"
                                      onClick={() => {
                                        setEditingNoteId(note.id);
                                        setEditingNoteContent(note.content);
                                      }}
                                    >
                                      <Pencil className="h-3 w-3" />
                                    </Button>
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-7 w-7 text-destructive hover:text-destructive"
                                      onClick={() => setDeleteNoteId(note.id)}
                                      disabled={deleteNote.isPending}
                                    >
                                      <Trash2 className="h-3 w-3" />
                                    </Button>
                                  </div>
                                )}
                              </div>
                              <p className="text-sm mt-1.5 whitespace-pre-line break-words">
                                {note.content}
                              </p>
                            </>
                          )}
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
          id: 'activitate',
          content: (
            <ActivityFeed
              entries={activityLogs}
              isLoading={activityLoading}
              error={activityError}
              hideFilters
            />
          ),
        },
        {
          id: 'documente',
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
          id: 'facturare',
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
          id: 'fotografii',
          content: (
            <div>
              <ServicePhotosTab serviceOrderId={order.id} />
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
              onClick: () => order && navigate(`/service/${order.id}/editare`),
            }}
            secondaryActions={secondaryActions}
            extraControls={undefined}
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

      {/* ── Delete Note Confirmation ── */}
      <AlertDialog
        open={!!deleteNoteId}
        onOpenChange={(open) => {
          if (!open) setDeleteNoteId(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Șterge nota</AlertDialogTitle>
            <AlertDialogDescription>
              Ești sigur? Acțiunea nu poate fi anulată.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Anulează</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (deleteNoteId) deleteNote.mutate(deleteNoteId);
                setDeleteNoteId(null);
              }}
            >
              Șterge
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

/* ─── Helper component ─── */
function DetailRow({
  label,
  value,
  bold,
}: {
  label: string;
  value: string | null | undefined;
  bold?: boolean;
}) {
  return (
    <div className="flex items-center justify-between py-1.5 px-2 -mx-2 rounded-md hover:bg-muted/50 transition-colors">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className={`text-sm font-medium text-right max-w-[60%] ${bold ? 'text-base' : ''}`}>
        {value || EMPTY}
      </span>
    </div>
  );
}

function VinCopyField({ vin }: { vin: string }) {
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
