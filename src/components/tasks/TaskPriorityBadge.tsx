import { ArrowDown, ArrowUp } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { TASK_PRIORITIES } from '@/hooks/useTasks';
import { cn } from '@/lib/utils';

const colorClasses: Record<string, string> = {
  gray: 'bg-muted text-muted-foreground border-muted',
  yellow:
    'bg-yellow-100 text-yellow-700 border-yellow-200 dark:bg-yellow-950 dark:text-yellow-300 dark:border-yellow-800',
  orange:
    'bg-orange-100 text-orange-700 border-orange-200 dark:bg-orange-950 dark:text-orange-300 dark:border-orange-800',
};

const icons: Record<string, typeof ArrowUp | null> = {
  low: ArrowDown,
  medium: null,
  high: ArrowUp,
};

interface TaskPriorityBadgeProps {
  priority: string | null;
  className?: string;
  showIcon?: boolean;
}

export function TaskPriorityBadge({
  priority,
  className,
  showIcon = true,
}: TaskPriorityBadgeProps) {
  const priorityConfig = TASK_PRIORITIES.find((p) => p.value === priority);

  if (!priorityConfig) {
    return (
      <Badge variant="outline" className={className}>
        {priority || 'Necunoscut'}
      </Badge>
    );
  }

  const Icon = icons[priorityConfig.value] ?? null;
  const colorClass = colorClasses[priorityConfig.color] ?? colorClasses.gray;

  return (
    <Badge
      variant="outline"
      className={cn('gap-1 rounded-md w-fit px-2 py-0.5 text-xs', colorClass, className)}
    >
      {showIcon && Icon && <Icon className="h-3 w-3" aria-hidden="true" />}
      {priorityConfig.label}
    </Badge>
  );
}
