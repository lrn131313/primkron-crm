import {
  Car,
  ClipboardList,
  FileText,
  History,
  Info,
  Lock,
  Mail,
  MessageSquare,
  Phone,
  Receipt,
  ShieldAlert,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { CustomerTypeBadge } from '@/components/customers/CustomerTypeBadge';
import type { HeaderAction, SidebarSection, StatusOption } from '@/components/detail-pages';
import { Button } from '@/components/ui/button';
import type { TestDriveWithRelations } from '@/features/test-drives/hooks/useTestDrives';
import { useAllowedFeatures } from '@/hooks/useAllowedFeatures';
import type { CarReservation } from '@/hooks/useCarReservations';
import type { CustomerNote } from '@/hooks/useCustomerNotes';
import { CUSTOMER_STATUSES, type Customer } from '@/hooks/useCustomers';
import type { TaskWithRelations } from '@/hooks/useTasks';

const statusTriggerColors: Record<string, string> = {
  slate: 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200',
  blue: 'bg-blue-100 text-blue-700 border-blue-200 hover:bg-blue-200',
  green: 'bg-green-100 text-green-700 border-green-200 hover:bg-green-200',
  gray: 'bg-gray-100 text-gray-700 border-gray-200 hover:bg-gray-200',
  amber: 'bg-amber-100 text-amber-700 border-amber-200 hover:bg-amber-200',
  red: 'bg-red-100 text-red-700 border-red-200 hover:bg-red-200',
};

export interface UseCustomerDetailPageHeaderInput {
  customer: Customer | null | undefined;
  id: string | undefined;
  getDisplayName: () => string;
  customerNotes: CustomerNote[] | undefined;
  allTestDrives: TestDriveWithRelations[];
  activeReservations: CarReservation[];
  openTasks: TaskWithRelations[];
  draftContractsCount: number;
  invoiceIssuesCount: number;
  reservedCars: unknown[];
  // — handlers —
  onReserveCarClick: () => void;
  onAddTaskClick: () => void;
  onScheduleTestDriveClick: () => void;
  onGenerateDocumentClick: () => void;
  onCerereGdprClick: () => void;
  onDeleteClick: () => void;
}

export interface CustomerDetailPageHeaderResult {
  sidebarSections: SidebarSection[];
  statusOptions: StatusOption[];
  secondaryActions: HeaderAction[];
  extraControls: ReactNode;
  headerIdentity: ReactNode;
}

export function useCustomerDetailPageHeader(
  input: UseCustomerDetailPageHeaderInput
): CustomerDetailPageHeaderResult {
  const {
    customer,
    getDisplayName,
    customerNotes,
    allTestDrives,
    activeReservations,
    openTasks,
    draftContractsCount,
    invoiceIssuesCount,
    reservedCars,
    onReserveCarClick,
    onAddTaskClick,
    onScheduleTestDriveClick,
    onGenerateDocumentClick,
    onCerereGdprClick,
    onDeleteClick,
  } = input;

  // Plan tier gating — used to mark sidebar items with a padlock and
  // (paired with `feature` on the tab config in the parent page) to render
  // the lock screen instead of tab content.
  const { allowed: allowedFeatures } = useAllowedFeatures();

  // Sidebar / mobile tab bar sections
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
          count: customerNotes?.length || undefined,
        },
        { id: 'activitate', label: 'Activitate', Icon: History },
      ],
    },
    {
      key: 'financiar',
      label: 'Financiar',
      items: [
        {
          id: 'vanzari',
          label: 'Vânzări',
          Icon: TrendingUp,
          locked: !allowedFeatures.has('module.sales'),
        },
        {
          id: 'documente',
          label: 'Documente',
          Icon: FileText,
          alertCount: draftContractsCount || undefined,
          locked: !allowedFeatures.has('module.documents'),
        },
        {
          id: 'facturi',
          label: 'Facturi',
          Icon: Receipt,
          alertCount: invoiceIssuesCount || undefined,
          locked: !allowedFeatures.has('module.invoices'),
        },
      ],
    },
    {
      key: 'interactiuni',
      label: 'Interacțiuni',
      items: [
        {
          id: 'sarcini',
          label: 'Sarcini',
          Icon: ClipboardList,
          count: openTasks.length || undefined,
          locked: !allowedFeatures.has('module.tasks'),
        },
        {
          id: 'test-drive',
          label: 'Test Drive',
          Icon: Car,
          count:
            allTestDrives.filter((td) => td.status === 'scheduled' || td.status === 'in_progress')
              .length || undefined,
          locked: !allowedFeatures.has('module.test_drive'),
        },
        {
          id: 'rezervari',
          label: 'Rezervări',
          Icon: Lock,
          count: activeReservations.length || undefined,
        },
        {
          id: 'comunicare',
          label: 'Comunicare',
          Icon: Phone,
          locked: !allowedFeatures.has('module.messages'),
        },
      ],
    },
  ];

  // ── Status options for DetailPageHeader ──
  const statusOptions: StatusOption[] = CUSTOMER_STATUSES.map((s) => ({
    value: s.value,
    label: s.label,
    triggerClass: statusTriggerColors[s.color ?? 'gray'],
  }));

  // ── Secondary actions for DetailPageHeader ──
  const secondaryActions: HeaderAction[] = [
    {
      label: 'Rezervă mașină',
      icon: Lock,
      onClick: onReserveCarClick,
      disabled: reservedCars.length > 0,
    },
    {
      label: 'Adaugă Task',
      icon: ClipboardList,
      onClick: onAddTaskClick,
    },
    {
      label: 'Programează Test Drive',
      icon: Car,
      onClick: onScheduleTestDriveClick,
    },
    {
      label: 'Generare Document',
      icon: FileText,
      onClick: onGenerateDocumentClick,
    },
    {
      // CITEŞTE ce ar pleca la o cerere GDPR. Nu şterge nimic — de asta stă
      // deasupra liniei roşii, nu lângă „Șterge client".
      label: 'Cerere ștergere date (GDPR)',
      icon: ShieldAlert,
      onClick: onCerereGdprClick,
    },
    {
      label: 'Șterge client',
      icon: Trash2,
      onClick: onDeleteClick,
      destructive: true,
    },
  ];

  // ── Extra controls (phone + email buttons) ──
  const extraControls = customer ? (
    <>
      {customer.phone && (
        <Button variant="ghost" size="icon" className="h-8 w-8" asChild>
          <a href={`tel:${customer.phone.replace(/[^0-9+-]/g, '')}`} aria-label="Sună clientul">
            <Phone className="h-4 w-4" />
          </a>
        </Button>
      )}
      {customer.email && (
        <Button variant="ghost" size="icon" className="h-8 w-8" asChild>
          <a href={`mailto:${encodeURIComponent(customer.email)}`} aria-label="Trimite email">
            <Mail className="h-4 w-4" />
          </a>
        </Button>
      )}
    </>
  ) : null;

  // ── Header identity slot ──
  const headerIdentity = customer ? (
    <>
      <h1 className="text-xl font-bold truncate">{getDisplayName()}</h1>
      <CustomerTypeBadge type={customer.customer_type} className="h-6 text-sm shrink-0" />
    </>
  ) : null;

  return {
    sidebarSections,
    statusOptions,
    secondaryActions,
    extraControls,
    headerIdentity,
  };
}
