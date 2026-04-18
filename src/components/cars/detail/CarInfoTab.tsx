import { DollarSign, MessageSquare } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { useCurrencyFormat } from '@/contexts/CurrencyContext';
import type { Car } from '@/hooks/useCars';
import { cn } from '@/lib/utils';
import { CarImageCard } from './CarImageCard';
import { CarSpecsCard } from './CarSpecsCard';
import { CarStatusCard } from './CarStatusCard';

interface CarInfoTabProps {
  car: Car;
  carSale?: {
    id: string;
    status: string;
    customer?: {
      id: string;
      first_name: string | null;
      last_name: string | null;
      company_name: string | null;
      customer_type: string;
    } | null;
  } | null;
  activePipelineDeals?: { id: string; deal_name: string; stage: string }[];
}

export function CarInfoTab({ car, carSale, activePipelineDeals }: CarInfoTabProps) {
  const fmt = useCurrencyFormat();

  const hasNotes = !!car.inspection_notes;

  // Price calculations
  const listPrice = car.list_price;
  const totalCost = car.total_cost;
  const margin = listPrice != null && totalCost != null ? listPrice - totalCost : null;
  const marginPct =
    margin != null && totalCost && totalCost > 0 ? (margin / totalCost) * 100 : null;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-3 items-start">
      {/* ── LEFT COLUMN ─────────────────────────────────────────── */}
      <div className="space-y-5">
        <CarImageCard car={car} />
        <CarSpecsCard car={car} />
      </div>

      {/* ── RIGHT SIDEBAR ───────────────────────────────────────── */}
      <div className="space-y-5">
        <CarStatusCard car={car} carSale={carSale} activePipelineDeals={activePipelineDeals} />

        {/* Card: Prețuri & Negociere */}
        <div className="rounded-xl border border-border bg-card p-5">
          <h3 className="text-sm font-semibold mb-4 flex items-center gap-2">
            <DollarSign className="h-4 w-4 text-primary" />
            Prețuri & Negociere
          </h3>
          <div className="space-y-0.5">
            <div className="flex items-center justify-between py-1.5">
              <span className="text-sm text-muted-foreground">Preț Listat</span>
              <span className="text-sm font-bold">{listPrice != null ? fmt(listPrice) : '—'}</span>
            </div>
            <div className="flex items-center justify-between py-1.5">
              <span className="text-sm text-muted-foreground">Cost Total</span>
              <span className="text-sm font-medium">
                {totalCost != null ? fmt(totalCost) : '—'}
              </span>
            </div>

            {margin != null && (
              <>
                <div className="border-t border-border/30 my-1.5" />
                <div className="flex items-center justify-between py-1.5">
                  <span className="text-sm text-muted-foreground">Marjă Potențială</span>
                  <span
                    className={cn(
                      'text-sm font-medium',
                      margin >= 0
                        ? 'text-green-600 dark:text-green-400'
                        : 'text-red-600 dark:text-red-400'
                    )}
                  >
                    {fmt(margin)}
                    {marginPct != null && (
                      <span className="text-xs ml-1">({marginPct.toFixed(1)}%)</span>
                    )}
                  </span>
                </div>
              </>
            )}

            {car.msrp != null && (
              <div className="flex items-center justify-between py-1.5">
                <span className="text-sm text-muted-foreground">MSRP</span>
                <span className="text-sm font-medium">{fmt(car.msrp)}</span>
              </div>
            )}
          </div>
        </div>

        {/* Card: Note */}
        {hasNotes && (
          <div className="rounded-xl border border-border bg-card p-5">
            <h3 className="text-sm font-semibold mb-4 flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-primary" />
              Note
            </h3>
            <div className="space-y-3">
              {car.inspection_notes && (
                <div>
                  <span className="text-xs font-medium text-muted-foreground/60 uppercase tracking-wide">
                    Notă Inspecție
                  </span>
                  <p className="text-sm text-muted-foreground whitespace-pre-wrap mt-1">
                    {car.inspection_notes}
                  </p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
