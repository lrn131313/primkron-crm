import {
  CheckCircle2,
  Clock,
  ExternalLink,
  Eye,
  MoreVertical,
  Pencil,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { TASK_STATUSES, type TaskWithRelations } from '@/hooks/useTasks';

interface TaskRowDropdownProps {
  task: TaskWithRelations;
  onViewDetails: (task: TaskWithRelations) => void;
  onEdit: (task: TaskWithRelations) => void;
  onComplete: (taskId: string) => void;
  onDelete: (taskId: string) => void;
  onStatusChange?: (taskId: string, newStatus: string) => void;
  onSnooze?: (taskId: string, days: number) => void;
  onOpenRelated?: (task: TaskWithRelations) => void;
  /** When true, the "Detalii" item is omitted (desktop has a standalone Eye button) */
  hideViewDetails?: boolean;
  triggerClassName?: string;
  triggerIconClassName?: string;
}

export function TaskRowDropdown({
  task,
  onViewDetails,
  onEdit,
  onComplete,
  onDelete,
  onStatusChange,
  onSnooze,
  onOpenRelated,
  hideViewDetails,
  triggerClassName = 'h-8 w-8 shrink-0',
  triggerIconClassName = 'h-4 w-4',
}: TaskRowDropdownProps) {
  const isCompleted = task.status === 'completed' || task.status === 'cancelled';

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
        <Button
          variant="ghost"
          size="icon"
          className={triggerClassName}
          aria-label="Mai multe acțiuni"
        >
          <MoreVertical className={triggerIconClassName} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        {!isCompleted && (
          <DropdownMenuItem onSelect={() => onComplete(task.id)}>
            <CheckCircle2 className="mr-2 h-4 w-4" />
            Finalizează
          </DropdownMenuItem>
        )}
        {!isCompleted && onSnooze && (
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <Clock className="mr-2 h-4 w-4" />
              Amână
            </DropdownMenuSubTrigger>
            <DropdownMenuPortal>
              <DropdownMenuSubContent>
                <DropdownMenuItem onSelect={() => onSnooze(task.id, 1)}>+1 zi</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => onSnooze(task.id, 3)}>+3 zile</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => onSnooze(task.id, 7)}>
                  +1 săptămână
                </DropdownMenuItem>
              </DropdownMenuSubContent>
            </DropdownMenuPortal>
          </DropdownMenuSub>
        )}
        {onOpenRelated && (task.related_customer_id || task.related_car_id) && (
          <DropdownMenuItem onSelect={() => onOpenRelated(task)}>
            <ExternalLink className="mr-2 h-4 w-4" />
            Deschide înregistrarea
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        {!hideViewDetails && (
          <DropdownMenuItem onSelect={() => onViewDetails(task)}>
            <Eye className="mr-2 h-4 w-4" />
            Detalii
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onSelect={() => onEdit(task)}>
          <Pencil className="mr-2 h-4 w-4" />
          Editează
        </DropdownMenuItem>
        {onStatusChange && (
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <RefreshCw className="mr-2 h-4 w-4" />
              Schimbă status
            </DropdownMenuSubTrigger>
            <DropdownMenuPortal>
              <DropdownMenuSubContent>
                {TASK_STATUSES.filter((status) => status.value !== task.status).map((status) => (
                  <DropdownMenuItem
                    key={status.value}
                    onSelect={() => onStatusChange(task.id, status.value)}
                  >
                    {status.label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuSubContent>
            </DropdownMenuPortal>
          </DropdownMenuSub>
        )}
        <DropdownMenuItem
          className="text-destructive focus:text-destructive"
          onSelect={() => onDelete(task.id)}
        >
          <Trash2 className="mr-2 h-4 w-4" />
          Șterge
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
