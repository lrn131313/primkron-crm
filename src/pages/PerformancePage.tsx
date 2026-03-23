import { useState } from 'react';
import { AlertCircle, ChevronDown, Flame } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';

import AchievementsGrid from '@/components/performance/AchievementsGrid';
import LeaderboardTable from '@/components/performance/LeaderboardTable';
import TargetCards from '@/components/performance/TargetCards';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/hooks/useAuth';
import { useAgentPerformance, useGamificationSettings } from '@/hooks/useGamification';
import { useTeamMembers } from '@/hooks/useTeamMembers';
import { supabase } from '@/integrations/supabase/client';
import { getPeriodBounds, type GamificationPeriod } from '@/lib/gamificationPeriod';
import { queryKeys } from '@/lib/queryKeys';

function PerformancePage() {
  const { profile, role } = useAuth();
  const isOwner = role === 'owner';

  const { members } = useTeamMembers();
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [popoverOpen, setPopoverOpen] = useState(false);

  // Derive state
  const allIds = members.map((m) => m.id);
  const isAll = selectedIds.size === 0 || selectedIds.size === allIds.length;
  const isSingle = selectedIds.size === 1;
  const singleAgentId = isSingle ? [...selectedIds][0] : undefined;
  // For RPC calls, use single agent or fallback to current user
  const agentId = singleAgentId ?? profile?.id;

  // Toggle helpers
  const toggleAgent = (id: string) => {
    setSelectedIds((prev) => {
      const wasAll = prev.size === 0 || prev.size === allIds.length;
      if (wasAll) {
        // Was "all" → user wants to deselect this one → select all except this
        return new Set(allIds.filter((aid) => aid !== id));
      }
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
        // If none left, means "all" again
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const toggleAll = () => {
    if (isAll) {
      // Deselect all — but since empty = all, select just the first
      if (allIds.length > 0) setSelectedIds(new Set([allIds[0]]));
    } else {
      setSelectedIds(new Set());
    }
  };

  // Label for trigger button
  const triggerLabel = isAll
    ? 'Toti agentii'
    : isSingle
      ? (members.find((m) => m.id === singleAgentId)?.full_name ?? 'Agent')
      : `${selectedIds.size} agenti selectati`;

  // 1. Get gamification settings (period type)
  const {
    data: settings,
    isLoading: settingsLoading,
    error: settingsError,
    refetch: refetchSettings,
  } = useGamificationSettings();

  const period = (settings?.gamification_period as GamificationPeriod) ?? 'monthly';
  const { start, end, label: periodLabel } = getPeriodBounds(period);

  // 2. Get agent performance (only when single agent selected)
  const {
    data: performance,
    isLoading: performanceLoading,
    error: performanceError,
    refetch: refetchPerformance,
  } = useAgentPerformance(isSingle || !isOwner ? agentId : undefined, start, end);

  // 3. Get unlocked achievements (only when single agent)
  const {
    data: unlockedCodes = [],
    isLoading: achievementsLoading,
    error: achievementsError,
    refetch: refetchAchievements,
  } = useQuery({
    queryKey: queryKeys.agentAchievements(agentId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('agent_achievements' as string)
        .select('achievement_code')
        .eq('agent_id', agentId!);
      if (error) throw error;
      return (data as Array<{ achievement_code: string }>).map((r) => r.achievement_code);
    },
    enabled: !!agentId && (isSingle || !isOwner),
  });

  const showPerAgent = isSingle || !isOwner;
  const isLoading =
    settingsLoading || (showPerAgent && (performanceLoading || achievementsLoading));
  const error = settingsError || (showPerAgent && (performanceError || achievementsError));

  const handleRetry = () => {
    refetchSettings();
    refetchPerformance();
    refetchAchievements();
  };

  if (isLoading) {
    return (
      <div className="space-y-6 p-6">
        <div className="flex items-center justify-between">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-6 w-32" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-32 rounded-md" />
          ))}
        </div>
        <Skeleton className="h-64 rounded-md" />
        <Skeleton className="h-48 rounded-md" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 p-12">
        <Alert variant="destructive" className="max-w-md rounded-md">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            Eroare la incarcarea datelor de performanta. Incearca din nou.
          </AlertDescription>
        </Alert>
        <Button variant="outline" onClick={handleRetry} className="rounded-md">
          Reincearca
        </Button>
      </div>
    );
  }

  const streak = performance?.streak?.current ?? 0;

  const title = !isOwner
    ? 'Performanta mea'
    : isSingle
      ? 'Performanta agent'
      : 'Performanta echipa';

  return (
    <div className="space-y-4 md:space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold">{title}</h1>
          <p className="text-sm text-muted-foreground">Urmărește performanța echipei.</p>
        </div>
        <div className="flex items-center gap-2">
          {showPerAgent && streak > 0 && (
            <Badge variant="secondary" className="gap-1 rounded-md">
              <Flame className="h-3.5 w-3.5 text-orange-500" />
              {streak} zile
            </Badge>
          )}
          <span className="text-sm text-muted-foreground capitalize">{periodLabel}</span>
          {isOwner && members.length > 0 && (
            <Popover open={popoverOpen} onOpenChange={setPopoverOpen}>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  className="w-[200px] justify-between rounded-md font-normal text-xs h-8"
                >
                  <span className="truncate">{triggerLabel}</span>
                  <ChevronDown className="ml-1.5 h-3.5 w-3.5 shrink-0 opacity-50" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[200px] p-2 rounded-md" align="end">
                <div className="space-y-1">
                  {/* Select All */}
                  <label
                    htmlFor="agent-all"
                    className="flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-accent cursor-pointer"
                  >
                    <Checkbox id="agent-all" checked={isAll} onCheckedChange={toggleAll} />
                    <span className="text-sm font-medium">Toți agenții</span>
                  </label>
                  <div className="h-px bg-border my-1" />
                  {/* Individual agents */}
                  {members.map((m) => (
                    <label
                      key={m.id}
                      htmlFor={`agent-${m.id}`}
                      className="flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-accent cursor-pointer"
                    >
                      <Checkbox
                        id={`agent-${m.id}`}
                        checked={isAll || selectedIds.has(m.id)}
                        onCheckedChange={() => toggleAgent(m.id)}
                      />
                      <span className="text-sm">{m.full_name}</span>
                    </label>
                  ))}
                </div>
              </PopoverContent>
            </Popover>
          )}
        </div>
      </div>

      {/* Target Cards (only for single agent view) */}
      {showPerAgent && performance && (
        <TargetCards metrics={performance.metrics} targets={performance.targets} />
      )}

      {/* Leaderboard */}
      <LeaderboardTable periodStart={start} periodEnd={end} />

      {/* Achievements (only for single agent view) */}
      {showPerAgent && <AchievementsGrid unlockedCodes={unlockedCodes} />}
    </div>
  );
}

export default PerformancePage;
