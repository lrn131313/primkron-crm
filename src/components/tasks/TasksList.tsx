import { format, isPast, isToday, isTomorrow } from 'date-fns';
import { ro } from 'date-fns/locale';
import {
  AlertCircle,
  Building2,
  Car,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  ExternalLink,
  Eye,
  MoreVertical,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  User,
  X,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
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
import {
  formatAssigneeNames,
  normalizeTaskStatus,
  TASK_STATUSES,
  TASK_TYPES,
  type TaskWithRelations,
} from '@/hooks/useTasks';
import { cn } from '@/lib/utils';
import { TaskStatusBadge } from './TaskStatusBadge';

const taskStatusTriggerClass = (status: string | null) => {
  switch (normalizeTaskStatus(status)) {
    case 'completed':
      return 'bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800';
    case 'cancelled':
      return 'bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800';
    default:
      return 'bg-muted text-muted-foreground border-muted';
  }
};

interface TasksListProps {
  tasks: TaskWithRelations[];
  isLoading: boolean;
  selectedIds: Set<string>;
  onSelectionChange: (ids: Set<string>) => void;
  onViewDetails: (task: TaskWithRelations) => void;
  onEdit: (task: TaskWithRelations) => void;
  onComplete: (taskId: string) => void;
  onDelete: (taskId: string) => void;
  onAdd?: () => void;
  onStatusChange?: (taskId: string, newStatus: string) => void;
  onSnooze?: (taskId: string, days: number) => void;
  onBatchComplete?: () => void;
  onBatchReassign?: () => void;
  onBatchDelete?: () => void;
  onBatchExport?: () => void;
  onClearSelection?: () => void;
}

const ITEMS_PER_PAGE = 20;

export function TasksList({
  tasks,
  isLoading,
  selectedIds,
  onSelectionChange,
  onViewDetails,
  onEdit,
  onComplete,
  onDelete,
  onAdd,
  onStatusChange,
  onSnooze,
  onBatchComplete,
  onBatchReassign,
  onBatchDelete,
  onBatchExport,
  onClearSelection,
}: TasksListProps) {
  const navigate = useNavigate();
  const [currentPage, setCurrentPage] = useState(1);
  const listRef = useRef<HTMLDivElement>(null);

  const totalPages = Math.max(1, Math.ceil(tasks.length / ITEMS_PER_PAGE));
  const page = Math.min(currentPage, totalPages);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const startIndex = (page - 1) * ITEMS_PER_PAGE;
  const paginatedTasks = tasks.slice(startIndex, startIndex + ITEMS_PER_PAGE);

  const goToPage = (nextPage: number) => {
    setCurrentPage(nextPage);
    listRef.current?.closest('main')?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const toggleSelect = (taskId: string) => {
    const next = new Set(selectedIds);
    if (next.has(taskId)) {
      next.delete(taskId);
    } else {
      next.add(taskId);
    }
    onSelectionChange(next);
  };

  const allPageSelected =
    paginatedTasks.length > 0 && paginatedTasks.every((task) => selectedIds.has(task.id));
  const someSelected = selectedIds.size > 0;

  const toggleAll = () => {
    const pageIds = paginatedTasks.map((task) => task.id);
    if (allPageSelected) {
      onSelectionChange(new Set([...selectedIds].filter((id) => !pageIds.includes(id))));
      return;
    }
    onSelectionChange(new Set([...selectedIds, ...pageIds]));
  };

  const formatDueDate = (dueDate: string | null) => {
    if (!dueDate) return { text: '—', isOverdue: false, className: '' };

    const date = new Date(dueDate);
    const isOverdue = isPast(date) && !isToday(date);
    const hasTime = dueDate.includes('T');

    let text: string;
    if (isToday(date)) {
      text = hasTime ? `Azi, ${format(date, 'HH:mm')}` : 'Azi';
    } else if (isTomorrow(date)) {
      text = hasTime ? `Mâine, ${format(date, 'HH:mm')}` : 'Mâine';
    } else {
      text = hasTime
        ? format(date, 'd MMM, HH:mm', { locale: ro })
        : format(date, 'd MMM', { locale: ro });
    }

    return {
      text,
      isOverdue,
      className: isOverdue ? 'text-destructive font-medium' : '',
    };
  };

  const getCustomerDisplayName = (customer: TaskWithRelations['customer']) => {
    if (!customer) return null;
    if (customer.customer_type === 'business') {
      return customer.company_name || '—';
    }
    return `${customer.first_name || ''} ${customer.last_name || ''}`.trim() || '—';
  };

  const getTaskTypeLabel = (taskType: string | null) =>
    TASK_TYPES.find((type) => type.value === taskType)?.label || taskType || '—';

  const getAssigneeLabel = (task: TaskWithRelations) => {
    if (task.task_assignees?.length) {
      return formatAssigneeNames(task.task_assignees);
    }
    return task.assigned_profile?.full_name || '—';
  };

  const openRelatedRecord = (task: TaskWithRelations) => {
    if (task.related_customer_id) {
      navigate(`/customers/${task.related_customer_id}`);
      return;
    }
    if (task.related_car_id) {
      navigate(`/cars?carId=${task.related_car_id}`);
    }
  };

  const clearSelection = () => {
    if (onClearSelection) {
      onClearSelection();
      return;
    }
    onSelectionChange(new Set());
  };

  if (!isLoading && tasks.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <div className="rounded-full bg-muted p-4">
          <CheckCircle2 className="h-12 w-12 text-muted-foreground" />
        </div>
        <h3 className="mt-4 text-lg font-semibold">Nu există task-uri</h3>
        {onAdd && (
          <>
            <p className="mt-1 text-sm text-muted-foreground">
              Adaugă primul task pentru a începe.
            </p>
            <Button className="mt-4" onClick={onAdd}>
              <Plus className="mr-2 h-4 w-4" />
              Adaugă task
            </Button>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4" ref={listRef}>
      <div className="grid gap-3 lg:hidden">
        {paginatedTasks.map((task) => {
          const dueInfo = formatDueDate(task.due_date);
          const customerName = getCustomerDisplayName(task.customer);
          const isCompleted = task.status === 'completed' || task.status === 'cancelled';

          return (
            <Card
              key={task.id}
              className={cn(
                'p-4',
                selectedIds.has(task.id) && 'ring-2 ring-primary',
                dueInfo.isOverdue && !isCompleted && 'border-destructive/50 bg-destructive/5'
              )}
            >
              <div className="flex items-start gap-3">
                <Checkbox
                  checked={selectedIds.has(task.id)}
                  onCheckedChange={() => toggleSelect(task.id)}
                  className="mt-1 shrink-0"
                />
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex items-start gap-2">
                    {dueInfo.isOverdue && !isCompleted && (
                      <span title="Task depășit">
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
                      </span>
                    )}
                    <button
                      type="button"
                      className="w-full cursor-pointer truncate text-left font-medium hover:underline"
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
                                className="px-3 py-1 text-xs"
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

                  <div className="flex flex-wrap items-center gap-2">
                    {task.task_type && (
                      <span className="text-xs text-muted-foreground">
                        {getTaskTypeLabel(task.task_type)}
                      </span>
                    )}
                    <span className="truncate text-sm text-muted-foreground">
                      {getAssigneeLabel(task)}
                    </span>
                    {customerName && (
                      <Badge variant="outline" className="gap-1 text-xs">
                        {task.customer?.customer_type === 'business' ? (
                          <Building2 className="h-3 w-3" />
                        ) : (
                          <User className="h-3 w-3" />
                        )}
                        <span className="max-w-[120px] truncate">{customerName}</span>
                      </Badge>
                    )}
                    {task.car && (
                      <Badge variant="outline" className="gap-1 text-xs">
                        <Car className="h-3 w-3" />
                        <span className="max-w-[120px] truncate">
                          {task.car.make} {task.car.model}
                        </span>
                      </Badge>
                    )}
                  </div>
                </div>

                <DropdownMenu>
                  <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                    <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0">
                      <MoreVertical className="h-4 w-4" />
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
                            <DropdownMenuItem onSelect={() => onSnooze(task.id, 1)}>
                              +1 zi
                            </DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => onSnooze(task.id, 3)}>
                              +3 zile
                            </DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => onSnooze(task.id, 7)}>
                              +1 săptămână
                            </DropdownMenuItem>
                          </DropdownMenuSubContent>
                        </DropdownMenuPortal>
                      </DropdownMenuSub>
                    )}
                    {(task.related_customer_id || task.related_car_id) && (
                      <DropdownMenuItem onSelect={() => openRelatedRecord(task)}>
                        <ExternalLink className="mr-2 h-4 w-4" />
                        Deschide înregistrarea
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onSelect={() => onViewDetails(task)}>
                      <Eye className="mr-2 h-4 w-4" />
                      Detalii
                    </DropdownMenuItem>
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
                            {TASK_STATUSES.filter((status) => status.value !== task.status).map(
                              (status) => (
                                <DropdownMenuItem
                                  key={status.value}
                                  onSelect={() => onStatusChange(task.id, status.value)}
                                >
                                  {status.label}
                                </DropdownMenuItem>
                              )
                            )}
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
              </div>
            </Card>
          );
        })}
      </div>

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
                  onCheckedChange={toggleAll}
                  aria-label="Selectează toate task-urile"
                />
              </TableHead>
              {(someSelected || allPageSelected) ? (
                <>
                  <TableHead colSpan={8}>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-medium whitespace-nowrap">
                        {selectedIds.size} selectați
                      </span>
                      {onBatchComplete && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 gap-1 px-2 text-xs"
                          onClick={onBatchComplete}
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          Finalizează
                        </Button>
                      )}
                      {onBatchReassign && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 gap-1 px-2 text-xs"
                          onClick={onBatchReassign}
                        >
                          <RefreshCw className="h-3 w-3" />
                          Reasignează
                        </Button>
                      )}
                      {onBatchExport && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 gap-1 px-2 text-xs"
                          onClick={onBatchExport}
                        >
                          <Download className="h-3 w-3" />
                          Export
                        </Button>
                      )}
                      {onBatchDelete && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 gap-1 px-2 text-xs text-destructive hover:text-destructive"
                          onClick={onBatchDelete}
                        >
                          <Trash2 className="h-3 w-3" />
                          Șterge
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 w-7 px-0"
                        onClick={clearSelection}
                      >
                        <X className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </TableHead>
                </>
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
            {paginatedTasks.map((task) => {
              const dueInfo = formatDueDate(task.due_date);
              const customerName = getCustomerDisplayName(task.customer);
              const isCompleted = task.status === 'completed' || task.status === 'cancelled';

              return (
                <TableRow
                  key={task.id}
                  className={cn(
                    'h-[57px] bg-white dark:bg-background hover:bg-muted/50 [&>td]:py-2 even:bg-muted/30',
                    selectedIds.has(task.id) && 'bg-primary/5',
                    dueInfo.isOverdue && !isCompleted && 'bg-destructive/5'
                  )}
                >
                  <TableCell className="pl-4">
                    <Checkbox
                      checked={selectedIds.has(task.id)}
                      onCheckedChange={() => toggleSelect(task.id)}
                    />
                  </TableCell>
                  <TableCell className="text-xs font-medium truncate">
                    <span
                      className="cursor-pointer hover:underline"
                      onClick={() => onViewDetails(task)}
                    >
                      {task.title}
                    </span>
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
                              className="px-3 py-1 text-xs"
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
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7"
                            aria-label="Mai multe acțiuni"
                          >
                            <MoreVertical className="h-3.5 w-3.5" />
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
                                  <DropdownMenuItem onSelect={() => onSnooze(task.id, 1)}>
                                    +1 zi
                                  </DropdownMenuItem>
                                  <DropdownMenuItem onSelect={() => onSnooze(task.id, 3)}>
                                    +3 zile
                                  </DropdownMenuItem>
                                  <DropdownMenuItem onSelect={() => onSnooze(task.id, 7)}>
                                    +1 săptămână
                                  </DropdownMenuItem>
                                </DropdownMenuSubContent>
                              </DropdownMenuPortal>
                            </DropdownMenuSub>
                          )}
                          {(task.related_customer_id || task.related_car_id) && (
                            <DropdownMenuItem onSelect={() => openRelatedRecord(task)}>
                              <ExternalLink className="mr-2 h-4 w-4" />
                              Deschide înregistrarea
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuSeparator />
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
                                  {TASK_STATUSES.filter(
                                    (status) => status.value !== task.status
                                  ).map((status) => (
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
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {tasks.length > 0 && (
        <div className="flex items-center justify-between gap-2 px-2">
          <p className="text-sm text-muted-foreground">
            {`Afișare ${startIndex + 1}-${Math.min(startIndex + ITEMS_PER_PAGE, tasks.length)} din ${tasks.length} task-uri`}
          </p>
          {totalPages > 1 && (
            <div className="flex gap-1">
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                onClick={() => goToPage(Math.max(1, page - 1))}
                disabled={page === 1}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              {(() => {
                const items: ReactNode[] = [];

                if (totalPages <= 7) {
                  for (let p = 1; p <= totalPages; p++) {
                    items.push(
                      <Button
                        key={p}
                        variant={page === p ? 'default' : 'outline'}
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => goToPage(p)}
                      >
                        {p}
                      </Button>
                    );
                  }
                } else {
                  items.push(
                    <Button
                      key={1}
                      variant={page === 1 ? 'default' : 'outline'}
                      size="icon"
                      className="h-8 w-8"
                      onClick={() => goToPage(1)}
                    >
                      1
                    </Button>
                  );
                  if (page > 3) {
                    items.push(
                      <span
                        key="ellipsis-left"
                        className="flex h-8 w-8 items-center justify-center text-sm text-muted-foreground"
                      >
                        …
                      </span>
                    );
                  }
                  const start = Math.max(2, page - 1);
                  const end = Math.min(totalPages - 1, page + 1);
                  for (let p = start; p <= end; p++) {
                    items.push(
                      <Button
                        key={p}
                        variant={page === p ? 'default' : 'outline'}
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => goToPage(p)}
                      >
                        {p}
                      </Button>
                    );
                  }
                  if (page < totalPages - 2) {
                    items.push(
                      <span
                        key="ellipsis-right"
                        className="flex h-8 w-8 items-center justify-center text-sm text-muted-foreground"
                      >
                        …
                      </span>
                    );
                  }
                  items.push(
                    <Button
                      key={totalPages}
                      variant={page === totalPages ? 'default' : 'outline'}
                      size="icon"
                      className="h-8 w-8"
                      onClick={() => goToPage(totalPages)}
                    >
                      {totalPages}
                    </Button>
                  );
                }

                return items;
              })()}
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                onClick={() => goToPage(Math.min(totalPages, page + 1))}
                disabled={page === totalPages}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
