import {
  Banknote,
  ClipboardList,
  CreditCard,
  FileText,
  History,
  Info,
  ListTodo,
  Mail,
  MessageSquare,
  Phone,
  Printer,
  Receipt,
  RotateCcw,
  Trash2,
  Truck,
} from 'lucide-react';

import {
  type HeaderAction,
  type KPICardConfig,
  kpiColors,
  type SidebarSection,
  type StatusOption,
} from '@/components/detail-pages';
import { Button } from '@/components/ui/button';
import type { useCurrencyFormat } from '@/contexts/CurrencyContext';
import { useAllowedFeatures } from '@/hooks/useAllowedFeatures';
import { canTransitionSaleStatus, disabledReasonFor } from '@/hooks/useSaleStatus';
import { SALE_STATUSES, type SaleWithRelations } from '@/hooks/useSales';
import type { Database } from '@/integrations/supabase/types';
import { ETRANSPORT_ACTIV } from '@/lib/features/launchScope';

type AppRole = Database['public']['Enums']['app_role'];

type CurrencyFormatter = ReturnType<typeof useCurrencyFormat>;

interface UseSaleDetailPageHeaderInput {
  sale: SaleWithRelations | null;
  customerName: string;
  carLabel: string;
  canDeliver: boolean;
  /** Current user's app_role — used to grey out reverse transitions that
   * require owner/admin (e.g. anulare livrare, pierdut post-contract). */
  role: AppRole | null;
  /** Whether this sale's car has at least one signed CVCS / CVC-cadru
   * contract. Promotes the FSM matrix from "agent can revert" to
   * "owner/admin only". */
  hasSignedContract: boolean;
  saleNotesCount: number;
  paymentsCount: number;
  contractsCount: number;
  invoicesCount: number;
  incompleteChecklist: number;
  tasksCount: number;
  fmt: CurrencyFormatter;
  onPaymentsClick: () => void;
  onGenerateInvoiceClick: () => void;
  onCreateContractClick: () => void;
  /** Navigates to the prefilled `pvr` document creation form — the sale
   * PV is a Documents-module document now, not a server-rendered sale
   * PDF. */
  onGenerateProcesVerbalClick: () => void;
  onAddTaskClick: () => void;
  onLogCommunicationClick: () => void;
  onDeleteClick: () => void;
  /** Called when the user clicks "Re-deschide vânzarea" on a pierdut sale.
   * Opens a confirmation dialog that flips status to `negociere`. */
  onReopenLostClick: () => void;
}

const statusTriggerColors: Record<string, string> = {
  slate: 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200',
  indigo: 'bg-indigo-100 text-indigo-700 border-indigo-200 hover:bg-indigo-200',
  yellow: 'bg-yellow-100 text-yellow-700 border-yellow-200 hover:bg-yellow-200',
  orange: 'bg-orange-100 text-orange-700 border-orange-200 hover:bg-orange-200',
  emerald: 'bg-emerald-100 text-emerald-700 border-emerald-200 hover:bg-emerald-200',
  teal: 'bg-teal-100 text-teal-700 border-teal-200 hover:bg-teal-200',
  green: 'bg-green-100 text-green-700 border-green-200 hover:bg-green-200',
  red: 'bg-red-100 text-red-700 border-red-200 hover:bg-red-200',
  amber: 'bg-amber-100 text-amber-700 border-amber-200 hover:bg-amber-200',
  blue: 'bg-blue-100 text-blue-700 border-blue-200 hover:bg-blue-200',
  purple: 'bg-purple-100 text-purple-700 border-purple-200 hover:bg-purple-200',
  cyan: 'bg-cyan-100 text-cyan-700 border-cyan-200 hover:bg-cyan-200',
  gray: 'bg-gray-100 text-gray-700 border-gray-200 hover:bg-gray-200',
};

