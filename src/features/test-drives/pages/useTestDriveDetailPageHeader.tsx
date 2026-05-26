import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import {
  AlertTriangle,
  Briefcase,
  Calendar,
  Check,
  Clock,
  FileText,
  Gauge,
  History,
  Info,
  Mail,
  MessageSquare,
  Pencil,
  Phone,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import type { ReactNode } from 'react';
import {
  type HeaderAction,
  type KPICardConfig,
  kpiColors,
  type SidebarSection,
  type StatusOption,
} from '@/components/detail-pages';
import { Button } from '@/components/ui/button';
import type { TestDriveIncident } from '@/features/test-drives/hooks/useTestDriveIncident';
import type { TestDriveNote } from '@/features/test-drives/hooks/useTestDriveNotes';
import type { TestDriveWithRelations } from '@/features/test-drives/hooks/useTestDrives';
import { STATUS_OPTIONS } from '@/features/test-drives/lib/testDriveStateMachine';
import { useAllowedFeatures } from '@/hooks/useAllowedFeatures';

const EMPTY = '—';

const safeFormat = (dateStr: string | null | undefined, fmt: string): string => {
  if (!dateStr) return EMPTY;
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return EMPTY;
  return format(d, fmt, { locale: ro });
};

export interface UseTestDriveDetailPageHeaderInput {
  td: TestDriveWithRelations | null | undefined;
  internalNotes: TestDriveNote[] | undefined;
  incident: TestDriveIncident | null | undefined;
  kmStart: number | null;
  kmEnd: number | null;
  kmError: boolean;
  isStatusPending: boolean;
  onReschedule: () => void;
  onReportIncident: () => void;
  onCreateOffer: () => void;
  onDelete: () => void;
  onComplete: () => void;
  onEdit: () => void;
}

export interface TestDriveDetailPageHeaderResult {
  sidebarSections: SidebarSection[];
  statusOptions: StatusOption[];
  secondaryActions: HeaderAction[];
  primaryAction:
    | {
        label: string;
        icon: typeof Check;
        onClick: () => void;
        disabled?: boolean;
      }
    | undefined;
  extraControls: ReactNode;
  headerIdentity: ReactNode;
  kpiCards: KPICardConfig[];
}

export function useTestDriveDetailPageHeader(
  input: UseTestDriveDetailPageHeaderInput
): TestDriveDetailPageHeaderResult {
  const {
    td,
    internalNotes,
    incident,
    kmStart,
    kmEnd,
    kmError,
    isStatusPending,
    onReschedule,
    onReportIncident,
    onCreateOffer,
    onDelete,
    onComplete,
    onEdit,
  } = input;

  // ── Sidebar sections ───────────────────────────────────────────────────────
  const { allowed: allowedFeatures } = useAllowedFeatures();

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
      items: [
        {
          id: 'documente',
          label: 'Documente',
          Icon: FileText,
          locked: !allowedFeatures.has('module.documents'),
        },
      ],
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

  // ── KPI cards ──────────────────────────────────────────────────────────────
  const kpiCards: KPICardConfig[] = [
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
  ];

  // ── Status options (any → any, no state-machine filtering — UX1/UX2) ─────
  const statusOptions = STATUS_OPTIONS;

  // ── Secondary actions ─────────────────────────────────────────────────────
  // "Finalizează" lives here (was the primary action) so the primary slot can
  // be the more common "Editează". KM end / feedback / interest stay optional
  // — agents can fill them later via the form.
  const secondaryActions: HeaderAction[] = [
    {
      label: 'Finalizează',
      icon: Check,
      onClick: onComplete,
      visibleStatuses: ['scheduled'],
    },
    {
      label: 'Reprogramează',
      icon: RefreshCw,
      onClick: onReschedule,
    },
    {
      label: 'Raportează Incident',
      icon: AlertTriangle,
      onClick: onReportIncident,
    },
    {
      label: 'Creează Ofertă',
      icon: Briefcase,
      onClick: onCreateOffer,
      visibleStatuses: ['completed'],
    },
    {
      label: 'Șterge',
      icon: Trash2,
      onClick: onDelete,
      destructive: true,
    },
  ];

  // ── Primary action — Editează (was Finalizează when scheduled) ───────────
  const primaryAction = !td
    ? undefined
    : {
        label: 'Editează',
        icon: Pencil,
        onClick: onEdit,
        disabled: isStatusPending,
      };

  // ── Extra controls (phone + email) ────────────────────────────────────────
  const extraControls =
    td?.customer?.phone || td?.customer?.email ? (
      <>
        {td.customer?.phone && (
          <Button variant="ghost" size="icon" className="h-8 w-8" asChild>
            <a
              href={`tel:${td.customer.phone.replace(/[^0-9+-]/g, '')}`}
              aria-label="Sună clientul"
            >
              <Phone className="h-4 w-4" />
            </a>
          </Button>
        )}
        {td.customer?.email && (
          <Button variant="ghost" size="icon" className="h-8 w-8" asChild>
            <a href={`mailto:${encodeURIComponent(td.customer.email)}`} aria-label="Trimite email">
              <Mail className="h-4 w-4" />
            </a>
          </Button>
        )}
      </>
    ) : null;

  // ── Header identity ───────────────────────────────────────────────────────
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
  const headerIdentity = td ? (
    <h1 className="text-xl font-bold truncate">{testDriveTitle}</h1>
  ) : null;

  return {
    sidebarSections,
    statusOptions,
    secondaryActions,
    primaryAction,
    extraControls,
    headerIdentity,
    kpiCards,
  };
}
