import { Flame, TrendingUp } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/hooks/useAuth';
import { useAgentPerformance, useGamificationSettings } from '@/hooks/useGamification';
import { getPeriodBounds, type GamificationPeriod } from '@/lib/gamificationPeriod';

const TOP_METRICS = [
  { key: 'sales_count', label: 'Vanzari', color: 'bg-blue-500' },
  { key: 'revenue', label: 'Venit', color: 'bg-amber-500' },
  { key: 'deals_won', label: 'Deal-uri', color: 'bg-violet-500' },
] as const;

export function PerformanceWidget() {
  const { profile } = useAuth();
  const { data: settings } = useGamificationSettings();

  const period = (settings?.gamification_period as GamificationPeriod) ?? 'monthly';
  const bounds = getPeriodBounds(period);

  const { data, isLoading } = useAgentPerformance(
    profile?.id,
    bounds.start,
    bounds.end,
  );

  if (isLoading) {
    return (
      <Card className="rounded-md">
        <CardHeader className="pb-3">
          <Skeleton className="h-5 w-36" />
        </CardHeader>
        <CardContent className="space-y-3">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-full" />
        </CardContent>
      </Card>
    );
  }

  if (!data) return null;

  const streak = data.streak?.current ?? 0;

  return (
    <Card className="rounded-md">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base flex items-center gap-2">
            <TrendingUp className="h-4 w-4" />
            Performanta mea
          </CardTitle>
          {streak > 0 && (
            <span className="flex items-center gap-1 text-sm font-medium text-orange-500">
              <Flame className="h-4 w-4" />
              {streak}
            </span>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {TOP_METRICS.map(({ key, label, color }) => {
          const value = data.metrics[key] ?? 0;
          const target = data.targets?.[key];
          const pct = target && target > 0 ? Math.min(100, (value / target) * 100) : 0;

          return (
            <div key={key} className="space-y-1">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">{label}</span>
                <span className="font-medium">
                  {key === 'revenue' ? value.toLocaleString('ro-RO') : value}
                  {target ? ` / ${key === 'revenue' ? target.toLocaleString('ro-RO') : target}` : ''}
                </span>
              </div>
              {target ? (
                <Progress value={pct} className="h-1.5" />
              ) : (
                <div className="h-1.5 rounded-full bg-muted" />
              )}
            </div>
          );
        })}

        <Link
          to="/performanta"
          className="block text-sm text-primary hover:underline pt-1"
        >
          Vezi detalii
        </Link>
      </CardContent>
    </Card>
  );
}
