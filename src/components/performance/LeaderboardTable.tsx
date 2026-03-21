import { useState } from 'react';
import { Crown, Medal } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Skeleton } from '@/components/ui/skeleton';
import { useLeaderboard, type LeaderboardEntry } from '@/hooks/useGamification';
import { cn } from '@/lib/utils';

interface LeaderboardTableProps {
  periodStart: string;
  periodEnd: string;
}

const METRIC_TABS = [
  { key: 'sales_count', label: 'Vânzări' },
  { key: 'revenue', label: 'Venit' },
  { key: 'deals_won', label: 'Deal-uri' },
  { key: 'test_drives_completed', label: 'Test Drives' },
  { key: 'new_customers', label: 'Clienți' },
  { key: 'task_completion_rate', label: 'Tasks' },
] as const;

type MetricKey = (typeof METRIC_TABS)[number]['key'];

function formatValue(metric: MetricKey, value: number): string {
  if (metric === 'revenue') {
    return value.toLocaleString('ro-RO') + ' RON';
  }
  if (metric === 'task_completion_rate') {
    return value.toFixed(0) + '%';
  }
  return value.toString();
}

function RankBadge({ rank }: { rank: number }) {
  if (rank === 1) {
    return <Crown className="h-5 w-5 text-yellow-500" />;
  }
  if (rank === 2) {
    return <Medal className="h-5 w-5 text-slate-400" />;
  }
  if (rank === 3) {
    return <Medal className="h-5 w-5 text-amber-600" />;
  }
  return <span className="text-sm font-medium text-muted-foreground w-5 text-center">{rank}</span>;
}

function getInitials(name: string): string {
  return name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

function TargetPercent({ value, target }: { value: number; target: number | null }) {
  if (!target || target === 0) {
    return <span className="text-sm text-muted-foreground">—</span>;
  }
  const percent = Math.round((value / target) * 100);
  const color =
    percent >= 100
      ? 'text-green-600'
      : percent >= 75
        ? 'text-yellow-600'
        : 'text-red-500';
  return <span className={cn('text-sm font-medium', color)}>{percent}%</span>;
}

function LeaderboardRow({ entry, metric }: { entry: LeaderboardEntry; metric: MetricKey }) {
  return (
    <tr
      className={cn(
        'border-b last:border-0 transition-colors',
        entry.is_current && 'bg-accent',
      )}
    >
      <td className="py-3 pl-4 pr-2 w-10">
        <div className="flex items-center justify-center">
          <RankBadge rank={entry.rank} />
        </div>
      </td>
      <td className="py-3 px-2">
        <div className="flex items-center gap-2">
          <Avatar className="h-8 w-8">
            <AvatarImage src={entry.avatar_url ?? undefined} alt={entry.full_name} />
            <AvatarFallback className="text-xs">{getInitials(entry.full_name)}</AvatarFallback>
          </Avatar>
          <span className={cn('text-sm', entry.is_current && 'font-semibold')}>
            {entry.full_name}
          </span>
        </div>
      </td>
      <td className="py-3 px-2 text-right">
        <span className="text-sm font-medium">{formatValue(metric, entry.metric_value)}</span>
      </td>
      <td className="py-3 pl-2 pr-4 text-right">
        <TargetPercent value={entry.metric_value} target={entry.target_value} />
      </td>
    </tr>
  );
}

function LoadingSkeleton() {
  return (
    <div className="space-y-3 px-4 py-2">
      {Array.from({ length: 5 }).map((_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: static skeleton rows
        <div key={i} className="flex items-center gap-3">
          <Skeleton className="h-5 w-5 rounded-full" />
          <Skeleton className="h-8 w-8 rounded-full" />
          <Skeleton className="h-4 flex-1" />
          <Skeleton className="h-4 w-16" />
          <Skeleton className="h-4 w-10" />
        </div>
      ))}
    </div>
  );
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
      <Medal className="h-10 w-10 mb-3 opacity-30" />
      <p className="text-sm">Niciun rezultat pentru această perioadă</p>
    </div>
  );
}

export default function LeaderboardTable({ periodStart, periodEnd }: LeaderboardTableProps) {
  const [activeMetric, setActiveMetric] = useState<MetricKey>('sales_count');
  const { data: entries = [], isLoading } = useLeaderboard(activeMetric, periodStart, periodEnd);

  return (
    <Card className="rounded-md">
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Clasament</CardTitle>
        {/* Metric tabs */}
        <div className="flex flex-wrap gap-1 mt-2">
          {METRIC_TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveMetric(tab.key)}
              className={cn(
                'px-3 py-1 text-xs font-medium rounded-md border transition-colors',
                activeMetric === tab.key
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-background text-muted-foreground border-input hover:bg-accent hover:text-accent-foreground',
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </CardHeader>
      <CardContent className="p-0">
        {isLoading ? (
          <LoadingSkeleton />
        ) : entries.length === 0 ? (
          <EmptyState />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b text-xs text-muted-foreground">
                  <th className="py-2 pl-4 pr-2 w-10 text-center font-medium">#</th>
                  <th className="py-2 px-2 text-left font-medium">Agent</th>
                  <th className="py-2 px-2 text-right font-medium">Valoare</th>
                  <th className="py-2 pl-2 pr-4 text-right font-medium">Target %</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((entry) => (
                  <LeaderboardRow key={entry.agent_id} entry={entry} metric={activeMetric} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
