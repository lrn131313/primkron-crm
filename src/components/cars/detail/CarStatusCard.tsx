import { differenceInDays } from 'date-fns';
import { Shield } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import type { Car } from '@/hooks/useCars';
import { cn, safeFormatDate } from '@/lib/utils';
import { CarStatusBadge } from '../CarStatusBadge';
import { ItpRcaAlerts } from '../ItpRcaBadge';
import { CONDITION_LABELS } from './carLabels';

interface CarStatusCardProps {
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

function getDaysInStock(invoiceDate: string | null): number | null {
  if (!invoiceDate) return null;
  return differenceInDays(new Date(), new Date(invoiceDate));
}

function getDaysInStockColor(days: number): string {
  if (days <= 30) return 'text-green-600 dark:text-green-400';
  if (days <= 60) return 'text-yellow-600 dark:text-yellow-400';
  if (days <= 90) return 'text-orange-600 dark:text-orange-400';
  return 'text-red-600 dark:text-red-400';
}

/**
 * Info-tab right-sidebar card: status + condition + days-in-stock,
 * ITP/RCA alerts, active-sale link, pipeline-deal count, added-at date.
 */
export function CarStatusCard({ car, carSale, activePipelineDeals }: CarStatusCardProps) {
  const daysInStock = getDaysInStock(car.invoice_date);
  const customerLabel = carSale?.customer
    ? carSale.customer.customer_type === 'business'
      ? carSale.customer.company_name || 'Firmă'
      : `${carSale.customer.first_name || ''} ${carSale.customer.last_name || ''}`.trim() ||
        'Client'
    : 'Deschide';

  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="flex items-center justify-between mb-4 h-8">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <Shield className="h-4 w-4 text-primary" />
          Status & Alerte
        </h3>
      </div>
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

        {carSale && (
          <>
            <div className="border-t border-border/30 my-1.5" />
            <div className="flex items-center justify-between py-1.5">
              <span className="text-sm text-muted-foreground">Vânzare activă</span>
              <Link
                to={`/vanzari/${carSale.id}`}
                className="text-sm font-medium text-primary hover:underline"
              >
                {customerLabel}
              </Link>
            </div>
          </>
        )}

        {activePipelineDeals && activePipelineDeals.length > 0 && (
          <>
            <div className="border-t border-border/30 my-1.5" />
            <div className="flex items-center justify-between py-1.5">
              <span className="text-sm text-muted-foreground">Pipeline</span>
              <Badge variant="secondary" className="rounded-md text-sm px-1.5 py-0">
                {activePipelineDeals.length} {activePipelineDeals.length === 1 ? 'deal' : 'deals'}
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
  );
}
