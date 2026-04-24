import { useQuery } from '@tanstack/react-query';
import { addMinutes, format } from 'date-fns';
import { ro } from 'date-fns/locale';
import {
  AlertTriangle,
  Briefcase,
  Calendar,
  Check,
  ChevronDown,
  Clock,
  ExternalLink,
  FileText,
  Gauge,
  HandCoins,
  History,
  Info,
  Loader2,
  MessageSquare,
  Paperclip,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Route,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { FieldGrid } from '@/components/customers/FieldGrid';
import {
  ActivityFeed,
  DetailPageHeader,
  DetailPageLayout,
  type HeaderAction,
  type KPICardConfig,
  kpiColors,
  type SidebarSection,
  type StatusOption,
  useDetailPageTabs,
} from '@/components/detail-pages';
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
import { Button } from '@/components/ui/button';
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
import { useAuth } from '@/hooks/useAuth';
import { useTestDriveById } from '@/hooks/useTestDriveById';
import {
  parseChecklist,
  useLogTestDriveActivity,
  useTestDriveActivity,
} from '@/hooks/useTestDriveExtras';
import { useTestDriveIncident } from '@/hooks/useTestDriveIncident';
import { useTestDriveMutations } from '@/hooks/useTestDriveMutations';
import { type TestDriveNote, useTestDriveNotes } from '@/hooks/useTestDriveNotes';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';
import { cn } from '@/lib/utils';

// ── Constants ──────────────────────────────────────────────────────────────────

const EMPTY = '—';

const VALID_TABS = ['info', 'note', 'activitate', 'documente', 'incident'];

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

// Action-based icon mapping for TD activity feed. Canonical action_types are
// produced by `useTestDriveMutations`, `useTestDriveNotes`, `useTestDriveExtras`
// and the incident hook. Every surface uses this config so rows are visually
// distinguishable (INV-42 + INV-41).
const TEST_DRIVE_ACTION_CONFIG: Record<string, { icon: typeof Route; bg: string }> = {
  created: { icon: FileText, bg: 'bg-emerald-500' },
  status_changed: { icon: Route, bg: 'bg-blue-500' },
  updated: { icon: Pencil, bg: 'bg-amber-500' },
  km_end_updated: { icon: Gauge, bg: 'bg-amber-500' },
  interested_toggled: { icon: ThumbsUp, bg: 'bg-purple-500' },
  deleted: { icon: Trash2, bg: 'bg-red-500' },
  checklist_updated: { icon: Check, bg: 'bg-teal-500' },
  customer_feedback_updated: { icon: MessageSquare, bg: 'bg-indigo-500' },
  note_created: { icon: MessageSquare, bg: 'bg-purple-500' },
  note_updated: { icon: Pencil, bg: 'bg-purple-500' },
  note_deleted: { icon: Trash2, bg: 'bg-red-500' },
  attachment_uploaded: { icon: Upload, bg: 'bg-sky-500' },
  attachment_deleted: { icon: Paperclip, bg: 'bg-red-500' },
  incident_reported: { icon: AlertTriangle, bg: 'bg-orange-500' },
  incident_updated: { icon: AlertTriangle, bg: 'bg-orange-500' },
  rescheduled: { icon: Calendar, bg: 'bg-blue-500' },
};

// Client-side state-machine — mirrors DB `_validate_test_drive_status_transition`
// plus the `scheduled → completed` shortcut that the "Finalizează" primary action
// needs. Terminal statuses (cancelled, no_show, completed) don't expose any
// onward transitions — prevents the user from silently bypassing server rules
// via the direct-UPDATE path in useTestDriveMutations.
const ALLOWED_STATUS_TRANSITIONS: Record<string, readonly string[]> = {
  scheduled: ['scheduled', 'completed', 'cancelled', 'no_show'],
  in_progress: ['in_progress', 'completed', 'cancelled'],
  completed: ['completed'],
  cancelled: ['cancelled'],
  no_show: ['no_show'],
};

function getAvailableStatusOptions(current: string | null | undefined): StatusOption[] {
  const allowed = ALLOWED_STATUS_TRANSITIONS[current ?? 'scheduled'] ?? ['scheduled'];
  return STATUS_OPTIONS.filter((o) => allowed.includes(o.value));
}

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
  const { update: updateTd, remove: deleteTd } = useTestDriveMutations();
  // status + interested flow through the same generic `update` mutation now.
  const updateStatus = updateTd;
  const updateInterested = updateTd;
  const logActivity = useLogTestDriveActivity();

  // Linked sale query
  const { data: linkedSale } = useQuery({
    queryKey: queryKeys.tdLinkedSale(td?.customer_id, td?.car_id),
    queryFn: async () => {
      if (!td?.customer_id || !td?.car_id) return null;
      const { data, error } = await supabase
        .from('sales')
        .select('id, status')
        .eq('customer_id', td.customer_id)
        .eq('car_id', td.car_id)
        .is('deleted_at', null)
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

  // Activity log
  const { data: tdActivity = [], isLoading: tdActivityLoading } = useTestDriveActivity(id);
  const tdActivityEntries = tdActivity.map((entry) => ({
    ...entry,
    entity_type: 'test_drive' as const,
    entity_id: id || null,
  }));

  // ── UI state ─────────────────────────────────────────────────────────────────
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleRoute, setRescheduleRoute] = useState('');
  const [rescheduleDuration, setRescheduleDuration] = useState('');
  const [newNote, setNewNote] = useState('');
  const [noteInputFocused, setNoteInputFocused] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingNoteContent, setEditingNoteContent] = useState('');
  const [infoDetailsExpanded, setInfoDetailsExpanded] = useState(true);
  // Re-sync per-TD localStorage preference whenever the route param changes,
  // not just on first mount — React Router reuses this component across
  // different TD ids.
  useEffect(() => {
    if (!id) return;
    try {
      const saved = localStorage.getItem(`crm:td_details_expanded:${id}`);
      setInfoDetailsExpanded(saved !== null ? saved === 'true' : true);
    } catch {
      setInfoDetailsExpanded(true);
    }
  }, [id]);
  const toggleInfoDetails = () => {
    const next = !infoDetailsExpanded;
    setInfoDetailsExpanded(next);
    try {
      if (id) localStorage.setItem(`crm:td_details_expanded:${id}`, String(next));
    } catch {
      /* ignore */
    }
  };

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
      navigate('/test-drive');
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
  const carTitleLabel = td?.car ? `${td.car.make} ${td.car.model}` : EMPTY;
  const customerName = td?.customer
    ? td.customer.customer_type === 'business'
      ? td.customer.company_name || EMPTY
      : `${td.customer.first_name || ''} ${td.customer.last_name || ''}`.trim() || EMPTY
    : EMPTY;
  const testDriveTitle =
    customerName !== EMPTY && carTitleLabel !== EMPTY
      ? `${customerName} — ${carTitleLabel}`
      : customerName !== EMPTY
        ? customerName
        : carTitleLabel;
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

  const _carSpecs = td?.car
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
          id: 'note',
          label: 'Note',
          Icon: MessageSquare,
          count: internalNotes?.length || undefined,
        },
        { id: 'activitate', label: 'Activitate', Icon: History },
      ],
    },
    {
      key: 'financiar',
      label: 'Financiar',
      items: [{ id: 'documente', label: 'Documente', Icon: FileText }],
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
        value: kmError ? 'Eroare' : kmEnd != null ? kmEnd.toLocaleString('ro-RO') : EMPTY,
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
        navigate(`/pipeline/oportunitati/nou?${params.toString()}`);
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
      <a href={`tel:${td.customer.phone.replace(/[^0-9+-]/g, '')}`} aria-label="Sună clientul">
        <Phone className="h-4 w-4" />
      </a>
    </Button>
  ) : null;

  // ── Primary action (conditional on status) ───────────────────────────────────

  const primaryAction = !td
    ? undefined
    : td.status === 'scheduled'
      ? {
          label: 'Finalizează',
          icon: Check,
          onClick: () => handleStatusChange('completed'),
          disabled: updateStatus.isPending,
        }
      : {
          label: 'Editează',
          icon: Pencil,
          onClick: () => navigate(`/test-drive/${td.id}/editare`),
        };

  // ── Pre-drive checklist state ────────────────────────────────────────────────

  const checklist = td ? parseChecklist(td.test_drive_checklist) : null;
  const checklistLabels: Record<string, string> = {
    id_verified: 'Permis conducere',
    agreement_signed: 'Consimțământ GDPR',
    insurance_active: 'Asigurare RCA/CASCO',
  };
  const missingChecks = checklist
    ? Object.entries(checklistLabels).filter(([key]) => !checklist[key as keyof typeof checklist])
    : [];
  const showChecklistWarning =
    missingChecks.length > 0 && td?.status !== 'cancelled' && td?.status !== 'no_show';

  // ── Tab content ──────────────────────────────────────────────────────────────

  const tabs = td
    ? [
        {
          id: 'info',
          content: (
            <div className="flex flex-col gap-5">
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
                    onClick={() => navigate(`/vanzari/${linkedSale.id}`)}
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

              <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-3 items-start">
                {/* LEFT: single catchall card with FieldGrid sections (INV-31, INV-33) */}
                <div className="flex flex-col gap-5">
                  <div className="rounded-xl border border-border bg-card p-5">
                    <div className="flex items-center justify-between mb-4 h-8">
                      <h3 className="text-sm font-semibold flex items-center gap-2">
                        <Info className="h-4 w-4 text-primary" />
                        Detalii Test Drive
                      </h3>
                      <button
                        type="button"
                        onClick={toggleInfoDetails}
                        className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
                      >
                        {infoDetailsExpanded ? 'Ascunde Detalii' : 'Arată Detalii'}
                        <ChevronDown
                          className={cn(
                            'h-3 w-3 transition-transform duration-200',
                            infoDetailsExpanded && 'rotate-180'
                          )}
                        />
                      </button>
                    </div>

                    <div
                      className="grid overflow-hidden transition-[grid-template-rows] duration-300 ease-in-out"
                      style={{ gridTemplateRows: infoDetailsExpanded ? '1fr' : '0fr' }}
                    >
                      <div className="min-h-0 overflow-hidden">
                        <FieldGrid
                          title="Client"
                          bare
                          collapsible
                          defaultExpanded
                          storageKey={`crm:td_section_client:${td.id}`}
                          fields={[
                            {
                              label: 'Nume',
                              value: customerName || null,
                              href: td.customer ? `/clienti/${td.customer.id}` : undefined,
                              hrefTarget: '_blank',
                            },
                            {
                              label: 'Tip',
                              value: td.customer?.customer_type
                                ? td.customer.customer_type === 'business'
                                  ? 'Persoană Juridică'
                                  : 'Persoană Fizică'
                                : null,
                            },
                            ...(td.customer?.customer_type === 'business'
                              ? [
                                  {
                                    label: 'CUI',
                                    value: td.customer.cui,
                                    copyable: true,
                                  },
                                  {
                                    label: 'Reprezentant',
                                    value:
                                      td.customer.representative_first_name ||
                                      td.customer.representative_last_name
                                        ? `${td.customer.representative_first_name || ''} ${td.customer.representative_last_name || ''}`.trim()
                                        : null,
                                  },
                                ]
                              : [
                                  {
                                    label: 'CNP',
                                    value: td.customer?.cnp,
                                    copyable: true,
                                  },
                                ]),
                            {
                              label: 'Telefon',
                              value: td.customer?.phone,
                              copyable: true,
                              linkType: 'phone',
                            },
                            {
                              label: 'Email',
                              value: td.customer?.email,
                              copyable: true,
                              linkType: 'email',
                            },
                            { label: 'Oraș', value: td.customer?.city },
                            { label: 'Județ', value: td.customer?.county },
                          ]}
                        />

                        <FieldGrid
                          title="Mașină"
                          bare
                          collapsible
                          defaultExpanded
                          storageKey={`crm:td_section_car:${td.id}`}
                          fields={[
                            {
                              label: 'Mașină',
                              value: carLabel || null,
                              href: td.car ? `/masini/${td.car.id}` : undefined,
                              hrefTarget: '_blank',
                            },
                            { label: 'VIN', value: td.car?.vin, copyable: true },
                            {
                              label: 'Nr. Stoc',
                              value: td.car?.stock_number,
                              copyable: true,
                            },
                            {
                              label: 'Nr. Înmatriculare',
                              value: td.car?.registration_number,
                              copyable: true,
                            },
                            {
                              label: 'Kilometraj',
                              value:
                                td.car?.mileage != null
                                  ? `${td.car.mileage.toLocaleString('ro-RO')} km`
                                  : null,
                            },
                            {
                              label: 'Preț Listat',
                              value:
                                td.car?.list_price != null
                                  ? `${td.car.list_price.toLocaleString('ro-RO')} €`
                                  : null,
                            },
                          ]}
                        />

                        <FieldGrid
                          title="Programare"
                          bare
                          collapsible
                          defaultExpanded
                          storageKey={`crm:td_section_programare:${td.id}`}
                          fields={[
                            {
                              label: 'Data și Ora',
                              value: safeFormat(td.test_drive_date, 'dd MMMM yyyy, HH:mm'),
                            },
                            { label: 'Rută', value: td.test_drive_route },
                            {
                              label: 'Durată',
                              value: td.test_drive_duration
                                ? `${td.test_drive_duration} minute${endTime ? ` (sfârșit ~${endTime})` : ''}`
                                : null,
                            },
                            { label: 'Agent', value: agentLabel },
                            {
                              label: 'KM Start',
                              value: kmStart != null ? kmStart.toLocaleString('ro-RO') : null,
                            },
                            {
                              label: 'KM Final',
                              value: kmEnd != null ? kmEnd.toLocaleString('ro-RO') : null,
                            },
                            ...(kmDriven != null
                              ? [
                                  {
                                    label: 'Distanță',
                                    value: `${kmDriven.toLocaleString('ro-RO')} km`,
                                  },
                                ]
                              : []),
                          ]}
                        />

                        {kmError && (
                          <p className="text-xs text-amber-600 dark:text-amber-400 mt-3 px-3.5">
                            KM final este mai mic decât KM start
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* RIGHT sidebar (360px, INV-2): aux cards */}
                <div className="flex flex-col gap-5">
                  {/* Interested toggle */}
                  <div className="rounded-xl border border-border bg-card p-5">
                    <div className="flex items-center justify-between mb-4 h-8">
                      <h3 className="text-sm font-semibold flex items-center gap-2">
                        <ThumbsUp className="h-4 w-4 text-primary" />
                        Client interesat?
                      </h3>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        variant={td.test_drive_interested === true ? 'default' : 'outline'}
                        size="sm"
                        className="h-8 flex-1"
                        disabled={updateInterested.isPending}
                        onClick={() =>
                          updateInterested.mutate({ id: td.id, test_drive_interested: true })
                        }
                      >
                        <ThumbsUp className="h-3.5 w-3.5 mr-1" /> Da
                      </Button>
                      <Button
                        variant={td.test_drive_interested === false ? 'destructive' : 'outline'}
                        size="sm"
                        className="h-8 flex-1"
                        disabled={updateInterested.isPending}
                        onClick={() =>
                          updateInterested.mutate({ id: td.id, test_drive_interested: false })
                        }
                      >
                        <ThumbsDown className="h-3.5 w-3.5 mr-1" /> Nu
                      </Button>
                    </div>
                  </div>

                  {/* Pre-drive Checklist */}
                  <TestDriveChecklistCard
                    testDriveId={td.id}
                    rawChecklist={td.test_drive_checklist}
                  />

                  {/* Metadata */}
                  <div className="rounded-xl border border-border bg-card p-5">
                    <div className="flex items-center justify-between mb-4 h-8">
                      <h3 className="text-sm font-semibold flex items-center gap-2">
                        <Info className="h-4 w-4 text-primary" />
                        Informații
                      </h3>
                    </div>
                    <div className="space-y-1.5">
                      <div className="flex justify-between text-sm">
                        <span className="text-muted-foreground">Creat</span>
                        <span>{safeFormat(td.created_at, 'dd.MM.yyyy, HH:mm')}</span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-muted-foreground">Actualizat</span>
                        <span>{safeFormat(td.updated_at, 'dd.MM.yyyy, HH:mm')}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ),
        },
        {
          id: 'note',
          content: (
            <div className="space-y-4">
              <div className="rounded-xl border border-border bg-card p-5">
                <div className="flex items-center justify-between mb-4 h-8">
                  <h3 className="text-sm font-semibold flex items-center gap-2">
                    <MessageSquare className="h-4 w-4 text-primary" /> Note
                  </h3>
                  <Button
                    size="sm"
                    className="h-8 text-sm"
                    onClick={() => setNoteInputFocused(true)}
                  >
                    <Plus className="h-3.5 w-3.5 mr-1" />
                    Notă
                  </Button>
                </div>
                <div className="space-y-4">
                  {noteInputFocused ? (
                    <div className="space-y-5">
                      <Textarea
                        value={newNote}
                        onChange={(e) => setNewNote(e.target.value)}
                        placeholder="Scrie o notă..."
                        className="bg-muted/30"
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
                            className="h-8"
                            onClick={() => {
                              setNewNote('');
                              setNoteInputFocused(false);
                            }}
                          >
                            Anulează
                          </Button>
                          <Button
                            size="sm"
                            className="h-8"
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
                      className="w-full flex items-center gap-3 rounded-md border border-border/60 bg-muted/30 px-3 h-10 text-sm text-muted-foreground hover:border-border hover:bg-muted/50 transition-colors text-left"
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
                  ) : internalNotes.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-12 text-center">
                      <div className="rounded-full bg-muted p-3">
                        <MessageSquare className="h-8 w-8 text-muted-foreground" />
                      </div>
                      <p className="mt-3 text-sm text-muted-foreground">Nicio notă adăugată.</p>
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
                </div>
              </div>
            </div>
          ),
        },
        {
          id: 'activitate',
          content: (
            <ActivityFeed
              entries={tdActivityEntries}
              isLoading={tdActivityLoading}
              actionConfig={TEST_DRIVE_ACTION_CONFIG}
              hideFilters
            />
          ),
        },
        {
          id: 'documente',
          content: (
            <div>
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
        notFoundRedirect="/test-drive"
        notFoundMessage="Test drive-ul nu a fost găsit."
        header={
          <DetailPageHeader
            backTo="/test-drive"
            backLabel="Înapoi la test drive-uri"
            identity={<h1 className="text-xl font-bold truncate">{testDriveTitle}</h1>}
            status={td?.status || 'scheduled'}
            statusOptions={getAvailableStatusOptions(td?.status)}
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
                className="h-8 text-sm"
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
                    <SelectTrigger className="h-8 text-sm">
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
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-sm"
              onClick={() => setRescheduleOpen(false)}
            >
              Anulează
            </Button>
            <Button
              size="sm"
              className="h-8 text-sm"
              onClick={handleReschedule}
              disabled={!rescheduleDate || updateTd.isPending}
            >
              {updateTd.isPending && <Loader2 className="h-3.5 w-3.5 mr-2 animate-spin" />}
              Reprogramează
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

// ── Sub-components ─────────────────────────────────────────────────────────────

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
    <div className="group py-3 border border-border/60 hover:border-border hover:shadow-sm transition-all rounded-md px-3 bg-muted/30 overflow-hidden">
      {isEditing ? (
        <div className="space-y-5">
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground mb-1">
            <span className="font-medium text-foreground">
              {note.author?.full_name || 'Necunoscut'}
            </span>
            <span>&middot;</span>
            <span>{safeFormat(note.created_at, 'dd MMM yyyy, HH:mm')}</span>
          </div>
          <Textarea
            value={editContent}
            onChange={(e) => onEditContentChange(e.target.value)}
            rows={3}
            autoFocus
            onKeyDown={(e) => {
              if (e.key === 'Escape') onCancelEdit();
            }}
          />
          <div className="flex gap-2 justify-end">
            <Button variant="ghost" size="sm" className="h-8" onClick={onCancelEdit}>
              Anulează
            </Button>
            <Button
              size="sm"
              className="h-8"
              disabled={!editContent.trim() || isSaving}
              onClick={onSave}
            >
              {isSaving ? 'Se salvează...' : 'Salvează'}
            </Button>
          </div>
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span className="font-medium text-foreground">
                {note.author?.full_name || 'Necunoscut'}
              </span>
              <span>&middot;</span>
              <span>{safeFormat(note.created_at, 'dd MMM yyyy, HH:mm')}</span>
              {wasEdited && <span className="italic">(editat)</span>}
            </div>
            {note.created_by === currentUserId && (
              <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                <Button variant="ghost" size="icon" className="h-7 w-7" onClick={onStartEdit}>
                  <Pencil className="h-3.5 w-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 text-destructive hover:text-destructive"
                  onClick={onDelete}
                  disabled={isDeleting}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            )}
          </div>
          <p className="text-sm mt-1.5 whitespace-pre-line break-words">{note.content}</p>
        </>
      )}
    </div>
  );
}
