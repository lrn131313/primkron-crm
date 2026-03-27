import { format, isPast } from 'date-fns';
import { ro } from 'date-fns/locale';
import {
  Calendar,
  Car,
  CircleDot,
  Flag,
  HandCoins,
  type LucideIcon,
  Tag,
  User as UserIcon,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Separator } from '@/components/ui/separator';
import {
  formatAssigneeNames,
  TASK_PRIORITIES,
  TASK_TYPES,
  type TaskWithRelations,
} from '@/hooks/useTasks';

const safeFormat = (dateStr: string | null | undefined, fmt: string) => {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return null;
  return format(d, fmt, { locale: ro });
};

const statusConfig: Record<string, { label: string; className: string }> = {
  pending: { label: 'În așteptare', className: 'bg-muted text-muted-foreground border-muted' },
  completed: {
    label: 'Finalizat',
    className:
      'bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800',
  },
  cancelled: {
    label: 'Anulat',
    className:
      'bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800',
  },
};

const _priorityDotColors: Record<string, string> = {
  high: 'bg-orange-500',
  medium: 'bg-yellow-500',
  low: 'bg-gray-400',
};

interface TaskViewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  task: TaskWithRelations | null;
}

function MetadataRow({
  icon: Icon,
  label,
  children,
}: {
  icon: LucideIcon;
  label: string;
  children: React.ReactNode;
}) {
  if (!children) return null;
  return (
    <div className="flex items-start gap-3 py-2">
      <Icon className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
      <div className="grid grid-cols-[100px_1fr] gap-2 flex-1 min-w-0">
        <span className="text-sm text-muted-foreground font-medium">{label}</span>
        <span className="text-sm font-medium">{children}</span>
      </div>
    </div>
  );
}

export function TaskViewDialog({ open, onOpenChange, task }: TaskViewDialogProps) {
  const navigate = useNavigate();

  if (!task) return null;

  const status = statusConfig[task.status || ''] || statusConfig.pending;
  const typeLabel = TASK_TYPES.find((t) => t.value === task.task_type)?.label;
  const priorityInfo = TASK_PRIORITIES.find((p) => p.value === task.priority);
  const assignedName =
    task.task_assignees?.length > 0
      ? formatAssigneeNames(task.task_assignees, 5)
      : task.assigned_profile?.full_name;
  const creatorName = task.creator?.full_name;
  const customerName = task.customer
    ? task.customer.customer_type === 'business'
      ? task.customer.company_name
      : `${task.customer.first_name || ''} ${task.customer.last_name || ''}`.trim()
    : null;
  const carLabel = task.car ? `${task.car.make} ${task.car.model} #${task.car.stock_number}` : null;

  const isOverdue =
    task.due_date &&
    task.status !== 'completed' &&
    task.status !== 'cancelled' &&
    isPast(new Date(task.due_date));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader className="pb-0">
          <DialogTitle className="text-lg font-bold leading-snug">{task.title}</DialogTitle>
          <DialogDescription className="sr-only">Detalii task</DialogDescription>
        </DialogHeader>

        {task.description && (
          <div className="rounded-md bg-muted/50 border border-border/60 px-3 py-2.5">
            <p className="text-sm text-muted-foreground whitespace-pre-wrap leading-relaxed">
              {task.description}
            </p>
          </div>
        )}

        <Separator />

        <div className="space-y-0">
          <MetadataRow icon={CircleDot} label="Status">
            <Badge
              variant="outline"
              className={`rounded-md text-xs font-semibold ${status.className}`}
            >
              {status.label}
            </Badge>
          </MetadataRow>

          <MetadataRow icon={Flag} label="Prioritate">
            {priorityInfo?.label}
          </MetadataRow>

          <MetadataRow icon={Tag} label="Tip">
            {typeLabel}
          </MetadataRow>

          <MetadataRow icon={Calendar} label="Termen">
            {task.due_date && (
              <span className={isOverdue ? 'text-red-600 font-semibold' : ''}>
                {safeFormat(task.due_date, 'dd MMMM yyyy, HH:mm')}
                {isOverdue && (
                  <span className="ml-2 text-[11px] bg-red-100 text-red-700 px-1.5 py-0.5 rounded-md font-medium dark:bg-red-950 dark:text-red-300">
                    Depășit
                  </span>
                )}
              </span>
            )}
          </MetadataRow>

          <MetadataRow icon={UserIcon} label="Atribuit la">
            {assignedName}
          </MetadataRow>

          <MetadataRow icon={UserIcon} label="Client">
            {customerName}
          </MetadataRow>

          <MetadataRow icon={Car} label="Mașină">
            {carLabel}
          </MetadataRow>

          {task.related_sale_id && (
            <MetadataRow icon={HandCoins} label="Vânzare">
              <Button
                variant="link"
                size="sm"
                className="h-auto p-0 text-sm font-medium"
                onClick={() => {
                  onOpenChange(false);
                  navigate(`/sales/${task.related_sale_id}`);
                }}
              >
                Vezi vânzarea
              </Button>
            </MetadataRow>
          )}
        </div>

        <Separator />

        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>
            {creatorName && (
              <>
                Creat de <span className="font-medium text-foreground">{creatorName}</span>
              </>
            )}
          </span>
          <span>{safeFormat(task.created_at, 'dd MMM yyyy, HH:mm')}</span>
        </div>
      </DialogContent>
    </Dialog>
  );
}
