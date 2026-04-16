import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { type FieldErrors, useForm } from 'react-hook-form';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { type TaskFormValues, taskFormSchema } from '@/features/task-form/schema';
import { useAuth } from '@/hooks/useAuth';
import { normalizeTaskStatus, useTasks } from '@/hooks/useTasks';
import { supabase } from '@/integrations/supabase/client';

export const TASK_FORM_TABS = ['detalii', 'legaturi', 'recurenta'] as const;
export type TaskFormTabValue = (typeof TASK_FORM_TABS)[number];

export const TASK_FORM_STEPS = [
  { value: 'detalii', label: 'Detalii', sublabel: 'și asignare' },
  { value: 'legaturi', label: 'Legături', sublabel: 'client și mașină' },
  { value: 'recurenta', label: 'Recurență', sublabel: 'opțional' },
] as const;

type TaskFormTask = {
  id: string;
  title: string;
  description: string | null;
  status: string | null;
  priority: string | null;
  task_type: string | null;
  due_date: string | null;
  assigned_to: string | null;
  related_customer_id: string | null;
  related_car_id: string | null;
  recurrence_type: string | null;
  recurrence_interval: number | null;
  recurrence_end_date: string | null;
  task_assignees: { user_id: string }[];
  customer: {
    id: string;
    first_name: string | null;
    last_name: string | null;
    company_name: string | null;
    customer_type: string;
  } | null;
  car: {
    id: string;
    make: string;
    model: string;
    year: number | null;
    stock_number: string | null;
  } | null;
};

function isTaskFormTab(value: string | null): value is TaskFormTabValue {
  return !!value && (TASK_FORM_TABS as readonly string[]).includes(value);
}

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
  if (errors.recurrence_type || errors.recurrence_interval || errors.recurrence_end_date) {
    return 'recurenta';
  }
  return null;
}

function buildDefaultValues(
  profileId: string | undefined,
  searchParams: URLSearchParams,
  task: TaskFormTask | null
): TaskFormValues {
  if (task) {
    return {
      title: task.title ?? '',
      description: task.description ?? '',
      status: normalizeTaskStatus(task.status),
      priority: (task.priority || 'medium') as TaskFormValues['priority'],
      task_type: (task.task_type || 'other') as TaskFormValues['task_type'],
      due_date: task.due_date ? new Date(task.due_date) : null,
      assigned_to:
        task.task_assignees?.length > 0
          ? task.task_assignees.map((a) => a.user_id)
          : task.assigned_to
            ? [task.assigned_to]
            : [],
      related_customer_id: task.related_customer_id || null,
      related_car_id: task.related_car_id || null,
      recurrence_type: (task.recurrence_type || 'none') as TaskFormValues['recurrence_type'],
      recurrence_interval: task.recurrence_interval || 1,
      recurrence_end_date: task.recurrence_end_date ? new Date(task.recurrence_end_date) : null,
    };
  }

  const tplInterval = Number(searchParams.get('tpl_interval'));
  return {
    title: searchParams.get('tpl_title') || '',
    description: searchParams.get('tpl_desc') || '',
    status: 'pending',
    priority: (searchParams.get('tpl_priority') || 'medium') as TaskFormValues['priority'],
    task_type: (searchParams.get('tpl_type') || 'other') as TaskFormValues['task_type'],
    due_date: null,
    assigned_to: profileId ? [profileId] : [],
    related_customer_id: searchParams.get('customer') || null,
    related_car_id: null,
    recurrence_type: (searchParams.get('tpl_rec') || 'none') as TaskFormValues['recurrence_type'],
    recurrence_interval: Number.isFinite(tplInterval) && tplInterval > 0 ? tplInterval : 1,
    recurrence_end_date: null,
  };
}

