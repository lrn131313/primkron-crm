import { Badge } from '@/components/ui/badge';
import { normalizeTaskStatus, TASK_STATUSES } from '@/hooks/useTasks';
import { cn } from '@/lib/utils';

interface TaskStatusBadgeProps {
  status: string | null;
  className?: string;
}

export function TaskStatusBadge({ status, className }: TaskStatusBadgeProps) {
  const normalizedStatus = status === 'overdue' ? normalizeTaskStatus(status) : status;
  const statusConfig = TASK_STATUSES.find((s) => s.value === normalizedStatus);

  if (!statusConfig) {
    return (
      <Badge variant="outline" className={className}>
        {status || 'Necunoscut'}
      </Badge>
    );
  }

  const colorClasses: Record<string, string> = {
    gray: 'bg-muted text-muted-foreground border-muted',
    blue: 'bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800',
    green:
      'bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800',
    red: 'bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800',
  };

  return (
    <Badge
      variant="outline"
      className={cn('rounded-md', colorClasses[statusConfig.color], className)}
    >
      {statusConfig.label}
    </Badge>
  );
}
