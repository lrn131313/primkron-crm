import { differenceInDays } from 'date-fns';
import { DollarSign, MessageSquare, Shield } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { useCurrencyFormat } from '@/contexts/CurrencyContext';
import type { Car } from '@/hooks/useCars';
import { cn, safeFormatDate } from '@/lib/utils';
import { CarStatusBadge } from '../CarStatusBadge';
import { ItpRcaAlerts } from '../ItpRcaBadge';
import { CarImageCard } from './CarImageCard';
import { CarSpecsCard } from './CarSpecsCard';
import { CONDITION_LABELS } from './carLabels';

// ── Types ──────────────────────────────────────────────────────────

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

// ── Helpers ────────────────────────────────────────────────────────

function getDaysInStock(createdAt: string | null): number | null {
  if (!createdAt) return null;
  return differenceInDays(new Date(), new Date(createdAt));
}

function getDaysInStockColor(days: number): string {
  if (days <= 30) return 'text-green-600 dark:text-green-400';
  if (days <= 60) return 'text-yellow-600 dark:text-yellow-400';
  if (days <= 90) return 'text-orange-600 dark:text-orange-400';
  return 'text-red-600 dark:text-red-400';
}

// ── Component ──────────────────────────────────────────────────────

export function CarInfoTab({ car, carSale, activePipelineDeals }: CarInfoTabProps) {
  const fmt = useCurrencyFormat();

  const daysInStock = getDaysInStock(car.invoice_date);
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
        {/* Card: Status & Alerte */}
        <div className="rounded-xl border border-border bg-card p-5">
          <h3 className="text-sm font-semibold mb-4 flex items-center gap-2">
            <Shield className="h-4 w-4 text-primary" />
            Status & Alerte
          </h3>
          <div className="space-y-0.5">
            <div className="flex items-center justify-between py-1.5">
              <span className="text-sm text-muted-foreground">Status</span>
              <CarStatusBadge status={car.status} className="text-sm" />
            </div>
            <div className="flex items-center justify-between py-1.5">
              <span className="text-sm text-muted-foreground">Condiție</span>
              <span className="text-sm font-medium">
                {CONDITION_LABELS[car.vehicle_condition] || car.vehicle_condition}
              </span>
            </div>
            <div className="flex items-center justify-between py-1.5">
              <span className="text-sm text-muted-foreground">Zile în Stoc</span>
              {daysInStock != null ? (
                <span className={cn('text-sm font-medium', getDaysInStockColor(daysInStock))}>
                  {daysInStock} zile
                </span>
              ) : (
                <span className="text-xs text-amber-600 dark:text-amber-400">
                  Setează data facturii
                </span>
              )}
            </div>

            {/* ITP / RCA alerts */}
            {(car.itp_expiry_date || car.rca_expiry_date) && (
              <>
                <div className="border-t border-border/30 my-1.5" />
                <div className="py-1.5">
                  <ItpRcaAlerts
                    itpExpiryDate={car.itp_expiry_date}
                    rcaExpiryDate={car.rca_expiry_date}
                    compact
                  />
                </div>
              </>
            )}

            {/* Active sale link */}
            {carSale && (
              <>
                <div className="border-t border-border/30 my-1.5" />
                <div className="flex items-center justify-between py-1.5">
                  <span className="text-sm text-muted-foreground">Vânzare activă</span>
                  <Link
                    to={`/vanzari/${carSale.id}`}
                    className="text-sm font-medium text-primary hover:underline"
                  >
                    {carSale.customer
                      ? carSale.customer.customer_type === 'business'
                        ? carSale.customer.company_name || 'Firmă'
                        : `${carSale.customer.first_name || ''} ${carSale.customer.last_name || ''}`.trim() ||
                          'Client'
                      : 'Deschide'}
                  </Link>
                </div>
              </>
            )}

            {/* Pipeline deals */}
            {activePipelineDeals && activePipelineDeals.length > 0 && (
              <>
                <div className="border-t border-border/30 my-1.5" />
                <div className="flex items-center justify-between py-1.5">
                  <span className="text-sm text-muted-foreground">Pipeline</span>
                  <Badge variant="secondary" className="rounded-md text-sm px-1.5 py-0">
                    {activePipelineDeals.length}{' '}
                    {activePipelineDeals.length === 1 ? 'deal' : 'deals'}
                  </Badge>
                </div>
              </>
            )}

            <div className="flex items-center justify-between pt-2 mt-1 border-t border-border/30">
              <span className="text-sm text-muted-foreground/60">Adăugat</span>
              <span className="text-sm text-muted-foreground">
                {safeFormatDate(car.created_at, 'dd MMM yyyy')}
              </span>
            </div>
          </div>
        </div>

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
