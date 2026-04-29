import { useCallback } from 'react';
import type { FieldErrors, UseFormReturn } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';

import { formValuesToPayload } from '@/features/task-form/mappers';
import type { TaskFormValues } from '@/features/task-form/schema';
import type { TaskFormTabValue } from '@/hooks/useTaskForm';
import { useTaskMutations } from '@/hooks/useTaskMutations';

function getTaskFormTabWithFirstError(
  errors: FieldErrors<TaskFormValues>
): TaskFormTabValue | null {
  if (errors.title || errors.description || errors.status || errors.priority || errors.task_type) {
    return 'detalii';
  }
  if (errors.due_date || errors.assigned_to) {
    return 'detalii';
  }
  if (errors.related_customer_id || errors.related_car_id) {
    return 'legaturi';
  }
  return null;
}

/**
 * Submit pipeline: shape → mutation → navigation. On validation failure,
 * jumps to the tab holding the first invalid field and syncs the URL.
 */
export function useTaskFormSubmit({
  form,
  id,
  isEditMode,
  setIsSubmitting,
  setActiveTab,
  syncTabToUrl,
}: {
  form: UseFormReturn<TaskFormValues>;
  id: string | undefined;
  isEditMode: boolean;
  setIsSubmitting: (v: boolean) => void;
  setActiveTab: (tab: TaskFormTabValue) => void;
  syncTabToUrl: (tab: TaskFormTabValue) => void;
}) {
  const navigate = useNavigate();
  // Use the mutation hook directly — pulling them through useTasks({}) would
  // also trigger the full LIST query (and useOwnerIds) just to get
  // addTask/updateTask, wasted bandwidth on every form mount.
  const { addTask, updateTask } = useTaskMutations();

  const submitTask = useCallback(
    async (data: TaskFormValues) => {
      setIsSubmitting(true);
      try {
        const payload = formValuesToPayload(data);

        if (isEditMode && id) {
          await updateTask.mutateAsync({
            id,
            ...payload,
            assignee_ids: data.assigned_to,
          });
          navigate(`/sarcini/${id}`);
        } else {
          await addTask.mutateAsync({
            ...payload,
            assignee_ids: data.assigned_to,
          });
          navigate('/sarcini');
        }
      } finally {
        setIsSubmitting(false);
      }
    },
    [addTask, id, isEditMode, navigate, setIsSubmitting, updateTask]
  );

  const handleFormSubmit = useCallback(() => {
    form.handleSubmit(
      async (data) => {
        await submitTask(data);
      },
      (errors) => {
        const tab = getTaskFormTabWithFirstError(errors);
        if (tab) {
          setActiveTab(tab);
          syncTabToUrl(tab);
        }
      }
    )();
  }, [form, submitTask, setActiveTab, syncTabToUrl]);

  return { handleFormSubmit };
}
