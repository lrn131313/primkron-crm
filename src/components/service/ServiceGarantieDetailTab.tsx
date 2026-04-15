import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { AlertCircle, Car, Check, Shield, ShieldCheck } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import type { ServiceOrderWithRelations } from '@/hooks/useServiceOrders';

const EMPTY = '—';

const safeFormat = (dateStr: string | null | undefined, fmt: string): string => {
  if (!dateStr) return EMPTY;
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return EMPTY;
  return format(d, fmt, { locale: ro });
};

interface ServiceGarantieDetailTabProps {
  order: ServiceOrderWithRelations;
}

export function ServiceGarantieDetailTab({ order }: ServiceGarantieDetailTabProps) {
  const carWarrantyDate = order.car?.warranty_date ? new Date(order.car.warranty_date) : null;
  const carWarrantyKm = order.car?.warranty_km;
  const serviceWarrantyDate = order.warranty_until ? new Date(order.warranty_until) : null;
  const now = new Date();

  const isCarWarrantyActive =
    carWarrantyDate &&
    carWarrantyDate > now &&
    (!carWarrantyKm || !order.km_at_reception || order.km_at_reception <= carWarrantyKm);
  const isCarWarrantyExpiredByDate = carWarrantyDate && carWarrantyDate <= now;
  const isCarWarrantyExpiredByKm =
    carWarrantyKm && order.km_at_reception && order.km_at_reception > carWarrantyKm;
  const isServiceWarrantyActive = serviceWarrantyDate && serviceWarrantyDate > now;
  const hasAnyWarranty = carWarrantyDate || carWarrantyKm || serviceWarrantyDate;

  if (!hasAnyWarranty) {
    return (
      <div className="rounded-xl border border-border bg-card p-5">
        <div className="flex items-center justify-between mb-4 h-8">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <Shield className="h-4 w-4 text-primary" />
            Garanție
          </h3>
        </div>
        <div className="flex flex-col items-center justify-center py-12 text-center">
          <Shield className="h-12 w-12 text-muted-foreground/40 mb-3" />
          <p className="text-sm text-muted-foreground">
            Nu există informații de garanție pentru acest vehicul sau această comandă.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {(carWarrantyDate || carWarrantyKm) && (
        <div className="rounded-xl border border-border bg-card p-5">
          <div className="flex items-center justify-between mb-4 h-8">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <Car className="h-4 w-4 text-primary" />
              Garanție vehicul
            </h3>
          </div>
          <div className="flex items-center gap-2 mb-4">
            {isCarWarrantyActive ? (
              <Badge
                variant="outline"
                className="rounded-md text-xs bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800"
              >
                <Check className="h-3 w-3 mr-1" /> Activă
              </Badge>
            ) : (
              <Badge
                variant="outline"
                className="rounded-md text-xs bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800"
              >
                <AlertCircle className="h-3 w-3 mr-1" /> Expirată
              </Badge>
            )}
            {isCarWarrantyExpiredByKm && !isCarWarrantyExpiredByDate && (
              <span className="text-xs text-muted-foreground">— km depășiți</span>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            {carWarrantyDate && (
              <div>
                <span className="text-muted-foreground">Expiră la:</span>
                <p className="font-medium">
                  {safeFormat(order.car?.warranty_date, 'dd MMMM yyyy')}
                </p>
              </div>
            )}
            {carWarrantyKm != null && (
              <div>
                <span className="text-muted-foreground">Limită km:</span>
                <p className="font-medium">{carWarrantyKm.toLocaleString('ro-RO')} km</p>
              </div>
            )}
            {order.km_at_reception != null && (
              <div>
                <span className="text-muted-foreground">Km la recepție:</span>
                <p className="font-medium">{order.km_at_reception.toLocaleString('ro-RO')} km</p>
              </div>
            )}
            {carWarrantyKm != null && order.km_at_reception != null && (
              <div>
                <span className="text-muted-foreground">Km rămași:</span>
                <p
                  className={`font-medium ${
                    carWarrantyKm - order.km_at_reception <= 0
                      ? 'text-red-600'
                      : carWarrantyKm - order.km_at_reception < 5000
                        ? 'text-amber-600'
                        : ''
                  }`}
                >
                  {Math.max(0, carWarrantyKm - order.km_at_reception).toLocaleString('ro-RO')} km
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {serviceWarrantyDate && (
        <div className="rounded-xl border border-border bg-card p-5">
          <div className="flex items-center justify-between mb-4 h-8">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-primary" />
              Garanție lucrare
            </h3>
          </div>
          <div className="flex items-center gap-2 mb-4">
            {isServiceWarrantyActive ? (
              <Badge
                variant="outline"
                className="rounded-md text-xs bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800"
              >
                <Check className="h-3 w-3 mr-1" /> Activă
              </Badge>
            ) : (
              <Badge
                variant="outline"
                className="rounded-md text-xs bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800"
              >
                <AlertCircle className="h-3 w-3 mr-1" /> Expirată
              </Badge>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div>
              <span className="text-muted-foreground">Garanție până la:</span>
              <p className="font-medium">{safeFormat(order.warranty_until, 'dd MMMM yyyy')}</p>
            </div>
            {serviceWarrantyDate > now && (
              <div>
                <span className="text-muted-foreground">Zile rămase:</span>
                <p className="font-medium">
                  {Math.ceil(
                    (serviceWarrantyDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)
                  )}{' '}
                  zile
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