export function useSaleDetailPageHeader({
  sale,
  customerName,
  carLabel,
  canDeliver,
  role,
  hasSignedContract,
  saleNotesCount,
  paymentsCount,
  contractsCount,
  invoicesCount,
  incompleteChecklist,
  tasksCount,
  fmt,
  onPaymentsClick,
  onGenerateInvoiceClick,
  onCreateContractClick,
  onGenerateProcesVerbalClick,
  onAddTaskClick,
  onLogCommunicationClick,
  onDeleteClick,
  onReopenLostClick,
}: UseSaleDetailPageHeaderInput) {
  const titleDisplay = `${customerName} — ${carLabel}`.trim();

  // Compute disabled state per status option against the FSM matrix mirror.
  // The matrix is also enforced server-side in change_sale_status, so this
  // is purely UX — preempt invalid clicks instead of letting the user fire
  // an RPC that bounces with an error toast.
  const currentStatus = sale?.status ?? null;
  // Treat `pierdut` as terminal — disable the whole dropdown and expose a
  // dedicated "Re-deschide vânzarea" action so the user doesn't casually
  // flip a closed sale by clicking another option from the picker.
  const isPierdut = currentStatus === 'pierdut';
  const statusOptions: StatusOption[] = SALE_STATUSES.map((status) => {
    const baseColor = status.color.match(/bg-(\w+)-100/)?.[1] || 'gray';
    let disabled = false;
    let disabledReason: string | undefined;

    if (currentStatus && currentStatus !== status.value) {
      // Checklist gate for livrat — keep existing behaviour.
      if (status.value === 'livrat' && !canDeliver) {
        disabled = true;
        disabledReason = 'Completează checklist-ul de livrare înainte.';
      } else {
        // For pierdut we keep the option enabled — the dialog asks for the
        // mandatory reason and applies role gating at confirm time.
        const allowed =
          status.value === 'pierdut'
            ? true
            : canTransitionSaleStatus(
                currentStatus,
                status.value,
                role,
                hasSignedContract,
                'placeholder'
              );
        if (!allowed) {
          disabled = true;
          disabledReason = disabledReasonFor(currentStatus, status.value, role, hasSignedContract);
        }
      }
    }

    return {
      value: status.value,
      label: status.label,
      triggerClass: statusTriggerColors[baseColor],
      disabled,
      disabledReason,
    };
  });

  const secondaryActions: HeaderAction[] = [
    {
      label: 'Re-deschide vânzarea',
      icon: RotateCcw,
      onClick: onReopenLostClick,
      visibleStatuses: ['pierdut'],
    },
    {
      label: 'Adaugă Plată',
      icon: Banknote,
      onClick: onPaymentsClick,
      visibleStatuses: SALE_STATUSES.filter((status) => status.value !== 'pierdut').map(
        (status) => status.value
      ),
    },
    {
      label: 'Generează Factură',
      icon: Receipt,
      onClick: onGenerateInvoiceClick,
    },
    {
      label: 'Creează Contract',
      icon: FileText,
      onClick: onCreateContractClick,
    },
    {
      label: 'Generează Proces Verbal',
      icon: Printer,
      onClick: onGenerateProcesVerbalClick,
      // Mirrors the checklist-tab `canGeneratePV` gate. The previous
      // values ('delivered'/'ready') were stale English names that never
      // matched SALE_STATUSES, so the action was invisible.
      visibleStatuses: ['pregatire_livrare', 'livrat'],
    },
    {
      label: 'Adaugă Task',
      icon: ListTodo,
      onClick: onAddTaskClick,
    },
    {
      label: 'Log comunicare',
      icon: Phone,
      onClick: onLogCommunicationClick,
    },
    {
      label: 'Șterge vânzare',
      icon: Trash2,
      onClick: onDeleteClick,
      destructive: true,
    },
  ];

  const extraControls = sale?.customer ? (
    <>
      {sale.customer.phone && (
        <Button variant="ghost" size="icon" className="h-8 w-8" asChild>
          <a
            href={`tel:${sale.customer.phone.replace(/[^0-9+-]/g, '')}`}
            aria-label="Sună clientul"
          >
            <Phone className="h-4 w-4" />
          </a>
        </Button>
      )}
      {sale.customer.email && (
        <Button variant="ghost" size="icon" className="h-8 w-8" asChild>
          <a href={`mailto:${encodeURIComponent(sale.customer.email)}`} aria-label="Trimite email">
            <Mail className="h-4 w-4" />
          </a>
        </Button>
      )}
    </>
  ) : null;

  const headerIdentity = sale ? (
    <h1 className="text-xl font-bold truncate">{titleDisplay}</h1>
  ) : null;

  const { allowed: allowedFeatures } = useAllowedFeatures();

  const sidebarSections: SidebarSection[] = [
    {
      key: 'general',
      label: 'General',
      items: [
        { id: 'info', label: 'Info', Icon: Info },
        { id: 'note', label: 'Note', Icon: MessageSquare, count: saleNotesCount || undefined },
        { id: 'activitate', label: 'Activitate', Icon: History },
      ],
    },
    {
      key: 'financiar',
      label: 'Financiar',
      items: [
        { id: 'plati', label: 'Plăți', Icon: Banknote, count: paymentsCount || undefined },
        {
          id: 'documente',
          label: 'Documente',
          Icon: FileText,
          count: contractsCount || undefined,
          locked: !allowedFeatures.has('module.documents'),
        },
        {
          id: 'facturi',
          label: 'Facturi',
          Icon: Receipt,
          count: invoicesCount || undefined,
          locked: !allowedFeatures.has('module.invoices'),
        },
        ...(ETRANSPORT_ACTIV
          ? [{ id: 'etransport', label: 'e-Transport', Icon: Truck } as const]
          : []),
        { id: 'finantare', label: 'Finanțare', Icon: CreditCard },
      ],
    },
    {
      key: 'livrare',
      label: 'Livrare',
      items: [
        {
          id: 'checklist',
          label: 'Checklist',
          Icon: ClipboardList,
          alertCount: incompleteChecklist || undefined,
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
          count: tasksCount || undefined,
          locked: !allowedFeatures.has('module.tasks'),
        },
      ],
    },
  ];

  const kpiConfigs: Record<string, KPICardConfig[]> = {
    default: [
      {
        label: 'Preț total',
        value: sale ? fmt(sale.sale_price, 'EUR') : '—',
        icon: Banknote,
        iconBg: kpiColors.blue.bg,
        iconColor: kpiColors.blue.text,
      },
      {
        label: 'Achitat',
        value: sale ? fmt(sale.total_paid, 'EUR') : '—',
        icon: Banknote,
        iconBg: kpiColors.emerald.bg,
        iconColor: kpiColors.emerald.text,
      },
      {
        label: 'Rest de plată',
        value: sale ? fmt(sale.remaining_amount || 0, 'EUR') : '—',
        icon: Banknote,
        iconBg: (sale?.remaining_amount || 0) > 0 ? kpiColors.red.bg : kpiColors.green.bg,
        iconColor: (sale?.remaining_amount || 0) > 0 ? kpiColors.red.text : kpiColors.green.text,
      },
      {
        label: 'Nr. facturi',
        value: String(invoicesCount),
        icon: Receipt,
        iconBg: kpiColors.purple.bg,
        iconColor: kpiColors.purple.text,
      },
    ],
  };

  return {
    titleDisplay,
    statusOptions,
    secondaryActions,
    extraControls,
    headerIdentity,
    sidebarSections,
    kpiConfigs,
    isStatusDisabledForPierdut: isPierdut,
  };
}
