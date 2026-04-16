import type { TaskFormValues } from '@/features/task-form/schema';
import { normalizeTaskStatus } from '@/hooks/useTasks';

/**
 * Shape of the task row loaded by the Task form's edit-mode query.
 * Mirrors the Supabase select used in `useTaskForm`, including the
 * joined `task_assignees`, `customer`, and `car` relations.
 */
export interface TaskFormTask {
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
}

/**
 * Project a task row from the database onto the shape the form's RHF
 * state expects. Normalizes the legacy `assigned_to` column into the
 * multi-assignee array when `task_assignees` is empty. Pure — no side
 * effects, no React access.
 */
export function taskToFormValues(task: TaskFormTask): TaskFormValues {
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
