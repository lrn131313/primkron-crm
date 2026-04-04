import { useQuery } from '@tanstack/react-query';
import { addMinutes, format } from 'date-fns';
import { ro } from 'date-fns/locale';
import {
  AlertTriangle,
  Briefcase,
  Building2,
  Calendar,
  Car,
  Check,
  Clock,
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
  MapPin,
  MessageSquare,
  Pencil,
  Phone,
  Mail,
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
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { CarStatusBadge } from '@/components/cars/CarStatusBadge';
import { CustomerTypeBadge } from '@/components/customers/CustomerTypeBadge';
import { CustomerStatusBadge } from '@/components/customers/LeadStatusBadge';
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
import { TestDriveActivityLog } from '@/components/test-drives/TestDriveActivityLog';
import { TestDriveChecklistCard } from '@/components/test-drives/TestDriveChecklist';
import { TestDriveDocumentsCard } from '@/components/test-drives/TestDriveDocuments';
import { TestDriveIncidentTab } from '@/components/test-drives/TestDriveIncidentTab';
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
import { parseChecklist, useLogTestDriveActivity } from '@/hooks/useTestDriveExtras';
import { useTestDriveIncident } from '@/hooks/useTestDriveIncident';
import { type TestDriveNote, useTestDriveNotes } from '@/hooks/useTestDriveNotes';
import { supabase } from '@/integrations/supabase/client';

// ── Constants ──────────────────────────────────────────────────────────────────

const EMPTY = '—';

const VALID_TABS = ['info', 'notes', 'activity', 'documents', 'incident'];

const STATUS_OPTIONS: StatusOption[] = [
  {
    value: 'scheduled',
    label: 'Programat',
    triggerClass: 'bg-blue-100 text-blue-700 border-blue-200 hover:bg-blue-200',
  },
  {
    value: 'completed',
    label: 'Finalizat',
    triggerClass: 'bg-green-100 text-green-700 border-green-200 hover:bg-green-200',
  },
  {
    value: 'cancelled',
    label: 'Anulat',
    triggerClass: 'bg-red-100 text-red-700 border-red-200 hover:bg-red-200',
  },
  {
    value: 'no_show',
    label: 'Neprezentat',
    triggerClass: 'bg-gray-100 text-gray-700 border-gray-200 hover:bg-gray-200',
  },
];

const safeFormat = (dateStr: string | null | undefined, fmt: string): string => {
  if (!dateStr) return EMPTY;
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return EMPTY;
  return format(d, fmt, { locale: ro });
};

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

// ── Main Component ─────────────────────────────────────────────────────────────

export default function TestDriveDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { profile } = useAuth();

  const { activeTab, changeTab } = useDetailPageTabs({ validTabs: VALID_TABS });

  // ── Data hooks ───────────────────────────────────────────────────────────────
  const { data: td, isLoading, error } = useTestDriveById(id);
  const updateStatus = useUpdateTestDriveStatus();
  const updateTd = useUpdateTestDrive();
  const deleteTd = useDeleteTestDrive();
  const updateInterested = useUpdateTestDriveInterested();
  const logActivity = useLogTestDriveActivity();
  const createTestDriveMutation = useCreateTestDrive();

  // Linked sale query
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

  // Notes (internal only — feedback removed per spec)
  const {
    notes: internalNotes,
    isLoading: notesLoading,
    addNote,
    updateNote,
    deleteNote,
  } = useTestDriveNotes(id || null, 'note');

  // Incident (for sidebar badge)
  const { incident } = useTestDriveIncident(id || '');

  // ── UI state ─────────────────────────────────────────────────────────────────
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleRoute, setRescheduleRoute] = useState('');
  const [rescheduleDuration, setRescheduleDuration] = useState('');
  const [newNote, setNewNote] = useState('');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingNoteContent, setEditingNoteContent] = useState('');

  // ── Action handlers ──────────────────────────────────────────────────────────

  const handleStatusChange = async (status: string) => {
    if (!td || updateStatus.isPending) return;
    try {
      await updateStatus.mutateAsync({ id: td.id, status });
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

  // ── Derived values (only when td exists) ─────────────────────────────────────

  const carLabel = td?.car ? `${td.car.make} ${td.car.model} (${td.car.year})` : EMPTY;
  const customerName = td?.customer
    ? td.customer.customer_type === 'business'
      ? td.customer.company_name || EMPTY
      : `${td.customer.first_name || ''} ${td.customer.last_name || ''}`.trim() || EMPTY
    : EMPTY;
  const testDriveTitle =
    customerName !== EMPTY && carLabel !== EMPTY
      ? `${customerName} — ${carLabel}`
      : customerName !== EMPTY
        ? customerName
        : carLabel;
  const agentLabel = td?.agent
    ? td.agent.full_name ||
      `${td.agent.first_name || ''} ${td.agent.last_name || ''}`.trim() ||
      EMPTY
    : EMPTY;
  const kmStart = td?.test_drive_km_start ?? null;
  const kmEnd = td?.test_drive_km_end ?? null;
  const kmDriven = kmStart != null && kmEnd != null && kmEnd >= kmStart ? kmEnd - kmStart : null;
  const kmError = kmStart != null && kmEnd != null && kmEnd < kmStart;

  const endTime =
    td?.test_drive_date && td?.test_drive_duration
      ? (() => {
          const start = new Date(td.test_drive_date);
          return Number.isNaN(start.getTime())
            ? null
            : format(addMinutes(start, td.test_drive_duration), 'HH:mm');
        })()
      : null;

  const carSpecs = td?.car
    ? [
        td.car.engine,
        td.car.horsepower ? `${td.car.horsepower} CP` : null,
        transmissionLabel(td.car.transmission),
        fuelLabel(td.car.fuel_type),
      ]
        .filter(Boolean)
        .join(' · ')
    : null;

  // ── Sidebar sections ─────────────────────────────────────────────────────────

  const sidebarSections: SidebarSection[] = [
    {
      key: 'general',
      label: 'General',
      items: [
        { id: 'info', label: 'Info', Icon: Info },
        {
          id: 'notes',
          label: 'Note',
          Icon: MessageSquare,
          count: internalNotes?.length || undefined,
        },
        { id: 'activity', label: 'Activitate', Icon: History },
      ],
    },
    {
      key: 'financiar',
      label: 'Financiar',
      items: [{ id: 'documents', label: 'Documente', Icon: FileText }],
    },
    {
      key: 'interactiuni',
      label: 'Interacțiuni',
      items: [
        {
          id: 'incident',
          label: 'Incident',
          Icon: AlertTriangle,
          alertCount: incident ? 1 : undefined,
        },
      ],
    },
  ];

  // ── KPI configs ──────────────────────────────────────────────────────────────

  const kpiConfigs: Record<string, KPICardConfig[]> = {
    default: [
      {
        label: 'Data programată',
        value: safeFormat(td?.test_drive_date, 'dd MMM yyyy'),
        icon: Calendar,
        iconBg: kpiColors.blue.bg,
        iconColor: kpiColors.blue.text,
      },
      {
        label: 'Durată',
        value: td?.test_drive_duration ? `${td.test_drive_duration} min` : EMPTY,
        icon: Clock,
        iconBg: kpiColors.purple.bg,
        iconColor: kpiColors.purple.text,
      },
      {
        label: 'KM start',
        value: kmStart != null ? kmStart.toLocaleString('ro-RO') : EMPTY,
        icon: Gauge,
        iconBg: kpiColors.amber.bg,
        iconColor: kpiColors.amber.text,
      },
      {
        label: 'KM final',
        value: kmError
          ? 'Eroare'
          : kmEnd != null
            ? kmEnd.toLocaleString('ro-RO')
            : EMPTY,
        icon: Gauge,
        iconBg: kpiColors.emerald.bg,
        iconColor: kpiColors.emerald.text,
      },
    ],
  };

  // ── Secondary actions ────────────────────────────────────────────────────────

  const secondaryActions: HeaderAction[] = [
    {
      label: 'Reprogramează',
      icon: RefreshCw,
      onClick: () => setRescheduleOpen(true),
    },
    {
      label: 'Raportează Incident',
      icon: AlertTriangle,
      onClick: () => changeTab('incident'),
    },
    {
      label: 'Anulează',
      icon: X,
      onClick: () => handleStatusChange('cancelled'),
      visibleStatuses: ['scheduled'],
    },
    {
      label: 'Creează Ofertă',
      icon: Briefcase,
      onClick: () => {
        if (!td) return;
        const params = new URLSearchParams();
        params.set('customerId', td.customer_id);
        if (td.car_id) params.set('carId', td.car_id);
        params.set('source', 'test_drive');
        navigate(`/pipeline/deals/new?${params.toString()}`);
      },
      visibleStatuses: ['completed'],
    },
    {
      label: 'Șterge',
      icon: Trash2,
      onClick: () => setDeleteOpen(true),
      destructive: true,
    },
  ];

  // ── Extra controls (phone button) ────────────────────────────────────────────

  const extraControls = td?.customer?.phone ? (
    <Button variant="ghost" size="icon" className="h-8 w-8" asChild>
      <a
        href={`tel:${td.customer.phone.replace(/[^0-9+\-]/g, '')}`}
        aria-label="Sună clientul"
      >
        <Phone className="h-4 w-4" />
      </a>
    </Button>
  ) : null;

  // ── Primary action (conditional on status) ───────────────────────────────────

  const primaryAction =
    td?.status === 'scheduled'
      ? {
          label: 'Finalizează',
          icon: Check,
          onClick: () => handleStatusChange('completed'),
          disabled: updateStatus.isPending,
        }
      : {
          label: 'Editează',
          icon: Pencil,
          onClick: () => navigate(`/test-drives/${td?.id}/edit`),
        };

  // ── Pre-drive checklist state ────────────────────────────────────────────────

  const checklist = td ? parseChecklist(td.test_drive_checklist) : null;
  const checklistLabels: Record<string, string> = {
    id_verified: 'Permis conducere',
    agreement_signed: 'Consimțământ GDPR',
    insurance_active: 'Asigurare RCA/CASCO',
  };
  const missingChecks = checklist
    ? Object.entries(checklistLabels).filter(
        ([key]) => !checklist[key as keyof typeof checklist],
      )
    : [];
  const showChecklistWarning =
    missingChecks.length > 0 && td?.status !== 'cancelled' && td?.status !== 'no_show';

  // ── Tab content ──────────────────────────────────────────────────────────────

  const tabs = td
    ? [
        {
          id: 'info',
          content: (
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

              {/* Pre-drive checklist warning */}
              {showChecklistWarning && (
                <div className="rounded-md border border-amber-300 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-700 px-4 py-3">
                  <p className="text-sm font-medium text-amber-800 dark:text-amber-300">
                    {missingChecks.length === Object.keys(checklistLabels).length
                      ? 'Nicio verificare pre-drive completată'
                      : `${missingChecks.length} verificăr${missingChecks.length === 1 ? 'e' : 'i'} incomplet${missingChecks.length === 1 ? 'ă' : 'e'}`}
                  </p>
                  <ul className="mt-1 space-y-0.5">
                    {missingChecks.map(([key, label]) => (
                      <li
                        key={key}
                        className="text-xs text-amber-700 dark:text-amber-400 flex items-center gap-1.5"
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-amber-500 shrink-0" />
                        {label}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Client + Car enriched cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Client Card */}
                <Card>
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
                          onClick={() => navigate(`/customers/${td.customer?.id}`)}
                          aria-label="Deschide profil client"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="px-4 pb-4 space-y-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        className="font-semibold text-sm hover:underline text-left"
                        onClick={() => navigate(`/customers/${td.customer?.id}`)}
                      >
                        {customerName}
                      </button>
                      {td.customer && <CustomerTypeBadge type={td.customer.customer_type} />}
                    </div>
                    {td.customer?.customer_type === 'business' &&
                      (td.customer.representative_first_name ||
                        td.customer.representative_last_name) && (
                        <p className="text-xs text-muted-foreground">
                          Repr:{' '}
                          {`${td.customer.representative_first_name || ''} ${td.customer.representative_last_name || ''}`.trim() ||
                            '—'}
                        </p>
                      )}
                    {(td.customer?.cnp || td.customer?.cui) && (
                      <p className="text-xs text-muted-foreground font-mono">
                        {td.customer.customer_type === 'business' ? 'CUI' : 'CNP'}:{' '}
                        {td.customer.customer_type === 'business'
                          ? td.customer.cui
                          : td.customer.cnp}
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
                <Card>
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
                          onClick={() => navigate(`/cars/${td.car?.id}`)}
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
                        <button
                          type="button"
                          className="font-semibold text-sm hover:underline text-left"
                          onClick={() => navigate(`/cars/${td.car?.id}`)}
                        >
                          {carLabel}
                        </button>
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
                                await navigator.clipboard.writeText(td.car?.vin ?? '');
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

              {/* Detalii Test Drive + Info (2 cols on desktop) */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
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
                        <span className="text-muted-foreground ml-1">
                          (sfârșit ~{endTime})
                        </span>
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
                        <span className="font-medium">
                          {kmDriven.toLocaleString('ro-RO')} km
                        </span>
                      </DetailRow>
                    )}
                    {kmError && (
                      <p className="text-xs text-amber-600 pl-7 pb-1">
                        KM final este mai mic decât KM start
                      </p>
                    )}
                    <Separator className="my-2" />
                    <DetailRow icon={UserIcon} label="Agent">
                      {agentLabel}
                    </DetailRow>
                  </CardContent>
                </Card>

                <div className="space-y-3">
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
                            onClick={() =>
                              updateInterested.mutate({ id: td.id, interested: true })
                            }
                          >
                            <ThumbsUp className="h-3.5 w-3.5 mr-1" /> Da
                          </Button>
                          <Button
                            variant={
                              td.test_drive_interested === false ? 'destructive' : 'outline'
                            }
                            size="sm"
                            className="h-7 px-2.5"
                            disabled={updateInterested.isPending}
                            onClick={() =>
                              updateInterested.mutate({ id: td.id, interested: false })
                            }
                          >
                            <ThumbsDown className="h-3.5 w-3.5 mr-1" /> Nu
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>

                  {/* Pre-drive Checklist */}
                  <TestDriveChecklistCard
                    testDriveId={td.id}
                    rawChecklist={td.test_drive_checklist}
                  />

                  {/* Metadata */}
                  <Card>
                    <CardHeader className="pb-2 pt-4 px-4">
                      <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-1.5">
                        <Info className="h-4 w-4" /> Informații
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
              </div>
            </div>
          ),
        },
        {
          id: 'notes',
          content: (
            <div className="max-w-2xl space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Note</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4 px-4 sm:px-6">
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
                  ) : internalNotes.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-12 text-center">
                      <div className="rounded-full bg-muted p-3">
                        <StickyNote className="h-8 w-8 text-muted-foreground" />
                      </div>
                      <p className="mt-3 text-sm text-muted-foreground">
                        Nicio notă adăugată.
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
                              { onSuccess: () => setEditingNoteId(null) },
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
            </div>
          ),
        },
        {
          id: 'activity',
          content: (
            <div className="max-w-2xl">
              <TestDriveActivityLog testDriveId={td.id} />
            </div>
          ),
        },
        {
          id: 'documents',
          content: (
            <div className="max-w-2xl">
              <TestDriveDocumentsCard testDriveId={td.id} />
            </div>
          ),
        },
        {
          id: 'incident',
          content: (
            <TestDriveIncidentTab
              testDriveId={td.id}
              carId={td.car_id}
              testDriveStatus={td.status}
              kmEnd={td.test_drive_km_end}
            />
          ),
        },
      ]
    : [];

  // ── Render ───────────────────────────────────────────────────────────────────

  return (
    <>
      <DetailPageLayout
        isLoading={isLoading}
        entityExists={!error && !!td}
        notFoundRedirect="/test-drives"
        notFoundMessage="Test drive-ul nu a fost găsit."
        header={
          <DetailPageHeader
            backTo="/test-drives"
            backLabel="Înapoi la test drive-uri"
            identity={<h1 className="text-xl font-bold truncate">{testDriveTitle}</h1>}
            status={td?.status || 'scheduled'}
            statusOptions={STATUS_OPTIONS}
            onStatusChange={handleStatusChange}
            isStatusDisabled={updateStatus.isPending}
            primaryAction={primaryAction}
            secondaryActions={secondaryActions}
            extraControls={extraControls}
          />
        }
        sidebarSections={sidebarSections}
        sidebarStorageKey="td-nav-collapsed"
        activeTab={activeTab}
        onTabChange={changeTab}
        kpiConfigs={kpiConfigs}
        tabs={tabs}
      />

      {/* ── Dialogs ── */}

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
                placeholder={td?.test_drive_route || 'ex: Centru → Periferie'}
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
                const opts = Array.from(
                  { length: Math.floor(maxDur / 5) },
                  (_, i) => (i + 1) * 5,
                );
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
    </>
  );
}

// ── Sub-components ─────────────────────────────────────────────────────────────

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
            <Button
              variant="ghost"
              size="sm"
              className="h-6 px-2 text-destructive hover:text-destructive"
              onClick={onDelete}
              disabled={isDeleting}
            >
              <Trash2 className="h-3 w-3 mr-1" /> Șterge
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
