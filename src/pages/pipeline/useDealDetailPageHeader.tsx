import {
  Car,
  ClipboardList,
  ExternalLink,
  History,
  Info,
  Mail,
  MessageSquare,
  Phone,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import type { ReactNode } from 'react';
import type { HeaderAction, SidebarSection, StatusOption } from '@/components/detail-pages';
import { Button } from '@/components/ui/button';
import { PIPELINE_STAGES, type PipelineDeal } from '@/hooks/usePipeline';

const statusTriggerColors: Record<string, string> = {
  slate:
    'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-700',
  blue: 'bg-blue-100 text-blue-700 border-blue-200 hover:bg-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800',
  cyan: 'bg-cyan-100 text-cyan-700 border-cyan-200 hover:bg-cyan-200 dark:bg-cyan-950 dark:text-cyan-300 dark:border-cyan-800',
  yellow:
    'bg-yellow-100 text-yellow-700 border-yellow-200 hover:bg-yellow-200 dark:bg-yellow-950 dark:text-yellow-300 dark:border-yellow-800',
  amber:
    'bg-amber-100 text-amber-700 border-amber-200 hover:bg-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800',
  green:
    'bg-green-100 text-green-700 border-green-200 hover:bg-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800',
  red: 'bg-red-100 text-red-700 border-red-200 hover:bg-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800',
};

interface UseDealDetailPageHeaderInput {
  deal: PipelineDeal | null | undefined;
  notesCount: number;
  activeTasksCount: number;
  overdueTasksCount: number;
  stageTransitionsCount: number;
  onAddTaskClick: () => void;
  onViewCustomerClick: () => void;
  onViewCarClick: () => void;
  onDeleteClick: () => void;
}

interface DealDetailPageHeaderResult {
  sidebarSections: SidebarSection[];
  statusOptions: StatusOption[];
  secondaryActions: HeaderAction[];
  extraControls: ReactNode;
  headerIdentity: ReactNode;
}

export function useDealDetailPageHeader({
  deal,
  notesCount,
  activeTasksCount,
  overdueTasksCount,
  stageTransitionsCount,
  onAddTaskClick,
  onViewCustomerClick,
  onViewCarClick,
  onDeleteClick,
}: UseDealDetailPageHeaderInput): DealDetailPageHeaderResult {
  const sidebarSections: SidebarSection[] = [
    {
      key: 'general',
      label: 'General',
      items: [
        { id: 'info', label: 'Info', Icon: Info },
        {
          id: 'parcurs',
          label: 'Parcurs',
          Icon: TrendingUp,
          count: stageTransitionsCount || undefined,
        },
        { id: 'note', label: 'Note', Icon: MessageSquare, count: notesCount || undefined },
        { id: 'activitate', label: 'Activitate', Icon: History },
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
          count: activeTasksCount || undefined,
          alertCount: overdueTasksCount || undefined,
        },
        ...(deal?.customer_id ? [{ id: 'comunicare', label: 'Comunicare', Icon: Phone }] : []),
      ],
    },
  ];

  const statusOptions: StatusOption[] = PIPELINE_STAGES.map((stage) => ({
    value: stage.value,
    label: stage.label,
    triggerClass: statusTriggerColors[stage.color] ?? statusTriggerColors.slate,
  }));

  const secondaryActions: HeaderAction[] = [
    {
      label: 'Adaugă Sarcină',
      icon: ClipboardList,
      onClick: onAddTaskClick,
    },
    ...(deal?.customer
      ? [
          {
            label: 'Vezi client',
            icon: ExternalLink,
            onClick: onViewCustomerClick,
          },
        ]
      : []),
    ...(deal?.car
      ? [
          {
            label: 'Vezi mașină',
            icon: Car,
            onClick: onViewCarClick,
          },
        ]
      : []),
    {
      label: 'Șterge lead',
      icon: Trash2,
      onClick: onDeleteClick,
      destructive: true,
    },
  ];

  const extraControls = deal?.customer ? (
    <>
      {deal.customer.phone && (
        <Button variant="ghost" size="icon" className="h-8 w-8" asChild>
          <a
            href={`tel:${deal.customer.phone.replace(/[^0-9+-]/g, '')}`}
            aria-label="Sună clientul"
          >
            <Phone className="h-4 w-4" />
          </a>
        </Button>
      )}
      {deal.customer.email && (
        <Button variant="ghost" size="icon" className="h-8 w-8" asChild>
          <a href={`mailto:${encodeURIComponent(deal.customer.email)}`} aria-label="Trimite email">
            <Mail className="h-4 w-4" />
          </a>
        </Button>
      )}
    </>
  ) : null;

  const headerIdentity = deal ? (
    <h1 className="text-xl font-bold truncate">{deal.deal_name || 'Lead fără titlu'}</h1>
  ) : null;

  return {
    sidebarSections,
    statusOptions,
    secondaryActions,
    extraControls,
    headerIdentity,
  };
}
