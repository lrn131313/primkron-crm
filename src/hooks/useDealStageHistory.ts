import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';

export interface StageHistoryEntry {
  id: string;
  deal_id: string;
  stage: string;
  entered_at: string;
  exited_at: string | null;
  changed_by: string | null;
  note: string | null;
  dealership_id: string;
  created_at: string;
  profile: { full_name: string } | null;
}

export function useDealStageHistory(dealId: string | null) {
  return useQuery({
    // Disabled queries don't fetch but they DO occupy a cache slot keyed by
    // the queryKey. Using `dealId || ''` collapses every "no deal" mount
    // into the same slot. Use a sentinel that can never match a real UUID
    // so each disabled mount stays inert and isolated.
    queryKey: queryKeys.dealStageHistory(dealId || '__none__'),
    queryFn: async () => {
      if (!dealId) return [];

      const { data, error } = await supabase
        .from('deal_stage_history')
        .select('*, profile:profiles!deal_stage_history_changed_by_fkey(full_name)')
        .eq('deal_id', dealId)
        .order('entered_at', { ascending: false });

      if (error) throw error;
      return (data || []) as StageHistoryEntry[];
    },
    enabled: !!dealId,
    staleTime: 30_000,
  });
}
