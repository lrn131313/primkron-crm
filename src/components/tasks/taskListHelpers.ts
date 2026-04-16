import { format, isPast, isToday, isTomorrow } from 'date-fns';
import { ro } from 'date-fns/locale';
import {
  formatAssigneeNames,
  normalizeTaskStatus,
  TASK_TYPES,
  type TaskWithRelations,
} from '@/hooks/useTasks';

export const taskStatusTriggerClass = (status: string | null) => {
  switch (normalizeTaskStatus(status)) {
    case 'completed':
      return 'bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800';
    case 'cancelled':
      return 'bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800';
    default:
      return 'bg-muted text-muted-foreground border-muted';
  }
};

export const formatDueDate = (dueDate: string | null) => {
  if (!dueDate) return { text: '—', isOverdue: false, className: '' };

  const date = new Date(dueDate);
  const isOverdue = isPast(date) && !isToday(date);
  const hasTime = dueDate.includes('T');

  let text: string;
  if (isToday(date)) {
    text = hasTime ? `Azi, ${format(date, 'HH:mm')}` : 'Azi';
  } else if (isTomorrow(date)) {
    text = hasTime ? `Mâine, ${format(date, 'HH:mm')}` : 'Mâine';
  } else {
    text = hasTime
      ? format(date, 'd MMM, HH:mm', { locale: ro })
      : format(date, 'd MMM', { locale: ro });
  }

  return {
    text,
    isOverdue,
    className: isOverdue ? 'text-destructive font-medium' : '',
  };
};

export const getCustomerDisplayName = (customer: TaskWithRelations['customer']) => {
  if (!customer) return null;
  if (customer.customer_type === 'business') {
    return customer.company_name || '—';
  }
  return `${customer.first_name || ''} ${customer.last_name || ''}`.trim() || '—';
};

export const getTaskTypeLabel = (taskType: string | null) =>
  TASK_TYPES.find((type) => type.value === taskType)?.label || taskType || '—';

export const getAssigneeLabel = (task: TaskWithRelations) => {
  if (task.task_assignees?.length) {
    return formatAssigneeNames(task.task_assignees);
  }
  return task.assigned_profile?.full_name || '—';
};
