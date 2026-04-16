import {
  CheckCircle2,
  ClipboardList,
  GitBranch,
  History,
  Info,
  MessageSquare,
  Paperclip,
  Pencil,
  StickyNote,
  Trash2,
  UserPlus,
} from 'lucide-react';
import type { ReactNode } from 'react';
import type { HeaderAction, SidebarSection, StatusOption } from '@/components/detail-pages';
import { Badge } from '@/components/ui/badge';
import { normalizeTaskStatus, TASK_STATUSES } from '@/hooks/useTasks';

// ── Status trigger colors (same palette as Customer) ─────────────────────
const STATUS_TRIGGER_CLASSES: Record<string, string> = {
  gray: 'bg-gray-100 text-gray-700 border-gray-200 hover:bg-gray-200',
  blue: 'bg-blue-100 text-blue-700 border-blue-200 hover:bg-blue-200',
  green: 'bg-green-100 text-green-700 border-green-200 hover:bg-green-200',
  red: 'bg-red-100 text-red-700 border-red-200 hover:bg-red-200',
};

const TASK_STATUS_OPTIONS: StatusOption[] = TASK_STATUSES.map((s) => ({
  value: s.value,
  label: s.label,
  triggerClass: STATUS_TRIGGER_CLASSES[s.color] ?? STATUS_TRIGGER_CLASSES.gray,
}));

// ── Input / Output types ─────────────────────────────────────────────────

export interface UseTaskDetailPageHeaderInput {
  task: { id: string; title: string; status: string | null } | null;
  isOverdue: boolean;
  perms: { canEdit: boolean; canComplete: boolean; canDelete: boolean };
  // counts for sidebar badges
  notesCount: number;
  commentsCount: number;
  attachmentsCount: number;
  // handlers
  isStatusChanging: boolean;
  onStatusChange: (status: string) => void;
  onNavigateEdit: () => void;
  onDelete: () => void;
}

export interface TaskDetailPageHeaderResult {
  sidebarSections: SidebarSection[];
  statusOptions: StatusOption[];
  secondaryActions: HeaderAction[];
  headerIdentity: ReactNode;
}

// ── Hook ─────────────────────────────────────────────────────────────────

export function useTaskDetailPageHeader(
  input: UseTaskDetailPageHeaderInput
): TaskDetailPageHeaderResult {
  const {
    task,
    isOverdue,
    perms,
    notesCount,
    commentsCount,
    attachmentsCount,
    isStatusChanging,
    onStatusChange,
    onNavigateEdit,
    onDelete,
  } = input;

  const normalizedStatus = task ? normalizeTaskStatus(task.status) : 'pending';

  // INV-1: Info → Note → Activitate → {module tabs}
  const sidebarSections: SidebarSection[] = [
    {
      key: 'general',
      label: 'General',
      items: [
        { id: 'info', label: 'Info', Icon: Info },
        { id: 'note', label: 'Note', Icon: StickyNote, count: notesCount || undefined },
        { id: 'activitate', label: 'Activitate', Icon: History },
        { id: 'istoric', label: 'Istoric', Icon: ClipboardList },
      ],
    },
    {
      key: 'interactiuni',
      label: 'Interacțiuni',
      items: [
        {
          id: 'comentarii',
          label: 'Comentarii',
          Icon: MessageSquare,
          count: commentsCount || undefined,
        },
        {
          id: 'atasamente',
          label: 'Atașamente',
          Icon: Paperclip,
          count: attachmentsCount || undefined,
        },
        { id: 'dependente', label: 'Dependențe', Icon: GitBranch },
      ],
    },
  ];

  // ── Status options — full list if canEdit, complete+cancel only otherwise
  const statusOptions = perms.canEdit
    ? TASK_STATUS_OPTIONS
    : TASK_STATUS_OPTIONS.filter((s) => s.value === 'completed' || s.value === 'cancelled');

  // ── Secondary actions
  const showComplete =
    task && !['completed', 'cancelled'].includes(task.status || '') && perms.canComplete;

  const secondaryActions: HeaderAction[] = [
    ...(showComplete
      ? [
          {
            label: 'Finalizează',
            icon: CheckCircle2,
            onClick: () => onStatusChange('completed'),
            disabled: isStatusChanging,
          },
        ]
      : []),
    {
      label: 'Reatribuie',
      icon: UserPlus,
      onClick: onNavigateEdit,
      disabled: !perms.canEdit,
    },
    {
      label: 'Șterge',
      icon: Trash2,
      onClick: onDelete,
      destructive: true,
      disabled: !perms.canDelete,
    },
  ];

  // ── Header identity (title + overdue badge)
  const headerIdentity: ReactNode = task ? (
    <>
      <h1 className="text-xl font-bold truncate">{task.title}</h1>
      {isOverdue && (
        <Badge variant="destructive" className="rounded-md text-[10px] shrink-0">
          Depășit
        </Badge>
      )}
    </>
  ) : null;

  return {
    sidebarSections,
    statusOptions,
    secondaryActions,
    headerIdentity,
  };
}
