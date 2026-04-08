import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';
import { useAuth } from '@/hooks/useAuth';

export function useGamificationSettings() {
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;

  return useQuery({
    queryKey: queryKeys.gamificationSettings(dealershipId),
    queryFn: async () => {
      if (!dealershipId) throw new Error('dealershipId is required');
      const { data, error } = await supabase
        .from('dealerships')
        .select('gamification_period, leaderboard_visible')
        .eq('id', dealershipId)
        .single();
      if (error) throw error;
      return data as { gamification_period: string; leaderboard_visible: boolean };
    },
    enabled: !!dealershipId,
  });
}

export function useCurrentTargets(periodStart?: string, periodEnd?: string) {
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;

  return useQuery({
    queryKey: queryKeys.currentTargets(dealershipId, periodStart),
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_current_targets' as string, {
        p_dealership_id: dealershipId,
        p_period_start: periodStart,
        p_period_end: periodEnd,
      });
      if (error) throw error;
      return (data as unknown as Record<string, number>) ?? {};
    },
    enabled: !!dealershipId && !!periodStart && !!periodEnd,
  });
}

export function useAllAgentTargets(periodStart?: string, periodEnd?: string) {
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;

  return useQuery({
    queryKey: ['all-agent-targets', dealershipId, periodStart],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('agent_targets' as string)
        .select('agent_id, metric, target_value')
        .eq('dealership_id', dealershipId!)
        .not('agent_id', 'is', null)
        .eq('period_start', periodStart!)
        .eq('period_end', periodEnd!);
      if (error) throw error;

      // Group by agent_id → { metric: target_value }
      const result: Record<string, Record<string, number>> = {};
      for (const row of (data as { agent_id: string; metric: string; target_value: number }[]) ??
        []) {
        if (!result[row.agent_id]) result[row.agent_id] = {};
        result[row.agent_id][row.metric] = row.target_value;
      }
      return result;
    },
    enabled: !!dealershipId && !!periodStart && !!periodEnd,
  });
}

export function useSaveObjectives() {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (params: {
      period: string;
      leaderboard_visible: boolean;
      targets: Array<{
        agent_id: string | null;
        metric: string;
        target_value: number;
        period_start: string;
        period_end: string;
      }>;
    }) => {
      const { error } = await supabase.rpc('save_gamification_objectives' as string, {
        p_dealership_id: profile?.dealership_id,
        p_period: params.period,
        p_leaderboard_visible: params.leaderboard_visible,
        p_targets: params.targets,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['agent-performance'] });
      queryClient.invalidateQueries({ queryKey: ['leaderboard'] });
      queryClient.invalidateQueries({ queryKey: ['gamification-settings'] });
      queryClient.invalidateQueries({ queryKey: ['current-targets'] });
    },
  });
}