export function useTaskForm() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { profile } = useAuth();
  const { addTask, updateTask } = useTasks({});

  const isEditMode = !!id;
  const defaultTab = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState<TaskFormTabValue>(
    isTaskFormTab(defaultTab) ? defaultTab : 'detalii'
  );
  const [showCloseConfirm, setShowCloseConfirm] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const {
    data: task,
    isLoading: isTaskLoading,
    error: taskError,
  } = useQuery<TaskFormTask | null, Error>({
    queryKey: ['task-form', id],
    enabled: isEditMode,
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
    staleTime: 0,
  });

  const form = useForm<TaskFormValues>({
    resolver: zodResolver(taskFormSchema),
    defaultValues: buildDefaultValues(profile?.id, searchParams, null),
  });

  const searchSignature = [
    searchParams.get('tpl_title') || '',
    searchParams.get('tpl_desc') || '',
    searchParams.get('tpl_type') || '',
    searchParams.get('tpl_priority') || '',
    searchParams.get('tpl_rec') || '',
    searchParams.get('tpl_interval') || '',
    searchParams.get('customer') || '',
  ].join('|');

  const hydratedRef = useRef(false);
  const taskIdRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    // Edit mode: wait for task data
    if (isEditMode && !task) return;

    // Guard: if already hydrated for the same entity, skip
    const currentId = isEditMode ? id : 'new';
    if (hydratedRef.current && currentId === taskIdRef.current) return;

    hydratedRef.current = true;
    taskIdRef.current = currentId;

    form.reset(buildDefaultValues(profile?.id, searchParams, task ?? null));
  }, [form, id, isEditMode, profile?.id, searchSignature, task]);

  const syncTabToUrl = useCallback(
    (tab: TaskFormTabValue) => {
      setSearchParams(
        (prev) => {
          prev.set('tab', tab);
          return prev;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  useEffect(() => {
    if (!isTaskFormTab(defaultTab)) {
      syncTabToUrl(activeTab);
    } else if (defaultTab !== activeTab) {
      setActiveTab(defaultTab);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (form.formState.isDirty) {
        event.preventDefault();
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [form.formState.isDirty]);

  const handleCloseAttempt = useCallback(() => {
    if (form.formState.isDirty) {
      setShowCloseConfirm(true);
      return;
    }
    navigate(isEditMode && id ? `/sarcini/${id}` : '/sarcini');
  }, [form.formState.isDirty, id, isEditMode, navigate]);

  const confirmClose = useCallback(() => {
    setShowCloseConfirm(false);
    form.reset();
    navigate(isEditMode && id ? `/sarcini/${id}` : '/sarcini');
  }, [form, id, isEditMode, navigate]);

  const handleTabChange = useCallback(
    (tab: string) => {
      if (!isTaskFormTab(tab)) return;
      setActiveTab(tab);
      syncTabToUrl(tab);
    },
    [syncTabToUrl]
  );

  const goToNextTab = useCallback(() => {
    const index = TASK_FORM_TABS.indexOf(activeTab);
    if (index < TASK_FORM_TABS.length - 1) {
      const next = TASK_FORM_TABS[index + 1];
      setActiveTab(next);
      syncTabToUrl(next);
    }
  }, [activeTab, syncTabToUrl]);

  const goToPrevTab = useCallback(() => {
    const index = TASK_FORM_TABS.indexOf(activeTab);
    if (index > 0) {
      const prev = TASK_FORM_TABS[index - 1];
      setActiveTab(prev);
      syncTabToUrl(prev);
    }
  }, [activeTab, syncTabToUrl]);

  const submitTask = useCallback(
    async (data: TaskFormValues) => {
      setIsSubmitting(true);
      try {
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

        if (isEditMode && id) {
          await updateTask.mutateAsync({
            id,
            ...baseTaskData,
            assignee_ids: data.assigned_to,
          });
          navigate(`/sarcini/${id}`);
        } else {
          await addTask.mutateAsync({
            ...baseTaskData,
            assignee_ids: data.assigned_to,
          });
          navigate('/sarcini');
        }
      } finally {
        setIsSubmitting(false);
      }
    },
    [addTask, id, isEditMode, navigate, updateTask]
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
  }, [form, submitTask, syncTabToUrl]);

  return {
    activeTab,
    confirmClose,
    form,
    handleCloseAttempt,
    handleFormSubmit,
    handleTabChange,
    goToNextTab,
    goToPrevTab,
    isEditMode,
    isSubmitting,
    isTaskLoading,
    showCloseConfirm,
    setShowCloseConfirm,
    task,
    taskError,
  };
}
