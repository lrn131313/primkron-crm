import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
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
import { useAuth } from '@/hooks/useAuth';
import { normalizeTaskStatus, type TaskWithRelations } from '@/hooks/useTasks';
import { TaskFormFields, taskFormSchema, type TaskFormValues } from './TaskFormFields';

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

export { type TaskFormValues };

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

    if (task) {
      form.reset({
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
      });
    } else if (templateData) {
      form.reset({
        title: templateData.title || '',
        description: templateData.description || '',
        status: 'pending',
        priority: templateData.priority || 'medium',
        task_type: templateData.task_type || 'other',
        due_date: null,
        assigned_to: profile?.id ? [profile.id] : [],
        related_customer_id: fixedCustomerId || null,
        related_car_id: fixedCarId || null,
        recurrence_type: templateData.recurrence_type || 'none',
        recurrence_interval: templateData.recurrence_interval || 1,
        recurrence_end_date: null,
      });
    } else {
      form.reset({
        title: '',
        description: '',
        status: 'pending',
        priority: 'medium',
        task_type: 'other',
        due_date: null,
        assigned_to: profile?.id ? [profile.id] : [],
        related_customer_id: fixedCustomerId || null,
        related_car_id: fixedCarId || null,
        recurrence_type: 'none',
        recurrence_interval: 1,
        recurrence_end_date: null,
      });
    }
  }, [open, task?.id, templateData, fixedCustomerId, form.reset, profile.id, task, fixedCarId]);

  const handleSubmit = (data: TaskFormValues) => {
    onSubmit(data);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-base">{task ? 'Editează Sarcina' : 'Sarcină Nouă'}</DialogTitle>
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

            <DialogFooter className="pt-3 border-t">
              <Button type="button" variant="outline" size="sm" className="h-8" onClick={() => onOpenChange(false)}>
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
  );
}
