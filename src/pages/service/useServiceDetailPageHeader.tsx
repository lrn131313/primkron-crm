import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import {
  AlertCircle,
  Camera,
  ExternalLink,
  FileText,
  HandCoins,
  History,
  Info,
  MessageSquare,
  Plus,
  Shield,
  Target,
  Trash2,
  Wrench,
} from 'lucide-react';
import type { ReactNode } from 'react';
import type { HeaderAction, SidebarSection, StatusOption } from '@/components/detail-pages';
import { Button } from '@/components/ui/button';
import { useAllowedFeatures } from '@/hooks/useAllowedFeatures';
import { SERVICE_STATUSES, type ServiceOrderWithRelations } from '@/hooks/useServiceOrders';

const statusTriggerColors: Record<string, string> = {
  blue: 'bg-blue-100 text-blue-700 border-blue-200 hover:bg-blue-200',
  orange: 'bg-orange-100 text-orange-700 border-orange-200 hover:bg-orange-200',
  green: 'bg-green-100 text-green-700 border-green-200 hover:bg-green-200',
  red: 'bg-red-100 text-red-700 border-red-200 hover:bg-red-200',
};

const safeFormat = (dateStr: string | null | undefined, fmt: string): string => {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '—';
  return format(d, fmt, { locale: ro });
};

interface UseServiceDetailPageHeaderInput {
  order: ServiceOrderWithRelations | null | undefined;
  notesCount: number;
  workCount: number;
  isOverdue: boolean;
  hasLinkedSale: boolean;
  linkedSaleId: string | null;
  onViewLinkedSale: () => void;
  onAddItemClick: () => void;
  onAddPartClick: () => void;
  onAddToPipelineClick: () => void;
  onDeleteClick: () => void;
}

interface ServiceDetailPageHeaderResult {
  sidebarSections: SidebarSection[];
  statusOptions: StatusOption[];
  secondaryActions: HeaderAction[];
  headerIdentity: ReactNode;
  headerAlerts: ReactNode;
}

export function useServiceDetailPageHeader({
  order,
  notesCount,
  workCount,
  isOverdue,
  hasLinkedSale,
  linkedSaleId,
  onViewLinkedSale,
  onAddItemClick,
  onAddPartClick,
  onAddToPipelineClick,
  onDeleteClick,
}: UseServiceDetailPageHeaderInput): ServiceDetailPageHeaderResult {
  const { allowed: allowedFeatures } = useAllowedFeatures();

  const sidebarSections: SidebarSection[] = [
    {
      key: 'general',
      label: 'General',
      items: [
        { id: 'info', label: 'Info', Icon: Info },
        { id: 'note', label: 'Note', Icon: MessageSquare, count: notesCount || undefined },
        { id: 'activitate', label: 'Activitate', Icon: History },
        { id: 'lucrari', label: 'Lucrări', Icon: Wrench, count: workCount || undefined },
      ],
    },
    {
      key: 'financiar',
      label: 'Financiar',
      items: [
        { id: 'garantie', label: 'Garanție', Icon: Shield },
        {
          id: 'documente',
          label: 'Documente',
          Icon: FileText,
          locked: !allowedFeatures.has('module.documents'),
        },
      ],
    },
    {
      key: 'media',
      label: 'Media',
      items: [{ id: 'fotografii', label: 'Fotografii', Icon: Camera }],
    },
  ];

  const statusOptions: StatusOption[] = SERVICE_STATUSES.map((s) => ({
    value: s.value,
    label: s.label,
    triggerClass: statusTriggerColors[s.color] || statusTriggerColors.blue,
  }));

  const canLinkToPipeline =
    !!order && !hasLinkedSale && !!order.car_id && order.status !== 'cancelled';

  const secondaryActions: HeaderAction[] = [
    {
      label: 'Adaugă Lucrare',
      icon: Wrench,
      onClick: onAddItemClick,
    },
    {
      label: 'Adaugă Piesă',
      icon: Plus,
      onClick: onAddPartClick,
    },
    ...(canLinkToPipeline
      ? [
          {
            label: 'Adaugă la pipeline',
            icon: Target,
            onClick: onAddToPipelineClick,
          },
        ]
      : []),
    {
      label: 'Șterge comanda',
      icon: Trash2,
      onClick: onDeleteClick,
      destructive: true,
    },
  ];

  const headerIdentity = order ? (
    <h1 className="text-xl font-bold truncate">{order.order_number}</h1>
  ) : null;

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

      {hasLinkedSale && linkedSaleId && (
        <div className="flex items-center justify-between gap-2 text-sm text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 rounded-md px-3 py-1.5 border border-emerald-200 dark:border-emerald-800">
          <span className="flex items-center gap-2">
            <HandCoins className="h-4 w-4 shrink-0" />
            Această mașină face parte dintr-o vânzare
          </span>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 text-emerald-700 dark:text-emerald-300 hover:text-emerald-900 dark:hover:text-emerald-100 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 px-2"
            onClick={onViewLinkedSale}
          >
            Vezi vânzarea
            <ExternalLink className="h-3.5 w-3.5 ml-1" />
          </Button>
        </div>
      )}
    </>
  ) : null;

  return {
    sidebarSections,
    statusOptions,
    secondaryActions,
    headerIdentity,
    headerAlerts,
  };
}
