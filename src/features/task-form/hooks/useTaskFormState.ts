import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useParams, useSearchParams } from 'react-router-dom';

import {
  emptyTaskFormValues,
  type TaskFormTask,
  taskToFormValues,
} from '@/features/task-form/mappers';
import { type TaskFormValues, taskFormSchema } from '@/features/task-form/schema';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';

/**
 * Form-state hook: owns the RHF instance, the task query (EDIT mode),
 * the hydratedRef guard and the beforeunload protection. This is the
 * "data" slice of useTaskForm — no tabs, no submit logic.
 *
 * INV-22: hydrate once per entity. We guard on a searchSignature of
 * template params so user edits aren't wiped when tab-sync writes
 * `?tab=...` to the URL.
 */
export function useTaskFormState() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const { profile } = useAuth();

  const isEditMode = !!id;
  const [isSubmitting, setIsSubmitting] = useState(false);

  const {
    data: task,
    isLoading: isTaskLoading,
    error: taskError,
  } = useQuery<TaskFormTask | null, Error>({
    queryKey: ['task-form', id],
    enabled: isEditMode,
    staleTime: 0,
    queryFn: async () => {
      if (!id) return null;
      const { data, error } = await supabase
        .from('tasks')
        .select(
          `
          id,
          title,
          description,
          status,
          priority,
          task_type,
          due_date,
          assigned_to,
          related_customer_id,
          related_car_id,
          recurrence_type,
          recurrence_interval,
          recurrence_end_date,
          task_assignees(user_id),
          customer:customers(id, first_name, last_name, company_name, customer_type),
          car:cars(id, make, model, year, stock_number)
        `
        )
        .eq('id', id)
        .single();

      if (error) throw error;
      return data as TaskFormTask;
    },
  });

  const form = useForm<TaskFormValues>({
    resolver: zodResolver(taskFormSchema),
    defaultValues: emptyTaskFormValues(profile?.id, searchParams),
  });

  // Template params signature — invalidates hydration only when template fields change
  const searchSignature = [
    searchParams.get('tpl_title') || '',
    searchParams.get('tpl_desc') || '',
    searchParams.get('tpl_type') || '',
    searchParams.get('tpl_priority') || '',
    searchParams.get('tpl_rec') || '',
    searchParams.get('tpl_interval') || '',
    searchParams.get('customer') || '',
  ].join('|');

  // INV-22: hydrate once per entity. Don't re-fire on every searchParams
  // tick (tab sync writes `?tab=...`), which would blow away user edits.
  const hydratedRef = useRef(false);
  const taskIdRef = useRef<string | undefined>(undefined);
  const templateSigRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    // Edit mode: wait for task data
    if (isEditMode && !task) return;

    const currentId = isEditMode ? id : 'new';
    const templateChanged = templateSigRef.current !== searchSignature;

    if (hydratedRef.current && currentId === taskIdRef.current && !templateChanged) {
      return;
    }

    hydratedRef.current = true;
    taskIdRef.current = currentId;
    templateSigRef.current = searchSignature;

    const values = task ? taskToFormValues(task) : emptyTaskFormValues(profile?.id, searchParams);
    form.reset(values);
  }, [form, id, isEditMode, profile?.id, searchSignature, task, searchParams]);

  // Warn on unload if form is dirty
  useEffect(() => {
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (form.formState.isDirty) {
        event.preventDefault();
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [form.formState.isDirty]);

  return {
    form,
    task: task ?? null,
    isEditMode,
    id,
    isTaskLoading,
    taskError,
    isSubmitting,
    setIsSubmitting,
  };
}
