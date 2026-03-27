import { format, isPast, isToday, isTomorrow } from 'date-fns';
import { ro } from 'date-fns/locale';
import {
  AlertCircle,
  Building2,
  Car,
  CheckCircle2,
  Clock,
  ExternalLink,
  Eye,
  MoreVertical,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  User,
} from 'lucide-react';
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
}: TasksListProps) {
  const navigate = useNavigate();
  const [currentPage, setCurrentPage] = useState(1);
  const listRef = useRef<HTMLDivElement>(null);

  const goToPage = (page: number) => {
    setCurrentPage(page);
    listRef.current?.closest('main')?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Clamp to last valid page silently (no scroll)
  const totalPages = Math.ceil(tasks.length / ITEMS_PER_PAGE);
  useEffect(() => {
    setCurrentPage((prev) => {
      const maxPage = Math.max(1, totalPages);
      return prev > maxPage ? maxPage : prev;
    });
  }, [totalPages]);
  const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
  const paginatedTasks = tasks.slice(startIndex, startIndex + ITEMS_PER_PAGE);

  const toggleSelect = (taskId: string) => {
    const next = new Set(selectedIds);
    if (next.has(taskId)) {
      next.delete(taskId);
    } else {
      next.add(taskId);
    }
    onSelectionChange(next);
  };

  const allSelected = tasks.length > 0 && tasks.every((t) => selectedIds.has(t.id));
  const someSelected = selectedIds.size > 0 && !allSelected;

  const toggleAll = () => {
    if (allSelected) {
      onSelectionChange(new Set());
    } else {
      onSelectionChange(new Set(tasks.map((t) => t.id)));
    }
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
      return customer.company_name;
    }
    return `${customer.first_name || ''} ${customer.last_name || ''}`.trim();
  };

  if (!isLoading && tasks.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <div className="rounded-full bg-muted p-4">
          <CheckCircle2 className="h-12 w-12 text-muted-foreground" />
        </div>
        <h3 className="mt-4 text-lg font-semibold">Nu există task-uri</h3>
        <p className="mt-1 text-sm text-muted-foreground">Creează un task nou pentru a începe.</p>
        {onAdd && (
          <Button className="mt-4" onClick={onAdd}>
            <Plus className="mr-2 h-4 w-4" />
            Creează task
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 flex-1 min-h-0" ref={listRef}>
      {/* Mobile & Tablet: Card view */}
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
                {/* Selection checkbox */}
                <Checkbox
                  checked={selectedIds.has(task.id)}
                  onCheckedChange={() => toggleSelect(task.id)}
                  className="mt-1 shrink-0"
                />
                {/* Content */}
                <div className="flex-1 min-w-0 space-y-2">
                  <div className="flex items-start gap-2">
                    {dueInfo.isOverdue && !isCompleted && (
                      <span title="Task depășit">
                        <AlertCircle className="h-4 w-4 text-destructive shrink-0 mt-0.5" />
                      </span>
                    )}
                    <span
                      className="font-medium line-clamp-2 cursor-pointer hover:underline"
                      onClick={() => onViewDetails(task)}
                    >
                      {task.title}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    {onStatusChange ? (
                      <div onClick={(e) => e.stopPropagation()}>
                        <Select
                          value={normalizeTaskStatus(task.status)}
                          onValueChange={(val) => onStatusChange(task.id, val)}
                        >
                          <SelectTrigger
                            className={cn(
                              'h-7 w-[140px] text-xs font-medium',
                              taskStatusTriggerClass(task.status)
                            )}
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {TASK_STATUSES.map((s) => (
                              <SelectItem key={s.value} value={s.value}>
                                {s.label}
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

                  <div className="flex items-center gap-2 flex-wrap">
                    {task.task_type && (
                      <span className="text-xs text-muted-foreground">
                        {TASK_TYPES.find((t) => t.value === task.task_type)?.label ||
                          task.task_type}
                      </span>
                    )}
                    {task.assigned_profile && (
                      <span className="text-sm text-muted-foreground truncate">
                        {task.assigned_profile.full_name}
                      </span>
                    )}
                    {customerName && (
                      <Badge variant="outline" className="gap-1 text-xs">
                        {task.customer?.customer_type === 'business' ? (
                          <Building2 className="h-3 w-3" />
                        ) : (
                          <User className="h-3 w-3" />
                        )}
                        <span className="truncate max-w-[100px]">{customerName}</span>
                      </Badge>
                    )}
                    {task.car && (
                      <Badge variant="outline" className="gap-1 text-xs">
                        <Car className="h-3 w-3" />
                        <span className="truncate max-w-[100px]">
                          {task.car.make} {task.car.model}
                        </span>
                      </Badge>
                    )}
                    {!customerName && !task.car && (
                      <Badge variant="secondary" className="gap-1 text-xs">
                        Task agent
                      </Badge>
                    )}
                  </div>
                </div>

                {/* Actions */}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                    <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0">
                      <MoreVertical className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-52">
                    {!isCompleted && (
                      <DropdownMenuItem onSelect={() => onComplete(task.id)}>
                        <CheckCircle2 className="h-4 w-4 mr-2" />
                        Finalizează
                      </DropdownMenuItem>
                    )}
                    {!isCompleted && onSnooze && (
                      <DropdownMenuSub>
                        <DropdownMenuSubTrigger>
                          <Clock className="h-4 w-4 mr-2" />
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
                      <DropdownMenuItem
                        onSelect={() => {
                          if (task.related_customer_id) {
                            navigate(`/customers/${task.related_customer_id}`);
                          } else if (task.related_car_id) {
                            navigate(`/cars?carId=${task.related_car_id}`);
                          }
                        }}
                      >
                        <ExternalLink className="h-4 w-4 mr-2" />
                        Deschide înregistrarea
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onSelect={() => onViewDetails(task)}>
                      <Eye className="h-4 w-4 mr-2" />
                      Detalii
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => onEdit(task)}>
                      <Pencil className="h-4 w-4 mr-2" />
                      Editează
                    </DropdownMenuItem>
                    {onStatusChange && (
                      <DropdownMenuSub>
                        <DropdownMenuSubTrigger>
                          <RefreshCw className="h-4 w-4 mr-2" />
                          Schimbă status
                        </DropdownMenuSubTrigger>
                        <DropdownMenuPortal>
                          <DropdownMenuSubContent>
                            {TASK_STATUSES.filter((s) => s.value !== task.status).map((s) => (
                              <DropdownMenuItem
                                key={s.value}
                                onSelect={() => onStatusChange(task.id, s.value)}
                              >
                                {s.label}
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
                      <Trash2 className="h-4 w-4 mr-2" />
                      Șterge
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Desktop: Table view */}
      <div className="hidden lg:block rounded-md border overflow-auto flex-1 min-h-[50vh] bg-white dark:bg-background">
        <Table className="table-fixed w-full">
          <colgroup>
            <col style={{ width: '3%' }} />
            <col style={{ width: '22%' }} />
            <col style={{ width: '10%' }} />
            <col style={{ width: '12%' }} />
            <col style={{ width: '9%' }} />
            <col style={{ width: '13%' }} />
            <col style={{ width: '13%' }} />
            <col style={{ width: '10%' }} />
            <col style={{ width: '8%' }} />
          </colgroup>
          <TableHeader className="sticky top-0 z-10 bg-muted/40 dark:bg-muted/40">
            <TableRow className="bg-muted/40 dark:bg-muted/40 [&>th]:py-1.5 [&>th]:text-[12.5px]">
              <TableHead>
                <Checkbox
                  checked={allSelected ? true : someSelected ? 'indeterminate' : false}
                  onCheckedChange={toggleAll}
                  aria-label="Selectează toate task-urile"
                />
              </TableHead>
              <TableHead>Titlu</TableHead>
              <TableHead>Tip</TableHead>
              <TableHead>Agent</TableHead>
              <TableHead>Scadență</TableHead>
              <TableHead>Client</TableHead>
              <TableHead>Mașină</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="w-[8%] whitespace-nowrap">Acțiuni</TableHead>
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
                    'bg-white dark:bg-background hover:bg-muted/50',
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
                  <TableCell>
                    <div className="space-y-1">
                      <div className="font-medium flex items-center gap-2">
                        {dueInfo.isOverdue && !isCompleted && (
                          <span title="Task depășit">
                            <AlertCircle className="h-4 w-4 text-destructive shrink-0" />
                          </span>
                        )}
                        <span
                          className="cursor-pointer hover:underline truncate"
                          title={task.title}
                          onClick={() => onViewDetails(task)}
                        >
                          {task.title}
                        </span>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <span
                      className="text-sm text-muted-foreground truncate"
                      title={
                        TASK_TYPES.find((t) => t.value === task.task_type)?.label ||
                        task.task_type ||
                        undefined
                      }
                    >
                      {TASK_TYPES.find((t) => t.value === task.task_type)?.label ||
                        task.task_type ||
                        '—'}
                    </span>
                  </TableCell>
                  <TableCell>
                    {task.assigned_profile ? (
                      <span className="text-sm truncate" title={task.assigned_profile.full_name}>
                        {task.assigned_profile.full_name}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <span className={cn('text-sm', !isCompleted && dueInfo.className)}>
                      {dueInfo.text}
                    </span>
                  </TableCell>
                  <TableCell>
                    {customerName ? (
                      <span className="text-sm text-muted-foreground truncate" title={customerName}>
                        {customerName}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell>
                    {task.car ? (
                      <span
                        className="text-sm text-muted-foreground truncate"
                        title={`${task.car.make} ${task.car.model}`}
                      >
                        {task.car.make} {task.car.model}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell>
                    {onStatusChange ? (
                      <Select
                        value={normalizeTaskStatus(task.status)}
                        onValueChange={(val) => onStatusChange(task.id, val)}
                      >
                        <SelectTrigger
                          className={cn(
                            'h-7 w-[140px] text-xs font-medium',
                            taskStatusTriggerClass(task.status)
                          )}
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {TASK_STATUSES.map((s) => (
                            <SelectItem key={s.value} value={s.value}>
                              {s.label}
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
                        className="h-8 w-8"
                        onClick={() => onViewDetails(task)}
                        title="Detalii"
                        aria-label="Detalii task"
                      >
                        <Eye className="h-4 w-4 text-muted-foreground" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => onEdit(task)}
                        title="Editează"
                        aria-label="Editează task"
                      >
                        <Pencil className="h-4 w-4 text-muted-foreground" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive hover:text-destructive"
                        onClick={() => onDelete(task.id)}
                        aria-label="Șterge task"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" className="h-8 w-8">
                            <MoreVertical className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-52">
                          {!isCompleted && (
                            <DropdownMenuItem onSelect={() => onComplete(task.id)}>
                              <CheckCircle2 className="h-4 w-4 mr-2" />
                              Finalizează
                            </DropdownMenuItem>
                          )}
                          {!isCompleted && onSnooze && (
                            <DropdownMenuSub>
                              <DropdownMenuSubTrigger>
                                <Clock className="h-4 w-4 mr-2" />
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
                            <DropdownMenuItem
                              onSelect={() => {
                                if (task.related_customer_id) {
                                  navigate(`/customers/${task.related_customer_id}`);
                                } else if (task.related_car_id) {
                                  navigate(`/cars?carId=${task.related_car_id}`);
                                }
                              }}
                            >
                              <ExternalLink className="h-4 w-4 mr-2" />
                              Deschide înregistrarea
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuSeparator />
                          <DropdownMenuItem onSelect={() => onViewDetails(task)}>
                            <Eye className="h-4 w-4 mr-2" />
                            Detalii
                          </DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => onEdit(task)}>
                            <Pencil className="h-4 w-4 mr-2" />
                            Editează
                          </DropdownMenuItem>
                          {onStatusChange && (
                            <DropdownMenuSub>
                              <DropdownMenuSubTrigger>
                                <RefreshCw className="h-4 w-4 mr-2" />
                                Schimbă status
                              </DropdownMenuSubTrigger>
                              <DropdownMenuPortal>
                                <DropdownMenuSubContent>
                                  {TASK_STATUSES.filter((s) => s.value !== task.status).map((s) => (
                                    <DropdownMenuItem
                                      key={s.value}
                                      onSelect={() => onStatusChange(task.id, s.value)}
                                    >
                                      {s.label}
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
                            <Trash2 className="h-4 w-4 mr-2" />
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

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex flex-col items-center gap-2 px-2">
          <div className="flex gap-1">
            <Button
              variant="outline"
              size="sm"
              onClick={() => goToPage(Math.max(1, currentPage - 1))}
              disabled={currentPage === 1}
            >
              Anterior
            </Button>
            {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
              let pageNum: number;
              if (totalPages <= 5) {
                pageNum = i + 1;
              } else if (currentPage <= 3) {
                pageNum = i + 1;
              } else if (currentPage >= totalPages - 2) {
                pageNum = totalPages - 4 + i;
              } else {
                pageNum = currentPage - 2 + i;
              }
              return (
                <Button
                  key={pageNum}
                  variant={currentPage === pageNum ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => goToPage(pageNum)}
                >
                  {pageNum}
                </Button>
              );
            })}
            <Button
              variant="outline"
              size="sm"
              onClick={() => goToPage(Math.min(totalPages, currentPage + 1))}
              disabled={currentPage === totalPages}
            >
              Următor
            </Button>
          </div>
          <p className="text-sm text-muted-foreground">
            Afișare {startIndex + 1}-{Math.min(startIndex + ITEMS_PER_PAGE, tasks.length)} din{' '}
            {tasks.length} task-uri
          </p>
        </div>
      )}
    </div>
  );
}
