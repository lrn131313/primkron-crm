import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Form } from '@/components/ui/form';
import {
  TaskFormFields,
  taskFormSchema,
  type TaskFormValues,
} from '@/components/tasks/TaskFormFields';
import { useAuth } from '@/hooks/useAuth';
import { normalizeTaskStatus, useTasks } from '@/hooks/useTasks';

const TaskFormPage = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isEditMode = !!id;

  const { profile } = useAuth();
  const { tasks, addTask, updateTask } = useTasks({});

  const [isSubmitting, setIsSubmitting] = useState(false);

  const existingTask = isEditMode ? tasks.find((t) => t.id === id) : null;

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
      related_customer_id: searchParams.get('customer') || null,
      related_car_id: null,
      recurrence_type: 'none',
      recurrence_interval: 1,
      recurrence_end_date: null,
    },
  });

  // Populate form when editing or from template params
  useEffect(() => {
    if (existingTask) {
      form.reset({
        title: existingTask.title,
        description: existingTask.description || '',
        status: normalizeTaskStatus(existingTask.status),
        priority: existingTask.priority || 'medium',
        task_type: existingTask.task_type || 'other',
        due_date: existingTask.due_date ? new Date(existingTask.due_date) : null,
        assigned_to: [existingTask.assigned_to],
        related_customer_id: existingTask.related_customer_id || null,
        related_car_id: existingTask.related_car_id || null,
        recurrence_type: existingTask.recurrence_type || 'none',
        recurrence_interval: existingTask.recurrence_interval || 1,
        recurrence_end_date: existingTask.recurrence_end_date
          ? new Date(existingTask.recurrence_end_date)
          : null,
      });
    } else if (searchParams.get('tpl_title')) {
      form.reset({
        title: searchParams.get('tpl_title') || '',
        description: searchParams.get('tpl_desc') || '',
        status: 'pending',
        priority: searchParams.get('tpl_priority') || 'medium',
        task_type: searchParams.get('tpl_type') || 'other',
        due_date: null,
        assigned_to: profile?.id ? [profile.id] : [],
        related_customer_id: null,
        related_car_id: null,
        recurrence_type: searchParams.get('tpl_rec') || 'none',
        recurrence_interval: Number(searchParams.get('tpl_interval')) || 1,
        recurrence_end_date: null,
      });
    }
  }, [existingTask, form, profile?.id, searchParams]);

  const handleSubmit = async (data: TaskFormValues) => {
    setIsSubmitting(true);
    try {
      const assignees: string[] = data.assigned_to;
      const baseTaskData = {
        title: data.title,
        description: data.description,
        status: data.status,
        priority: data.priority,
        task_type: data.task_type,
        due_date: data.due_date ? data.due_date.toISOString() : null,
        related_customer_id: data.related_customer_id || null,
        related_car_id: data.related_car_id || null,
        recurrence_type: data.recurrence_type || 'none',
        recurrence_interval: data.recurrence_interval || 1,
        recurrence_end_date: data.recurrence_end_date
          ? data.recurrence_end_date.toISOString()
          : null,
      };

      if (isEditMode && existingTask) {
        await updateTask.mutateAsync({
          id: existingTask.id,
          ...baseTaskData,
          assigned_to: assignees[0],
        });
      } else {
        let created = 0;
        for (const assignee of assignees) {
          try {
            await addTask.mutateAsync({ ...baseTaskData, assigned_to: assignee });
            created++;
          } catch {
            // Individual error already toasted by hook
          }
        }
        if (created > 0 && created < assignees.length) {
          toast.warning(`${created} din ${assignees.length} task-uri create. Unele au eșuat.`);
        }
      }
      navigate(isEditMode ? `/tasks/${id}` : '/tasks');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-4 md:space-y-6">
      {/* Header */}
      <Button
        variant="default"
        size="sm"
        onClick={() => navigate(isEditMode ? `/tasks/${id}` : '/tasks')}
      >
        <ArrowLeft className="mr-2 h-4 w-4" />
        Înapoi la task-uri
      </Button>
      <div className="max-w-3xl mx-auto space-y-6">
        <div>
          <h1 className="text-xl font-bold">{isEditMode ? 'Editează Task' : 'Adaugă Task Nou'}</h1>
          <p className="text-sm text-muted-foreground">
            {isEditMode
              ? 'Modifică detaliile task-ului'
              : 'Completează informațiile pentru noul task'}
          </p>
        </div>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-6">
            <TaskFormFields form={form} alwaysIncludeCarId={existingTask?.related_car_id} />

            {/* Actions */}
            <div className="flex justify-between pt-4 border-t">
              <div />
              <div className="flex gap-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => navigate(isEditMode ? `/tasks/${id}` : '/tasks')}
                >
                  Anulează
                </Button>
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  {isEditMode ? 'Salvează' : 'Adaugă Task'}
                </Button>
              </div>
            </div>
          </form>
        </Form>
      </div>
    </div>
  );
};

export default TaskFormPage;
