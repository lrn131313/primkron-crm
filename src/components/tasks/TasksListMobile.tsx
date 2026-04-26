import { AlertCircle, Building2, Car, User } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { normalizeTaskStatus, TASK_STATUSES, type TaskWithRelations } from '@/hooks/useTasks';
import { cn } from '@/lib/utils';
import { TaskRowDropdown } from './TaskRowDropdown';
import { TaskStatusBadge } from './TaskStatusBadge';
import {
  formatDueDate,
  getAssigneeLabel,
  getCustomerDisplayName,
  getTaskTypeLabel,
  taskStatusTriggerClass,
} from './taskListHelpers';

interface TasksListMobileProps {
  tasks: TaskWithRelations[];
  selectedIds: Set<string>;
  onToggleSelect: (taskId: string) => void;
  onViewDetails: (task: TaskWithRelations) => void;
  onEdit: (task: TaskWithRelations) => void;
  onComplete: (taskId: string) => void;
  onDelete: (taskId: string) => void;
  onStatusChange?: (taskId: string, newStatus: string) => void;
  onSnooze?: (taskId: string, days: number) => void;
  onOpenRelated?: (task: TaskWithRelations) => void;
}

export function TasksListMobile({
  tasks,
  selectedIds,
  onToggleSelect,
  onViewDetails,
  onEdit,
  onComplete,
  onDelete,
  onStatusChange,
  onSnooze,
  onOpenRelated,
}: TasksListMobileProps) {
  return (
    <div className="grid grid-cols-1 gap-3 lg:hidden">
      {tasks.map((task) => {
        const dueInfo = formatDueDate(task.due_date);
        const customerName = getCustomerDisplayName(task.customer);
        const isCompleted = task.status === 'completed' || task.status === 'cancelled';

        return (
          <Card
            key={task.id}
            className={cn('p-4', selectedIds.has(task.id) && 'ring-2 ring-primary')}
          >
            <div className="flex min-w-0 items-start justify-between gap-3">
              <Checkbox
                checked={selectedIds.has(task.id)}
                onCheckedChange={() => onToggleSelect(task.id)}
                className="mt-1 shrink-0"
              />
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex min-w-0 items-start gap-2">
                  {dueInfo.isOverdue && !isCompleted && (
                    <span title="Task depășit">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
                    </span>
                  )}
                  <button
                    type="button"
                    className="min-w-0 flex-1 cursor-pointer truncate text-left font-medium hover:underline"
                    onClick={() => onViewDetails(task)}
                  >
                    {task.title}
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {onStatusChange ? (
                    <div onClick={(e) => e.stopPropagation()}>
                      <Select
                        value={normalizeTaskStatus(task.status)}
                        onValueChange={(val) => onStatusChange(task.id, val)}
                      >
                        <SelectTrigger
                          className={cn(
                            'h-7 w-[140px] px-2.5 py-1 text-xs font-medium [&>span]:text-xs',
                            taskStatusTriggerClass(task.status)
                          )}
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="[&_*]:!text-xs">
                          {TASK_STATUSES.map((status) => (
                            <SelectItem
                              key={status.value}
                              value={status.value}
                              className="text-xs py-1 pl-6"
                            >
                              {status.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  ) : (
                    <TaskStatusBadge status={task.status} />
                  )}
                  <span className={cn('text-sm', !isCompleted && dueInfo.className)}>
                    {dueInfo.text}
                  </span>
                </div>

                <div className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
                  {task.task_type && (
                    <span className="shrink-0">{getTaskTypeLabel(task.task_type)}</span>
                  )}
                  <span className="min-w-0 flex-1 truncate text-sm">{getAssigneeLabel(task)}</span>
                </div>

                {(customerName || task.car) && (
                  <div className="flex flex-wrap items-center gap-2">
                    {customerName && (
                      <Badge variant="outline" className="max-w-full gap-1 text-xs">
                        {task.customer?.customer_type === 'business' ? (
                          <Building2 className="h-3 w-3 shrink-0" />
                        ) : (
                          <User className="h-3 w-3 shrink-0" />
                        )}
                        <span className="min-w-0 truncate">{customerName}</span>
                      </Badge>
                    )}
                    {task.car && (
                      <Badge variant="outline" className="max-w-full gap-1 text-xs">
                        <Car className="h-3 w-3 shrink-0" />
                        <span className="min-w-0 truncate">
                          {task.car.make} {task.car.model}
                        </span>
                      </Badge>
                    )}
                  </div>
                )}
              </div>

              <TaskRowDropdown
                task={task}
                onViewDetails={onViewDetails}
                onEdit={onEdit}
                onComplete={onComplete}
                onDelete={onDelete}
                onStatusChange={onStatusChange}
                onSnooze={onSnooze}
                onOpenRelated={onOpenRelated}
              />
            </div>
          </Card>
        );
      })}
    </div>
  );
}
