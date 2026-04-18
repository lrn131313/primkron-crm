import { MessageSquare } from 'lucide-react';
import type { Car } from '@/hooks/useCars';

interface CarInspectionNotesCardProps {
  car: Car;
}

/**
 * Info-tab right-sidebar card: renders inspection notes when present.
 * The caller guards on `car.inspection_notes` so the card never shows
 * empty state — if there's nothing to display, don't mount the card.
 */
export function CarInspectionNotesCard({ car }: CarInspectionNotesCardProps) {
  if (!car.inspection_notes) return null;

  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="flex items-center justify-between mb-4 h-8">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-primary" />
          Note
        </h3>
      </div>
      <div className="space-y-3">
        <div>
          <span className="text-xs font-medium text-muted-foreground/60 uppercase tracking-wide">
            Notă Inspecție
          </span>
          <p className="text-sm text-muted-foreground whitespace-pre-wrap mt-1">
            {car.inspection_notes}
          </p>
        </div>
      </div>
    </div>
  );
}
