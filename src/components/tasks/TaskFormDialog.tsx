import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Form } from '@/components/ui/form';
import {
  TaskFormFields,
  type TaskFormValues,
  taskFormSchema,
} from '@/features/task-form/components/TaskFormFields';
import { useAuth } from '@/hooks/useAuth';
import { normalizeTaskStatus, type TaskWithRelations } from '@/hooks/useTasks';

interface TaskFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  task?: TaskWithRelations | null;
  templateData?: {
    title: string;
    description?: string;
    task_type?: string;
    priority?: string;
    recurrence_type?: string;
    recurrence_interval?: number;
  } | null;
  onSubmit: (data: TaskFormValues) => void;
  isSubmitting?: boolean;
  fixedCustomerId?: string | null;
  fixedCarId?: string | null;
}

export type { TaskFormValues };

function buildDefaultValues(
  task: TaskWithRelations | null | undefined,
  templateData: TaskFormDialogProps['templateData'],
  profileId: string | undefined,
  fixedCustomerId?: string | null,
  fixedCarId?: string | null
): TaskFormValues {
  if (task) {
    return {
      title: task.title,
      description: task.description || '',
      status: normalizeTaskStatus(task.status),
      priority: task.priority || 'medium',
      task_type: task.task_type || 'other',
      due_date: task.due_date ? new Date(task.due_date) : null,
      assigned_to:
        task.task_assignees?.length > 0
          ? task.task_assignees.map((a) => a.user_id)
          : task.assigned_to
            ? [task.assigned_to]
            : [],
      related_customer_id: task.related_customer_id || null,
      related_car_id: task.related_car_id || null,
      recurrence_type: task.recurrence_type || 'none',
      recurrence_interval: task.recurrence_interval || 1,
      recurrence_end_date: task.recurrence_end_date ? new Date(task.recurrence_end_date) : null,
    };
  }
  if (templateData) {
    return {
      title: templateData.title || '',
      description: templateData.description || '',
      status: 'pending',
      priority: templateData.priority || 'medium',
      task_type: templateData.task_type || 'other',
      due_date: null,
      assigned_to: profileId ? [profileId] : [],
      related_customer_id: fixedCustomerId || null,
      related_car_id: fixedCarId || null,
      recurrence_type: templateData.recurrence_type || 'none',
      recurrence_interval: templateData.recurrence_interval || 1,
      recurrence_end_date: null,
    };
  }
  return {
    title: '',
    description: '',
    status: 'pending',
    priority: 'medium',
    task_type: 'other',
    due_date: null,
    assigned_to: profileId ? [profileId] : [],
    related_customer_id: fixedCustomerId || null,
    related_car_id: fixedCarId || null,
    recurrence_type: 'none',
    recurrence_interval: 1,
    recurrence_end_date: null,
  };
}

export function TaskFormDialog({
  open,
  onOpenChange,
  task,
  templateData,
  onSubmit,
  isSubmitting,
  fixedCustomerId,
  fixedCarId,
}: TaskFormDialogProps) {
  const { profile } = useAuth();

  const form = useForm<TaskFormValues>({
    resolver: zodResolver(taskFormSchema),
    defaultValues: {
      title: '',
      description: '',
      status: 'pending',
      priority: 'medium',
      task_type: 'other',
      due_date: null,
      assigned_to: profile?.id ? [profile.id] : [],
      related_customer_id: null,
      related_car_id: null,
      recurrence_type: 'none',
      recurrence_interval: 1,
      recurrence_end_date: null,
    },
  });

  // Only reset form when dialog opens/closes or task changes - not on profile refetch
  useEffect(() => {
    if (!open) return;

    form.reset(buildDefaultValues(task, templateData, profile?.id, fixedCustomerId, fixedCarId));
  }, [open, task?.id, templateData, fixedCustomerId, form.reset, profile.id, task, fixedCarId]);

  const [showCloseConfirm, setShowCloseConfirm] = useState(false);

  // Subscribe to isDirty by reading during render (react-hook-form proxy requirement)
  const { isDirty } = form.formState;

  const handleClose = () => {
    if (isDirty) {
      setShowCloseConfirm(true);
    } else {
      onOpenChange(false);
    }
  };

  const confirmClose = () => {
    setShowCloseConfirm(false);
    onOpenChange(false);
  };

  const handleSubmit = (data: TaskFormValues) => {
    onSubmit(data);
  };

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(v) => {
          if (!v) handleClose();
          else onOpenChange(v);
        }}
      >
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-base">
              {task ? 'Editează Sarcina' : 'Sarcină Nouă'}
            </DialogTitle>
            <DialogDescription>
              {task ? 'Modifică detaliile sarcinii.' : 'Completează detaliile pentru noua sarcină.'}
            </DialogDescription>
          </DialogHeader>

          <Form {...form}>
            <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-3">
              <TaskFormFields
                form={form}
                fixedCustomerId={fixedCustomerId}
                fixedCarId={fixedCarId}
                alwaysIncludeCarId={task?.related_car_id || fixedCarId}
                compact
              />

              <DialogFooter className="pt-5 !mt-0">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8"
                  onClick={handleClose}
                >
                  Anulează
                </Button>
                <Button type="submit" size="sm" className="h-8" disabled={isSubmitting}>
                  {isSubmitting ? 'Se salvează...' : task ? 'Salvează' : 'Adaugă Sarcină'}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={showCloseConfirm} onOpenChange={setShowCloseConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Închizi formularul?</AlertDialogTitle>
            <AlertDialogDescription>
              Datele introduse nu au fost salvate și vor fi pierdute.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Continuă editarea</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmClose}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Închide fără salvare
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
