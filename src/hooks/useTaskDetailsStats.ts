import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import type { TaskNote } from '@/hooks/useTaskNotes';
import { supabase } from '@/integrations/supabase/client';

export interface UseTaskDetailsStatsInput {
  taskId: string | undefined;
  task: { due_date: string | null; status: string | null; completed_at: string | null } | null;
  taskNotes: TaskNote[];
  commentsCount: number;
}

export interface TaskDetailsStats {
  isOverdue: boolean;
  daysRemaining: number | null;
  notesCount: number;
  commentsCount: number;
  attachmentsCount: number;
}

export function useTaskDetailsStats(input: UseTaskDetailsStatsInput): TaskDetailsStats {
  const { taskId, task, taskNotes, commentsCount } = input;

  const isOverdue = useMemo(() => {
    if (!task?.due_date || ['completed', 'cancelled'].includes(task.status || '')) return false;
    const due = new Date(task.due_date);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    due.setHours(0, 0, 0, 0);
    return due < today;
  }, [task?.due_date, task?.status]);

  const daysRemaining = useMemo(() => {
    if (!task?.due_date) return null;
    if (['completed', 'cancelled'].includes(task.status || '')) return null;
    const due = new Date(task.due_date);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    due.setHours(0, 0, 0, 0);
    return Math.ceil((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  }, [task?.due_date, task?.status]);

  const { data: attachmentsCount = 0 } = useQuery({
    queryKey: ['task-attachments-count', taskId],
    queryFn: async () => {
      if (!taskId) return 0;
      const { count, error } = await supabase
        .from('task_attachments')
        .select('id', { count: 'exact', head: true })
        .eq('task_id', taskId);
      if (error) return 0;
      return count ?? 0;
    },
    enabled: !!taskId,
  });

  return {
    isOverdue,
    daysRemaining,
    notesCount: taskNotes.length,
    commentsCount,
    attachmentsCount,
  };
}
