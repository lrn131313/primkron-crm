import { format, parseISO } from 'date-fns';
import { ro } from 'date-fns/locale';
import { Loader2, RotateCcw, TrendingUp } from 'lucide-react';
import { useMemo } from 'react';
import { Badge } from '@/components/ui/badge';
import type { StageHistoryEntry } from '@/hooks/useDealStageHistory';
import { PIPELINE_STAGES } from '@/hooks/usePipeline';
import { isRegression } from '@/lib/stagnation';
import { cn } from '@/lib/utils';

const STAGE_DOT_COLORS: Record<string, string> = {
  slate: 'bg-slate-500',
  blue: 'bg-blue-500',
  cyan: 'bg-cyan-500',
  yellow: 'bg-yellow-500',
  amber: 'bg-amber-500',
  green: 'bg-green-500',
  red: 'bg-red-500',
};

function getStageColor(stage: string): string {
  const stageInfo = PIPELINE_STAGES.find((s) => s.value === stage);
  return STAGE_DOT_COLORS[stageInfo?.color || 'slate'] || 'bg-slate-500';
}

function getStageLabel(stage: string): string {
  return PIPELINE_STAGES.find((s) => s.value === stage)?.label || stage;
}

function formatDuration(enteredAt: string, exitedAt: string | null, nowMs: number): string {
  const start = new Date(enteredAt).getTime();
  const end = exitedAt ? new Date(exitedAt).getTime() : nowMs;
  const diffMs = end - start;
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
  if (diffHours < 24) return `${diffHours} ore`;
  const diffDays = Math.floor(diffHours / 24);
  return diffDays === 1 ? '1 zi' : `${diffDays} zile`;
}

interface DealStageTimelineProps {
  entries: StageHistoryEntry[];
  isLoading: boolean;
}

export function DealStageTimeline({ entries, isLoading }: DealStageTimelineProps) {
  // Freeze "now" per render so duration text doesn't tick on every re-render
  // (which would cache-bust memos and visibly flicker the active entry).
  const nowMs = useMemo(() => Date.now(), [entries]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (entries.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
        <TrendingUp className="h-8 w-8 mb-2 opacity-50" />
        <p className="text-sm">Niciun istoric de etape înregistrat.</p>
      </div>
    );
  }

  return (
    <div className="space-y-0">
      {entries.map((entry, index) => {
        const isLast = index === entries.length - 1;
        const isCurrent = index === 0 && !entry.exited_at;
        const prevEntry = index < entries.length - 1 ? entries[index + 1] : null;
        const regression = prevEntry ? isRegression(prevEntry.stage, entry.stage) : false;
        const dotColor = getStageColor(entry.stage);

        return (
          <div key={entry.id} className="flex gap-3">
            {/* Timeline line + dot */}
            <div className="flex flex-col items-center w-5 shrink-0">
              <div
                className={cn(
                  'w-3 h-3 rounded-full shrink-0 mt-1',
                  dotColor,
                  isCurrent && 'ring-2 ring-offset-2 ring-offset-background ring-primary'
                )}
              />
              {!isLast && <div className="w-0.5 flex-1 bg-border min-h-[40px]" />}
            </div>

            {/* Content */}
            <div className={cn('pb-6', isLast && 'pb-0')}>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-medium text-sm">{getStageLabel(entry.stage)}</span>
                <span className="text-xs text-muted-foreground">
                  {formatDuration(entry.entered_at, entry.exited_at, nowMs)}
                  {isCurrent && ' (acum)'}
                </span>
                {regression && (
                  <Badge
                    variant="outline"
                    className="text-[10px] border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-400 gap-0.5"
                  >
                    <RotateCcw className="h-2.5 w-2.5" />
                    Revenire
                  </Badge>
                )}
              </div>
              <div className="text-xs text-muted-foreground mt-0.5">
                {entry.profile?.full_name ? `Mutat de ${entry.profile.full_name}` : 'Sistem'}
                {' · '}
                {format(parseISO(entry.entered_at), 'dd MMM yyyy, HH:mm', { locale: ro })}
              </div>
              {entry.note && (
                <p className="text-xs text-muted-foreground mt-1 italic">„{entry.note}"</p>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
