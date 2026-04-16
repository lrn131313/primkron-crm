import type { TaskFormValues } from '@/features/task-form/schema';

/**
 * Build the form values used when opening the Task form in create mode.
 * Honors URL search params for template pre-fill (tpl_*), an initial
 * assignee (the current profile), and an initial related customer.
 * Pure function — no side effects, no React access.
 */
export function emptyTaskFormValues(
  profileId: string | undefined,
  searchParams: URLSearchParams
): TaskFormValues {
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
