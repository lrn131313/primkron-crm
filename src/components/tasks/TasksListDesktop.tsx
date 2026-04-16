import { Eye } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { normalizeTaskStatus, TASK_STATUSES, type TaskWithRelations } from '@/hooks/useTasks';
import { cn } from '@/lib/utils';
import { TaskRowDropdown } from './TaskRowDropdown';
import { TaskStatusBadge } from './TaskStatusBadge';
import { TasksBatchBar } from './TasksBatchBar';
import {
  formatDueDate,
  getAssigneeLabel,
  getCustomerDisplayName,
  getTaskTypeLabel,
  taskStatusTriggerClass,
} from './taskListHelpers';

interface TasksListDesktopProps {
  tasks: TaskWithRelations[];
  selectedIds: Set<string>;
  allPageSelected: boolean;
  someSelected: boolean;
  onToggleSelect: (taskId: string) => void;
  onToggleAll: () => void;
  onViewDetails: (task: TaskWithRelations) => void;
  onEdit: (task: TaskWithRelations) => void;
  onComplete: (taskId: string) => void;
  onDelete: (taskId: string) => void;
  onStatusChange?: (taskId: string, newStatus: string) => void;
  onSnooze?: (taskId: string, days: number) => void;
  onOpenRelated?: (task: TaskWithRelations) => void;
  onBatchComplete?: () => void;
  onBatchReassign?: () => void;
  onBatchDelete?: () => void;
  onBatchExport?: () => void;
  onClearSelection: () => void;
}

export function TasksListDesktop({
  tasks,
  selectedIds,
  allPageSelected,
  someSelected,
  onToggleSelect,
  onToggleAll,
  onViewDetails,
  onEdit,
  onComplete,
  onDelete,
  onStatusChange,
  onSnooze,
  onOpenRelated,
  onBatchComplete,
  onBatchReassign,
  onBatchDelete,
  onBatchExport,
  onClearSelection,
}: TasksListDesktopProps) {
  return (
    <div className="hidden lg:block rounded-md border overflow-auto bg-white dark:bg-background">
      <Table className="w-full table-fixed">
        <colgroup>
          <col style={{ width: '4%' }} />
          <col style={{ width: '22%' }} />
          <col style={{ width: '10%' }} />
          <col style={{ width: '12%' }} />
          <col style={{ width: '10%' }} />
          <col style={{ width: '12%' }} />
          <col style={{ width: '12%' }} />
          <col style={{ width: '10%' }} />
          <col style={{ width: '8%' }} />
        </colgroup>
        <TableHeader className="sticky top-0 z-10">
          <TableRow className="bg-muted/40 dark:bg-muted/40 [&>th]:py-1.5 [&>th]:text-[12.5px]">
            <TableHead>
              <Checkbox
                checked={allPageSelected ? true : someSelected ? 'indeterminate' : false}
                onCheckedChange={onToggleAll}
                aria-label="Selectează toate task-urile"
              />
            </TableHead>
            {someSelected || allPageSelected ? (
              <TableHead colSpan={8}>
                <TasksBatchBar
                  selectedCount={selectedIds.size}
                  onClearSelection={onClearSelection}
                  onBatchComplete={onBatchComplete}
                  onBatchReassign={onBatchReassign}
                  onBatchDelete={onBatchDelete}
                  onBatchExport={onBatchExport}
                />
              </TableHead>
            ) : (
              <>
                <TableHead className="text-xs uppercase tracking-wider">Titlu</TableHead>
                <TableHead className="text-xs uppercase tracking-wider">Tip</TableHead>
                <TableHead className="text-xs uppercase tracking-wider">Agent</TableHead>
                <TableHead className="text-xs uppercase tracking-wider">Scadență</TableHead>
                <TableHead className="text-xs uppercase tracking-wider">Client</TableHead>
                <TableHead className="text-xs uppercase tracking-wider">Mașină</TableHead>
                <TableHead className="text-xs uppercase tracking-wider">Status</TableHead>
                <TableHead className="text-xs uppercase tracking-wider whitespace-nowrap">
                  Acțiuni
                </TableHead>
              </>
            )}
          </TableRow>
        </TableHeader>
        <TableBody>
          {tasks.map((task) => {
            const dueInfo = formatDueDate(task.due_date);
            const customerName = getCustomerDisplayName(task.customer);
            const isCompleted = task.status === 'completed' || task.status === 'cancelled';

            return (
              <TableRow
                key={task.id}
                className={cn(
                  'h-[57px] bg-white dark:bg-background hover:bg-muted/50 [&>td]:py-2 even:bg-muted/30',
                  selectedIds.has(task.id) && 'bg-primary/5'
                )}
              >
                <TableCell className="pl-4">
                  <Checkbox
                    checked={selectedIds.has(task.id)}
                    onCheckedChange={() => onToggleSelect(task.id)}
                  />
                </TableCell>
                <TableCell className="text-xs font-medium truncate">
                  <button
                    type="button"
                    onClick={() => onViewDetails(task)}
                    className="text-left hover:underline focus-visible:outline-none focus-visible:underline"
                  >
                    {task.title}
                  </button>
                </TableCell>
                <TableCell className="text-xs text-muted-foreground truncate">
                  {getTaskTypeLabel(task.task_type)}
                </TableCell>
                <TableCell className="text-xs text-muted-foreground truncate">
                  {getAssigneeLabel(task)}
                </TableCell>
                <TableCell>
                  <span className={cn('text-xs', !isCompleted && dueInfo.className)}>
                    {dueInfo.text}
                  </span>
                </TableCell>
                <TableCell className="text-xs text-muted-foreground truncate">
                  {customerName || '—'}
                </TableCell>
                <TableCell className="text-xs text-muted-foreground truncate">
                  {task.car ? `${task.car.make} ${task.car.model}` : '—'}
                </TableCell>
                <TableCell>
                  {onStatusChange ? (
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
                  ) : (
                    <TaskStatusBadge status={task.status} />
                  )}
                </TableCell>
                <TableCell>
                  <div className="flex items-center gap-0.5">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7"
                      onClick={() => onViewDetails(task)}
                      title="Detalii"
                      aria-label="Detalii task"
                    >
                      <Eye className="h-3.5 w-3.5 text-muted-foreground" />
                    </Button>
                    <TaskRowDropdown
                      task={task}
                      onViewDetails={onViewDetails}
                      onEdit={onEdit}
                      onComplete={onComplete}
                      onDelete={onDelete}
                      onStatusChange={onStatusChange}
                      onSnooze={onSnooze}
                      onOpenRelated={onOpenRelated}
                      hideViewDetails
                      triggerClassName="h-7 w-7"
                      triggerIconClassName="h-3.5 w-3.5"
                    />
                  </div>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
