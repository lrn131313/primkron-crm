import { differenceInDays, differenceInHours, format } from 'date-fns';
import { ro } from 'date-fns/locale';
import {
  Banknote,
  Calendar,
  Car,
  CircleDot,
  Clock,
  FileText,
  type LucideIcon,
  Tag,
  XCircle,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Separator } from '@/components/ui/separator';
import type { CarReservation } from '@/hooks/useCarReservations';

// --- Helpers ---

const safeFormat = (dateStr: string | null | undefined, fmt: string): string | null => {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return null;
  return format(d, fmt, { locale: ro });
};

const formatEur = (price: number) =>
  new Intl.NumberFormat('ro-RO', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 0,
  }).format(price);

function getCarLabel(res: CarReservation): string {
  if (!res.car) return 'Mașină nespecificată';
  return `${res.car.make} ${res.car.model}${res.car.year ? ` (${res.car.year})` : ''}`;
}

function getStatusInfo(res: CarReservation): { label: string; className: string } {
  const isActive = !res.released_at;

  if (isActive) {
    // Check if temporary reservation has expired
    if (res.reservation_type === 'temporary' && res.expires_at) {
      const now = new Date();
      const expiry = new Date(res.expires_at);
      if (expiry < now) {
        return {
          label: 'Expirat',
          className:
            'bg-red-100 text-red-800 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800',
        };
      }
    }
    return {
      label: 'Activ',
      className:
        'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800',
    };
  }

  if (res.release_reason === 'expired') {
    return {
      label: 'Expirat',
      className:
        'bg-red-100 text-red-800 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800',
    };
  }

  return {
    label: 'Eliberat',
    className:
      'bg-gray-100 text-gray-600 border-gray-200 dark:bg-gray-900 dark:text-gray-400 dark:border-gray-700',
  };
}

function getExpiryCountdown(expiresAt: string | null): {
  label: string;
  className: string;
} | null {
  if (!expiresAt) return null;
  const now = new Date();
  const expiry = new Date(expiresAt);
  const hoursLeft = differenceInHours(expiry, now);
  const daysLeft = differenceInDays(expiry, now);

  if (hoursLeft < 0) return null; // Already expired — status badge handles this

  if (hoursLeft < 6) {
    return {
      label: `${Math.max(hoursLeft, 0)}h rămase`,
      className: 'border-red-300 text-red-600 dark:border-red-800 dark:text-red-400',
    };
  }
  if (hoursLeft < 24) {
    return {
      label: `${hoursLeft}h rămase`,
      className: 'border-amber-300 text-amber-600 dark:border-amber-800 dark:text-amber-400',
    };
  }
  return {
    label: daysLeft >= 2 ? `${daysLeft} zile rămase` : `${hoursLeft}h rămase`,
    className: 'border-blue-300 text-blue-600 dark:border-blue-800 dark:text-blue-400',
  };
}

// --- MetadataRow ---

function MetadataRow({
  icon: Icon,
  label,
  children,
}: {
  icon: LucideIcon;
  label: string;
  children: React.ReactNode;
}) {
  if (!children) return null;
  return (
    <div className="flex items-start gap-3 py-2">
      <Icon className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
      <div className="grid grid-cols-[100px_1fr] gap-2 flex-1 min-w-0">
        <span className="text-sm text-muted-foreground font-medium">{label}</span>
        <span className="text-sm font-medium">{children}</span>
      </div>
    </div>
  );
}

// --- Dialog ---

interface ReservationViewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  reservation: CarReservation | null;
}

