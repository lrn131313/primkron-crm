import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from './useAuth';
import { queryKeys } from '@/lib/queryKeys';

export interface TaskDependency {
  id: string;
  task_id: string;
  depends_on_id: string;
  dealership_id: string;
  created_at: string;
  depends_on?: {
    id: string;
    title: string;
    status: string;
    priority: string;
  } | null;
  dependent_task?: {
    id: string;
    title: string;
    status: string;
    priority: string;
  } | null;
}

export function useTaskDependencies(taskId: string | null) {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  // Tasks that THIS task depends on (blockers)
  const { data: blockedBy = [], isLoading: loadingBlockedBy } = useQuery({
    queryKey: ['task-deps-blocked-by', taskId],
    queryFn: async () => {
      if (!taskId) return [];
      const { data, error } = await supabase
        .from('task_dependencies')
        .select(
          '*, depends_on:tasks!task_dependencies_depends_on_id_fkey(id, title, status, priority)'
        )
        .eq('task_id', taskId);
      if (error) throw error;
      return data as TaskDependency[];
    },
    enabled: !!taskId,
  });

  // Tasks that depend on THIS task (blocks)
  const { data: blocks = [], isLoading: loadingBlocks } = useQuery({
    queryKey: ['task-deps-blocks', taskId],
    queryFn: async () => {
      if (!taskId) return [];
      const { data, error } = await supabase
        .from('task_dependencies')
        .select(
          '*, dependent_task:tasks!task_dependencies_task_id_fkey(id, title, status, priority)'
        )
        .eq('depends_on_id', taskId);
      if (error) throw error;
      return data as TaskDependency[];
    },
    enabled: !!taskId,
  });

  const addDependency = useMutation({
    mutationFn: async (dependsOnId: string) => {
      if (!profile?.dealership_id || !taskId) throw new Error('Date invalide');
      const { data, error } = await supabase
        .from('task_dependencies')
        .insert({
          task_id: taskId,
          depends_on_id: dependsOnId,
          dealership_id: profile.dealership_id,
        })
        .select()
        .single();
      if (error) {
        if (error.message?.includes('circulară'))
          throw new Error('Dependență circulară detectată!');
        throw error;
      }
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['task-deps-blocked-by', taskId] });
      queryClient.invalidateQueries({ queryKey: queryKeys.taskDepsBlocks() });
    },
    onError: (error: any) => {
      toast.error(error.message || 'Nu s-a putut adăuga dependența.');
    },
  });

  const removeDependency = useMutation({
    mutationFn: async (dependencyId: string) => {
      const { error } = await supabase.from('task_dependencies').delete().eq('id', dependencyId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['task-deps-blocked-by', taskId] });
      queryClient.invalidateQueries({ queryKey: queryKeys.taskDepsBlocks() });
    },
    onError: () => {
      toast.error('Nu s-a putut șterge dependența.');
    },
  });

  const isBlocked = blockedBy.some(
    (dep) => dep.depends_on && dep.depends_on.status !== 'completed'
  );

  return {
    blockedBy,
    blocks,
    isBlocked,
    isLoading: loadingBlockedBy || loadingBlocks,
    addDependency,
    removeDependency,
  };
}
