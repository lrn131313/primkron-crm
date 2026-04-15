import { useMemo } from 'react';
import type { DealNote } from '@/hooks/useDealNotes';
import type { StageHistoryEntry } from '@/hooks/useDealStageHistory';
import type { PipelineDeal } from '@/hooks/usePipeline';
import type { TaskWithRelations } from '@/hooks/useTasks';

interface UseDealDetailsStatsInput {
  deal: PipelineDeal | null;
  notes: DealNote[];
  tasks: TaskWithRelations[];
  stageHistory: StageHistoryEntry[];
}

export function useDealDetailsStats({
  deal,
  notes,
  tasks,
  stageHistory,
}: UseDealDetailsStatsInput) {
  return useMemo(() => {
    const activeTasks = tasks.filter(
      (task) => task.status !== 'completed' && task.status !== 'cancelled'
    );

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const overdueTasksCount = activeTasks.filter((task) => {
      if (!task.due_date) return false;
      const dueDate = new Date(task.due_date);
      dueDate.setHours(0, 0, 0, 0);
      return dueDate < today;
    }).length;

    const isOpen = deal?.stage !== 'castigat' && deal?.stage !== 'pierdut';
    const followUpDate = deal?.follow_up_date ? new Date(deal.follow_up_date) : null;
    followUpDate?.setHours(0, 0, 0, 0);

    const daysInStage = (() => {
      const dateStr = deal?.stage_changed_at || deal?.created_at;
      if (!dateStr) return null;
      const changed = new Date(dateStr);
      if (Number.isNaN(changed.getTime())) return null;
      return Math.max(0, Math.floor((Date.now() - changed.getTime()) / 86_400_000));
    })();

    const expectedValue = deal?.expected_price ?? 0;
    const probability = deal?.probability_percentage ?? 0;

    return {
      activeTasks,
      overdueTasksCount,
      notesCount: notes.length,
      stageTransitionsCount: stageHistory.length,
      weightedValue: expectedValue * (probability / 100),
      daysInStage,
      isFollowUpOverdue: Boolean(isOpen && followUpDate && followUpDate < today),
    };
  }, [deal, notes, stageHistory, tasks]);
}