export function ReservationViewDialog({
  open,
  onOpenChange,
  reservation: res,
}: ReservationViewDialogProps) {
  if (!res) return null;

  const status = getStatusInfo(res);
  const isActive = !res.released_at;
  const isTemporaryActive = isActive && res.reservation_type === 'temporary';
  const countdown = isTemporaryActive ? getExpiryCountdown(res.expires_at) : null;

  const carDescription = [
    res.car?.stock_number ? `Stoc: ${res.car.stock_number}` : null,
    res.car?.vin ? `VIN: ${res.car.vin}` : null,
  ]
    .filter(Boolean)
    .join(' | ');

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader className="pb-0">
          <DialogTitle className="text-lg font-bold leading-snug">{getCarLabel(res)}</DialogTitle>
          {carDescription ? (
            <DialogDescription className="text-xs text-muted-foreground">
              {carDescription}
            </DialogDescription>
          ) : (
            <DialogDescription className="sr-only">Detalii rezervare</DialogDescription>
          )}
        </DialogHeader>

        <Separator />

        <div className="space-y-0">
          {/* Status */}
          <MetadataRow icon={CircleDot} label="Status">
            <Badge
              variant="outline"
              className={`rounded-md text-sm font-semibold ${status.className}`}
            >
              {status.label}
            </Badge>
          </MetadataRow>

          {/* Reserved at */}
          <MetadataRow icon={Calendar} label="Rezervat pe">
            {safeFormat(res.reserved_at, 'd MMMM yyyy, HH:mm')}
          </MetadataRow>

          {/* Type */}
          <MetadataRow icon={Tag} label="Tip">
            {res.reservation_type === 'temporary' ? 'Temporară' : 'Cu avans'}
          </MetadataRow>

          {/* Expiry (only for temporary active) */}
          <MetadataRow icon={Clock} label="Expiră">
            {isTemporaryActive && res.expires_at ? (
              <span className="inline-flex items-center gap-2">
                {safeFormat(res.expires_at, 'd MMMM yyyy, HH:mm')}
                {countdown && (
                  <Badge
                    variant="outline"
                    className={`text-[10px] px-1.5 py-0 h-4 shrink-0 ${countdown.className}`}
                  >
                    {countdown.label}
                  </Badge>
                )}
              </span>
            ) : null}
          </MetadataRow>

          {/* Deposit amount (only for deposit type) */}
          <MetadataRow icon={Banknote} label="Avans">
            {res.reservation_type === 'deposit' && res.deposit_amount != null
              ? formatEur(res.deposit_amount)
              : null}
          </MetadataRow>

          {/* Car price */}
          <MetadataRow icon={Car} label="Preț mașină">
            {res.car?.list_price != null ? formatEur(res.car.list_price) : null}
          </MetadataRow>

          {/* Notes — future-proof: only renders if field exists on the reservation */}
          {'notes' in res && (res as Record<string, unknown>).notes ? (
            <MetadataRow icon={FileText} label="Note">
              <span className="whitespace-pre-wrap">
                {String((res as Record<string, unknown>).notes)}
              </span>
            </MetadataRow>
          ) : null}

          {/* Release reason (past reservations) */}
          {!isActive && res.release_reason && (
            <MetadataRow icon={XCircle} label="Motiv eliberare">
              {res.release_reason === 'sold'
                ? 'Vândut'
                : res.release_reason === 'cancelled'
                  ? 'Anulat'
                  : res.release_reason === 'expired'
                    ? 'Expirat'
                    : res.release_reason === 'replaced'
                      ? 'Înlocuit'
                      : res.release_reason}
            </MetadataRow>
          )}

          {/* Released at (past reservations) */}
          {!isActive && res.released_at && (
            <MetadataRow icon={Calendar} label="Eliberat pe">
              {safeFormat(res.released_at, 'd MMMM yyyy, HH:mm')}
            </MetadataRow>
          )}
        </div>

        <Separator />

        <div className="flex items-center justify-between text-xs text-muted-foreground pt-2">
          <span>Creat pe {safeFormat(res.created_at, 'd MMMM yyyy, HH:mm')}</span>
          <Button variant="outline" size="sm" className="h-8" onClick={() => onOpenChange(false)}>
            Închide
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
