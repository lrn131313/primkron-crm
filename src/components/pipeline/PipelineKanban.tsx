import { useCallback, useEffect, useMemo, useState } from 'react';
import { useIsTabletOrSmaller } from '@/hooks/use-mobile';
import { PIPELINE_STAGES, type PipelineDeal } from '@/hooks/usePipeline';
import { useStagnationThresholds } from '@/hooks/useStagnationThresholds';
import { MobilePipelineView } from './MobilePipelineView';
import { PipelineColumn } from './PipelineColumn';

const SELECTED_STAGE_KEY = 'pipeline-mobile-selected-stage';
const KNOWN_STAGE_VALUES = new Set<string>(PIPELINE_STAGES.map((s) => s.value));

interface PipelineKanbanProps {
  deals: PipelineDeal[];
  onDealClick: (deal: PipelineDeal) => void;
  onEditDeal?: (deal: PipelineDeal) => void;
  onDeleteDeal?: (deal: PipelineDeal) => void;
  onUpdateStage: (dealId: string, stage: string) => void;
  onAddDeal: (stage: string) => void;
  /** F5: invoked on card hover/focus so the detail page is hot on click. */
  onPrefetch?: (dealId: string) => void;
}

export const PipelineKanban = ({
  deals,
  onDealClick,
  onEditDeal,
  onDeleteDeal,
  onUpdateStage,
  onAddDeal,
  onPrefetch,
}: PipelineKanbanProps) => {
  const isTabletOrSmaller = useIsTabletOrSmaller();
  const { thresholds: stagnationThresholds } = useStagnationThresholds();
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverStage, setDragOverStage] = useState<string | null>(null);
  const [selectedStage, setSelectedStage] = useState<string>(() => {
    const stored = typeof window === 'undefined' ? null : localStorage.getItem(SELECTED_STAGE_KEY);
    return stored && KNOWN_STAGE_VALUES.has(stored) ? stored : PIPELINE_STAGES[0].value;
  });

  useEffect(() => {
    localStorage.setItem(SELECTED_STAGE_KEY, selectedStage);
  }, [selectedStage]);

  // PRD: toate 7 coloanele sunt mereu vizibile
  const stages = PIPELINE_STAGES;

  const dealsByStage = useMemo(() => {
    const grouped: Record<string, PipelineDeal[]> = {};

    for (const stage of PIPELINE_STAGES) {
      grouped[stage.value] = [];
    }

    for (const deal of deals) {
      // Route unknown / legacy stage values (e.g. an old "qualified" rename
      // leftover) to the first column so they remain visible and editable
      // instead of disappearing entirely.
      const stage = deal.stage && grouped[deal.stage] ? deal.stage : PIPELINE_STAGES[0].value;
      grouped[stage].push(deal);
    }

    return grouped;
  }, [deals]);

  const handleDragStart = useCallback((e: React.DragEvent, dealId: string) => {
    setDraggingId(dealId);
    e.dataTransfer.setData('text/plain', dealId);
    e.dataTransfer.effectAllowed = 'move';
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  }, []);

  const handleDragEnter = useCallback((stage: string) => {
    setDragOverStage(stage);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    // Fix flickering: only clear if actually leaving the container
    if (!e.relatedTarget || !e.currentTarget.contains(e.relatedTarget as Node)) {
      setDragOverStage(null);
    }
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent, stage: string) => {
      e.preventDefault();
      const dealId = e.dataTransfer.getData('text/plain');

      if (dealId) {
        const currentDeal = deals.find((d) => d.id === dealId);
        if (currentDeal && currentDeal.stage !== stage) {
          onUpdateStage(dealId, stage);
        }
      }

      setDraggingId(null);
      setDragOverStage(null);
    },
    [deals, onUpdateStage]
  );

  const handleDragEnd = useCallback(() => {
    setDraggingId(null);
    setDragOverStage(null);
  }, []);

  // Mobile & Tablet view with dropdown
  if (isTabletOrSmaller) {
    return (
      <MobilePipelineView
        stages={stages}
        dealsByStage={dealsByStage}
        selectedStage={selectedStage}
        onStageChange={setSelectedStage}
        onDealClick={onDealClick}
        onEditDeal={onEditDeal}
        onDeleteDeal={onDeleteDeal}
        onDealStageChange={onUpdateStage}
        onAddDeal={onAddDeal}
        onPrefetch={onPrefetch}
      />
    );
  }

  return (
    <section
      aria-label="Pipeline Kanban"
      className="flex-1 overflow-auto min-h-0"
      onDragEnd={handleDragEnd}
    >
      <div className="flex gap-3 pb-4 overflow-x-auto h-full">
        {stages.map((stage) => (
          <section
            key={stage.value}
            aria-label={`Coloană ${stage.label}`}
            className="min-w-[220px] flex-1 flex flex-col"
            onDragEnter={() => handleDragEnter(stage.value)}
            onDragLeave={handleDragLeave}
          >
            <PipelineColumn
              stage={stage}
              deals={dealsByStage[stage.value] || []}
              onDealClick={onDealClick}
              onEditDeal={onEditDeal}
              onDeleteDeal={onDeleteDeal}
              onStageChange={onUpdateStage}
              onDragStart={handleDragStart}
              onDragOver={handleDragOver}
              onDrop={(e) => handleDrop(e, stage.value)}
              onAddDeal={onAddDeal}
              isDragOver={dragOverStage === stage.value}
              draggingId={draggingId}
              stagnationThresholds={stagnationThresholds}
              onPrefetch={onPrefetch}
            />
          </section>
        ))}
      </div>
    </section>
  );
};
