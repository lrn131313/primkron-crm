import type { TaskFormValues } from '@/features/task-form/schema';

/**
 * Project the form's RHF state onto the shared base payload used by
 * both `addTask` and `updateTask` mutations. Excludes `assigned_to`
 * because assignees are passed separately as `assignee_ids` alongside
 * this base object. Pure — no side effects, no React access.
 */
export function formValuesToPayload(data: TaskFormValues) {
  return {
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
    recurrence_end_date: data.recurrence_end_date ? data.recurrence_end_date.toISOString() : null,
  };
}
