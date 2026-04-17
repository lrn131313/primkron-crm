import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';

export interface TaskHistoryEntry {
  id: string;
  task_id: string;
  dealership_id: string;
  changed_by: string | null;
  action: string;
  field_name: string | null;
  old_value: string | null;
  new_value: string | null;
  description: string | null;
  created_at: string;
  changer?: {
    id: string;
    full_name: string;
    avatar_url: string | null;
  } | null;
}

export function useTaskHistory(taskId: string | null) {
  const { data: history = [], isLoading } = useQuery({
    queryKey: queryKeys.taskHistory(taskId ?? undefined),
    queryFn: async ({ signal }) => {
      if (!taskId) return [];
      const { data, error } = await supabase
        .from('task_history')
        .select('*, changer:profiles!task_history_changed_by_fkey(id, full_name, avatar_url)')
        .eq('task_id', taskId)
        .abortSignal(signal)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data as TaskHistoryEntry[];
    },
    enabled: !!taskId,
  });

  return { history, isLoading };
}
