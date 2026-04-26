import { TrendingUp } from 'lucide-react';
import { DealStageTimeline } from '@/components/pipeline/DealStageTimeline';
import type { StageHistoryEntry } from '@/hooks/useDealStageHistory';

interface DealJourneyTabProps {
  entries: StageHistoryEntry[];
  isLoading: boolean;
}

export function DealJourneyTab({ entries, isLoading }: DealJourneyTabProps) {
  return (
    <div className="rounded-xl border border-border bg-card p-5 space-y-4">
      <div className="flex items-center justify-between mb-4 h-8">
        <div className="flex items-center gap-2">
          <TrendingUp className="h-4 w-4 text-primary" />
          <h3 className="text-sm font-semibold">Parcursul lead-ului</h3>
        </div>
      </div>
      <DealStageTimeline entries={entries} isLoading={isLoading} />
    </div>
  );
}
