import { useState } from 'react';
import { formatDistanceToNow } from 'date-fns';
import { ro } from 'date-fns/locale';
import {
  History,
  Plus,
  ArrowRight,
  UserCheck,
  CheckCircle2,
  Pencil,
  Paperclip,
  MessageSquare,
  ChevronDown,
  Trash2,
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { useTaskHistory, type TaskHistoryEntry } from '@/hooks/useTaskHistory';

const ACTION_CONFIG: Record<
  string,
  { icon: React.ElementType; color: string; bgColor: string }
> = {
  created: {
    icon: Plus,
    color: 'text-green-600 dark:text-green-400',
    bgColor: 'bg-green-100 dark:bg-green-900/40',
  },
  status_changed: {
    icon: ArrowRight,
    color: 'text-blue-600 dark:text-blue-400',
    bgColor: 'bg-blue-100 dark:bg-blue-900/40',
  },
  assigned: {
    icon: UserCheck,
    color: 'text-purple-600 dark:text-purple-400',
    bgColor: 'bg-purple-100 dark:bg-purple-900/40',
  },
  completed: {
    icon: CheckCircle2,
    color: 'text-green-600 dark:text-green-400',
    bgColor: 'bg-green-100 dark:bg-green-900/40',
  },
  updated: {
    icon: Pencil,
    color: 'text-gray-600 dark:text-gray-400',
    bgColor: 'bg-gray-100 dark:bg-gray-800',
  },
  deleted: {
    icon: Trash2,
    color: 'text-red-600 dark:text-red-400',
    bgColor: 'bg-red-100 dark:bg-red-900/40',
  },
  attachment_added: {
    icon: Paperclip,
    color: 'text-gray-600 dark:text-gray-400',
    bgColor: 'bg-gray-100 dark:bg-gray-800',
  },
  comment_added: {
    icon: MessageSquare,
    color: 'text-blue-600 dark:text-blue-400',
    bgColor: 'bg-blue-100 dark:bg-blue-900/40',
  },
};

const DEFAULT_VISIBLE = 5;

function getInitials(name: string): string {
  return name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

function HistoryEntry({ entry }: { entry: TaskHistoryEntry }) {
  const config = ACTION_CONFIG[entry.action] ?? ACTION_CONFIG.updated;
  const Icon = config.icon;
  const changerName = entry.changer?.full_name ?? 'Sistem';

  return (
    <div className="relative flex gap-3 pb-6 last:pb-0 group">
      {/* Connector line */}
      <div className="absolute left-[15px] top-8 bottom-0 w-px bg-border group-last:hidden" />

      {/* Icon dot */}
      <div
        className={cn(
          'relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full',
          config.bgColor
        )}
      >
        <Icon className={cn('h-4 w-4', config.color)} />
      </div>

      {/* Content */}
      <div className="flex-1 min-w-0 pt-0.5">
        <p className="text-sm text-foreground leading-snug">
          {entry.description ?? entry.action}
        </p>

        <div className="flex items-center gap-2 mt-1">
          <Avatar className="h-5 w-5">
            {entry.changer?.avatar_url && (
              <AvatarImage
                src={entry.changer.avatar_url}
                alt={changerName}
              />
            )}
            <AvatarFallback className="text-[10px]">
              {getInitials(changerName)}
            </AvatarFallback>
          </Avatar>
          <span className="text-xs text-muted-foreground truncate">
            {changerName}
          </span>
          <span className="text-xs text-muted-foreground">
            {formatDistanceToNow(new Date(entry.created_at), {
              addSuffix: true,
              locale: ro,
            })}
          </span>
        </div>
      </div>
    </div>
  );
}

function LoadingSkeleton() {
  return (
    <div className="space-y-4">
      {Array.from({ length: 3 }).map((_, i) => (
        <div key={i} className="flex gap-3">
          <Skeleton className="h-8 w-8 rounded-full shrink-0" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-3 w-1/3" />
          </div>
        </div>
      ))}
    </div>
  );
}

interface TaskHistoryProps {
  taskId: string;
}

export default function TaskHistory({ taskId }: TaskHistoryProps) {
  const { history, isLoading } = useTaskHistory(taskId);
  const [expanded, setExpanded] = useState(false);

  const visibleEntries = expanded
    ? history
    : history.slice(0, DEFAULT_VISIBLE);
  const hasMore = history.length > DEFAULT_VISIBLE;

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center gap-2">
        <History className="h-4 w-4 text-muted-foreground" />
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Istoric
        </h3>
      </div>

      {/* Content */}
      <div className="rounded-md border bg-card p-4">
        {isLoading ? (
          <LoadingSkeleton />
        ) : history.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-4">
            Niciun eveniment în istoric.
          </p>
        ) : (
          <>
            <div>
              {visibleEntries.map((entry) => (
                <HistoryEntry key={entry.id} entry={entry} />
              ))}
            </div>

            {hasMore && (
              <Button
                variant="ghost"
                size="sm"
                className="w-full mt-2 text-muted-foreground"
                onClick={() => setExpanded(!expanded)}
              >
                <ChevronDown
                  className={cn(
                    'h-4 w-4 mr-1 transition-transform',
                    expanded && 'rotate-180'
                  )}
                />
                {expanded
                  ? 'Afișează mai puțin'
                  : `Afișează tot (${history.length})`}
              </Button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
