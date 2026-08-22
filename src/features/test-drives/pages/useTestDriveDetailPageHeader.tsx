import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import {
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
  Signature,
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
import type { TestDriveNote } from '@/features/test-drives/hooks/useTestDriveNotes';
import type { TestDriveWithRelations } from '@/features/test-drives/hooks/useTestDrives';
import {
  POATE_PRIMI_ACORD,
  STATUS_OPTIONS,
  type TestDriveStatus,
} from '@/features/test-drives/lib/testDriveStateMachine';
import { useAllowedFeatures } from '@/hooks/useAllowedFeatures';

const EMPTY = '—';

/**
 * Stările în care butonul „Emite acordul" se arată — derivate din
 * `POATE_PRIMI_ACORD`, nu rescrise. O stare nouă e afară din start, iar `tsc`
 * cere să i se spună la definiţie dacă are voie sau nu.
 */
const STARI_CU_BUTON_DE_ACORD: string[] = (
  Object.keys(POATE_PRIMI_ACORD) as TestDriveStatus[]
).filter((s) => POATE_PRIMI_ACORD[s]);

const safeFormat = (dateStr: string | null | undefined, fmt: string): string => {
  if (!dateStr) return EMPTY;
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return EMPTY;
  return format(d, fmt, { locale: ro });
};

export interface UseTestDriveDetailPageHeaderInput {
  td: TestDriveWithRelations | null | undefined;
  internalNotes: TestDriveNote[] | undefined;
  kmStart: number | null;
  kmEnd: number | null;
  kmError: boolean;
  isStatusPending: boolean;
  onReschedule: () => void;
  onCreateOffer: () => void;
  /** „Emite acordul" — vezi comentariul de la acţiune. */
  onEmiteAcord: () => void;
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
    kmStart,
    kmEnd,
    kmError,
    isStatusPending,
    onReschedule,
    onCreateOffer,
    onEmiteAcord,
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
      label: 'Creează Ofertă',
      icon: Briefcase,
      onClick: onCreateOffer,
      visibleStatuses: ['completed'],
    },
    // „Emite acordul" — hârtia pe care clientul o semnează înainte să plece cu
    // mașina. Până pe 22 aug 2026 se făcea din modulul Documente, tastând iar
    // clientul și mașina, iar programarea nu afla niciodată de ea (33 de
    // programări, 49 de acorduri, ZERO legături). Acum pleacă DE AICI, cu
    // programarea deja aleasă.
    //
    // Ascunsă pe stările care n-au voie la acord (`POATE_PRIMI_ACORD`): pentru
    // o plimbare anulată sau la care omul nu s-a prezentat n-are cine semna.
    {
      label: 'Emite acordul',
      icon: Signature,
      onClick: onEmiteAcord,
      visibleStatuses: STARI_CU_BUTON_DE_ACORD,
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
