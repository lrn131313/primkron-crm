import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { PIPELINE_STAGES, PipelineDeal } from '@/hooks/usePipeline';
import { cn } from '@/lib/utils';
import { PipelineDealCard } from './PipelineDealCard';

interface PipelineColumnProps {
  stage: (typeof PIPELINE_STAGES)[number];
  deals: PipelineDeal[];
  onDealClick: (deal: PipelineDeal) => void;
  onEditDeal?: (deal: PipelineDeal) => void;
  onDeleteDeal?: (deal: PipelineDeal) => void;
  onStageChange?: (dealId: string, stage: string) => void;
  onDragStart: (e: React.DragEvent, dealId: string) => void;
  onDragOver: (e: React.DragEvent) => void;
  onDrop: (e: React.DragEvent, stage: string) => void;
  onAddDeal: (stage: string) => void;
  isDragOver?: boolean;
  draggingId?: string | null;
  stagnationThresholds: Record<string, number>;
  onPrefetch?: (dealId: string) => void;
}

const columnBgColors: Record<string, string> = {
  nou: 'bg-slate-50 dark:bg-slate-900/30',
  contactat: 'bg-blue-50 dark:bg-blue-900/20',
  interesat: 'bg-cyan-50 dark:bg-cyan-900/20',
  oferta_trimisa: 'bg-yellow-50 dark:bg-yellow-900/20',
  negociere: 'bg-amber-50 dark:bg-amber-900/20',
  castigat: 'bg-green-50 dark:bg-green-900/20',
  pierdut: 'bg-red-50 dark:bg-red-900/20',
};

export const PipelineColumn = ({
  stage,
  deals,
  onDealClick,
  onEditDeal,
  onDeleteDeal,
  onStageChange,
  onDragStart,
  onDragOver,
  onDrop,
  onAddDeal,
  isDragOver,
  draggingId,
  stagnationThresholds,
  onPrefetch,
}: PipelineColumnProps) => {
  const bgColor = columnBgColors[stage.value] ?? 'bg-muted/40';

  return (
    <section
      aria-label={`Etapa ${stage.label}`}
      className={cn(
        'flex flex-col rounded-md border border-border/50 w-full h-full',
        bgColor,
        isDragOver && 'ring-2 ring-blue-400 ring-offset-1'
      )}
      onDragOver={onDragOver}
      onDrop={(e) => onDrop(e, stage.value)}
    >
      {/* Column Header */}
      <div className="px-3 py-2.5 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-sm text-foreground">{stage.label}</span>
          <span className="bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300 rounded-md px-2 py-0.5 text-xs font-medium">
            {deals.length}
          </span>
        </div>
        <Button
          variant="ghost"
          size="icon"
          aria-label={`Adaugă lead în ${stage.label}`}
          className="h-6 w-6 rounded-md text-muted-foreground hover:text-foreground"
          onClick={() => onAddDeal(stage.value)}
        >
          <Plus className="h-3.5 w-3.5" />
        </Button>
      </div>

      {/* Cards Area — relies on the parent kanban container being a flex
          column with bounded height (PipelineIndex sets h-full). `min-h-0`
          lets the flex child actually shrink below its content size so the
          inner overflow-y-auto kicks in, replacing a magic 100vh-280px
          literal that broke when browser banners reduced viewport height. */}
      <div className="flex-1 min-h-0 overflow-y-auto px-2 pb-2 space-y-2">
        {deals.map((deal) => (
          <PipelineDealCard
            key={deal.id}
            deal={deal}
            onClick={() => onDealClick(deal)}
            onEdit={onEditDeal}
            onDelete={onDeleteDeal}
            onStageChange={onStageChange}
            onPrefetch={onPrefetch}
            onDragStart={onDragStart}
            isDragging={draggingId === deal.id}
            stagnationThresholds={stagnationThresholds}
          />
        ))}
        {deals.length === 0 && (
          <div className="text-center py-8 text-muted-foreground text-sm">Niciun lead</div>
        )}
        {isDragOver && (
          <div className="text-center py-2 text-xs font-medium text-blue-500 animate-pulse">
            ↓ Mută aici
          </div>
        )}
      </div>
    </section>
  );
};
