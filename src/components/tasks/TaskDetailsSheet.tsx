import { format, formatDistanceToNow, isPast, isToday } from 'date-fns';
import { ro } from 'date-fns/locale';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import {
  Pencil,
  Trash2,
  CheckCircle2,
  User,
  Car,
  Building2,
  Calendar,
  Clock,
  AlertCircle,
  ExternalLink,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { TaskStatusBadge } from './TaskStatusBadge';
import { TaskPriorityBadge } from './TaskPriorityBadge';
import { TaskComments } from './TaskComments';
import { TaskAttachments } from './TaskAttachments';
import TaskHistory from './TaskHistory';
import { TaskDependencies } from './TaskDependencies';
import { TASK_STATUSES, TASK_TYPES, type TaskWithRelations } from '@/hooks/useTasks';

const RECURRENCE_LABELS: Record<string, string> = {
  daily: 'Zilnic',
  weekly: 'Săptămânal',
  monthly: 'Lunar',
};

interface TaskDetailsSheetProps {
  task: TaskWithRelations | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onEdit: () => void;
  onDelete: () => void;
  onComplete: () => void;
  onStatusChange: (status: string) => void;
}

export function TaskDetailsSheet({
  task,
  open,
  onOpenChange,
  onEdit,
  onDelete,
  onComplete,
  onStatusChange,
}: TaskDetailsSheetProps) {
  const navigate = useNavigate();

  if (!task) return null;

  const taskType = TASK_TYPES.find((t) => t.value === task.task_type);
  const isCompleted = task.status === 'completed' || task.status === 'cancelled';

  const formatDueDate = () => {
    if (!task.due_date) return null;
    const date = new Date(task.due_date);
    const isOverdue = isPast(date) && !isToday(date) && !isCompleted;
    const formattedDate = format(date, 'PPP', { locale: ro });
    const relative = formatDistanceToNow(date, { addSuffix: true, locale: ro });

    return { formattedDate, relative, isOverdue };
  };

  const dueInfo = formatDueDate();

  const getCustomerDisplayName = () => {
    if (!task.customer) return null;
    if (task.customer.customer_type === 'business') {
      return task.customer.company_name;
    }
    return `${task.customer.first_name || ''} ${task.customer.last_name || ''}`.trim();
  };

  const customerName = getCustomerDisplayName();

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:w-[450px] sm:max-w-[450px] overflow-y-auto">
        <SheetHeader>
          <div className="flex items-center gap-2 flex-wrap">
            <TaskStatusBadge status={task.status} />
            <TaskPriorityBadge priority={task.priority} />
          </div>
          <SheetTitle className="text-left mt-2">{task.title}</SheetTitle>
        </SheetHeader>

        <div className="mt-6 space-y-6">
          {/* Assignment Section */}
          <div>
            <h4 className="text-sm font-medium text-muted-foreground mb-3">ASIGNARE</h4>
            {task.assigned_profile && (
              <div className="flex items-center gap-3">
                <Avatar className="h-10 w-10">
                  <AvatarImage src={task.assigned_profile.avatar_url || undefined} />
                  <AvatarFallback>
                    {task.assigned_profile.full_name.charAt(0)}
                  </AvatarFallback>
                </Avatar>
                <div>
                  <p className="font-medium">{task.assigned_profile.full_name}</p>
                  {task.creator && (
                    <p className="text-sm text-muted-foreground">
                      Creat de: {task.creator.full_name}
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>

          <Separator />

          {/* Details Section */}
          <div>
            <h4 className="text-sm font-medium text-muted-foreground mb-3">DETALII</h4>
            <div className="space-y-3">
              {task.description && (
                <div>
                  <p className="text-sm font-medium mb-1">Descriere</p>
                  <p className="text-sm text-muted-foreground whitespace-pre-wrap">
                    {task.description}
                  </p>
                </div>
              )}

              {taskType && (
                <div className="flex items-center gap-2 text-sm">
                  <span className="text-muted-foreground">Tip:</span>
                  <span>{taskType.label}</span>
                </div>
              )}

              {dueInfo && (
                <div className="flex items-center gap-2 text-sm">
                  <Calendar className="h-4 w-4 text-muted-foreground" />
                  <span className={dueInfo.isOverdue ? 'text-destructive font-medium' : ''}>
                    {dueInfo.formattedDate}
                  </span>
                  <span className="text-muted-foreground">({dueInfo.relative})</span>
                  {dueInfo.isOverdue && (
                    <AlertCircle className="h-4 w-4 text-destructive" />
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Relations Section */}
          {(customerName || task.car) && (
            <>
              <Separator />
              <div>
                <h4 className="text-sm font-medium text-muted-foreground mb-3">LEGĂTURI</h4>
                <div className="space-y-2">
                  {customerName && (
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="gap-1">
                        {task.customer?.customer_type === 'business' ? (
                          <Building2 className="h-3 w-3" />
                        ) : (
                          <User className="h-3 w-3" />
                        )}
                        {customerName}
                      </Badge>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6"
                        onClick={() => {
                          onOpenChange(false);
                          navigate(`/customers?selected=${task.related_customer_id}`);
                        }}
                      >
                        <ExternalLink className="h-3 w-3" />
                      </Button>
                    </div>
                  )}

                  {task.car && (
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="gap-1">
                        <Car className="h-3 w-3" />
                        {task.car.make} {task.car.model} ({task.car.stock_number})
                      </Badge>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6"
                        onClick={() => {
                          onOpenChange(false);
                          navigate(`/cars?selected=${task.related_car_id}`);
                        }}
                      >
                        <ExternalLink className="h-3 w-3" />
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            </>
          )}

          {/* Recurrence info */}
          {task.recurrence_type && task.recurrence_type !== 'none' && (
            <>
              <Separator />
              <div>
                <h4 className="text-sm font-medium text-muted-foreground mb-3">RECURENȚĂ</h4>
                <div className="space-y-2 text-sm">
                  <div className="flex items-center gap-2">
                    <span className="text-muted-foreground">Frecvență:</span>
                    <span>{RECURRENCE_LABELS[task.recurrence_type] || task.recurrence_type}</span>
                    {(task.recurrence_interval ?? 0) > 1 && (
                      <span className="text-muted-foreground">(la fiecare {task.recurrence_interval})</span>
                    )}
                  </div>
                  {task.recurrence_end_date && (
                    <div className="flex items-center gap-2">
                      <span className="text-muted-foreground">Până la:</span>
                      <span>{format(new Date(task.recurrence_end_date), 'PPP', { locale: ro })}</span>
                    </div>
                  )}
                </div>
              </div>
            </>
          )}

          <Separator />

          {/* Dependencies Section */}
          <div>
            <TaskDependencies taskId={task.id} />
          </div>

          <Separator />

          {/* Attachments Section */}
          <div>
            <TaskAttachments taskId={task.id} />
          </div>

          <Separator />

          {/* Comments Section */}
          <div>
            <TaskComments taskId={task.id} />
          </div>

          <Separator />

          {/* History Section */}
          <div>
            <TaskHistory taskId={task.id} />
          </div>

          <Separator />

          {/* Actions Section */}
          <div>
            <h4 className="text-sm font-medium text-muted-foreground mb-3">ACȚIUNI</h4>
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <span className="text-sm">Status:</span>
                <Select
                  value={task.status || 'pending'}
                  onValueChange={onStatusChange}
                >
                  <SelectTrigger className="w-[160px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TASK_STATUSES.map((status) => (
                      <SelectItem key={status.value} value={status.value}>
                        {status.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {!isCompleted && (
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={onComplete}
                >
                  <CheckCircle2 className="mr-2 h-4 w-4" />
                  Finalizează Task
                </Button>
              )}
            </div>
          </div>

          <Separator />

          {/* Footer Actions */}
          <div className="flex items-center gap-2">
            <Button variant="outline" className="flex-1" onClick={onEdit}>
              <Pencil className="mr-2 h-4 w-4" />
              Editează
            </Button>

            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="destructive" className="flex-1">
                  <Trash2 className="mr-2 h-4 w-4" />
                  Șterge
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Ești sigur?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Această acțiune nu poate fi anulată. Task-ul va fi șters permanent.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Anulează</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={(e) => { e.preventDefault(); onDelete(); }}
                    className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  >
                    Șterge
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>

          {/* Timestamps */}
          <div className="text-xs text-muted-foreground space-y-1 pt-4 border-t">
            <div className="flex items-center gap-1">
              <Clock className="h-3 w-3" />
              Creat: {format(new Date(task.created_at!), 'PPp', { locale: ro })}
            </div>
            {task.updated_at && task.updated_at !== task.created_at && (
              <div className="flex items-center gap-1">
                <Clock className="h-3 w-3" />
                Actualizat: {format(new Date(task.updated_at), 'PPp', { locale: ro })}
              </div>
            )}
            {task.completed_at && (
              <div className="flex items-center gap-1">
                <CheckCircle2 className="h-3 w-3" />
                Finalizat: {format(new Date(task.completed_at), 'PPp', { locale: ro })}
              </div>
            )}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
