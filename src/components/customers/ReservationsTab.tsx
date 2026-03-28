import { differenceInDays, differenceInHours, format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { Car, Lock, Pencil, Plus, ShieldCheck, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { ReservationEditDialog } from '@/components/customers/ReservationEditDialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  type CarReservation,
  useCarReservationMutations,
  useCarReservations,
} from '@/hooks/useCarReservations';

// --- Props ---

interface ReservationsTabProps {
  customerId: string;
  enabled: boolean;
  onReserve?: () => void;
}

// --- Helpers ---

const formatEur = (price: number) =>
  new Intl.NumberFormat('ro-RO', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 0,
  }).format(price);

function safeFormat(dateStr: string | null, fmt: string): string {
  if (!dateStr) return '—';
  try {
    return format(new Date(dateStr), fmt, { locale: ro });
  } catch {
    return '—';
  }
}

function getExpiryInfo(expiresAt: string | null): {
  label: string;
  className: string;
  pulse: boolean;
} | null {
  if (!expiresAt) return null;
  const now = new Date();
  const expiry = new Date(expiresAt);
  const hoursLeft = differenceInHours(expiry, now);
  const daysLeft = differenceInDays(expiry, now);

  if (hoursLeft < 0) {
    return {
      label: 'Expirat',
      className: 'border-red-300 text-red-600 dark:border-red-800 dark:text-red-400',
      pulse: true,
    };
  }
  if (hoursLeft < 6) {
    return {
      label: `Expiră în ${Math.max(hoursLeft, 0)}h`,
      className: 'border-red-300 text-red-600 dark:border-red-800 dark:text-red-400',
      pulse: true,
    };
  }
  if (hoursLeft < 24) {
    return {
      label: `Expiră în ${hoursLeft}h`,
      className: 'border-amber-300 text-amber-600 dark:border-amber-800 dark:text-amber-400',
      pulse: false,
    };
  }
  return {
    label: daysLeft >= 2 ? `${daysLeft} zile` : `Expiră în ${hoursLeft}h`,
    className: 'border-blue-300 text-blue-600 dark:border-blue-800 dark:text-blue-400',
    pulse: false,
  };
}

const RELEASE_REASON_CONFIG: Record<string, { label: string; className: string }> = {
  sold: {
    label: 'Vândut',
    className: 'border-green-300 text-green-600 dark:border-green-800 dark:text-green-400',
  },
  replaced: {
    label: 'Înlocuit',
    className: 'border-blue-300 text-blue-600 dark:border-blue-800 dark:text-blue-400',
  },
  expired: {
    label: 'Expirată',
    className: 'border-red-300 text-red-600 dark:border-red-800 dark:text-red-400',
  },
};

const DEFAULT_RELEASE_REASON = {
  label: 'Anulată',
  className:
    'border-muted-foreground/30 text-muted-foreground dark:border-muted-foreground/30 dark:text-muted-foreground',
};

function getCarLabel(res: CarReservation): string {
  if (!res.car) return 'Mașină nespecificată';
  return `${res.car.make} ${res.car.model}${res.car.year ? ` (${res.car.year})` : ''}`;
}

// --- Section ---

function ReservationSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mt-4 first:mt-0">
      <div className="flex items-center gap-2 mb-2">
        <h4 className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
          {title}
        </h4>
        <div className="flex-1 border-t border-border/40" />
      </div>
      <div className="space-y-2">{children}</div>
    </div>
  );
}

// --- Active Reservation Card ---

function ActiveReservationCard({
  res,
  onEdit,
  onCancel,
}: {
  res: CarReservation;
  onEdit: () => void;
  onCancel: () => void;
}) {
  const expiry = res.reservation_type === 'temporary' ? getExpiryInfo(res.expires_at) : null;

  return (
    <div className="border border-border/60 hover:border-border hover:shadow-sm transition-all rounded-md p-3 group bg-background">
      <div className="flex items-start gap-3">
        {/* Car thumbnail placeholder */}
        <div className="w-14 h-10 rounded bg-muted flex items-center justify-center shrink-0">
          <Car className="h-5 w-5 text-muted-foreground" />
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0">
          {/* Row 1: car + badges */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-medium truncate">{getCarLabel(res)}</span>
            <Badge className="bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-900/30 dark:text-amber-400 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-amber-900/30 text-[11px] px-1.5 py-0">
              <Lock className="h-3 w-3 mr-1" />
              Rezervat
            </Badge>
            {expiry && (
              <Badge
                variant="outline"
                className={`text-[10px] px-1.5 py-0 h-4 shrink-0 ${expiry.className} ${expiry.pulse ? 'animate-pulse' : ''}`}
              >
                {expiry.label}
              </Badge>
            )}
            {res.reservation_type === 'deposit' && (
              <Badge
                variant="outline"
                className="text-[10px] px-1.5 py-0 h-4 border-green-300 text-green-600 dark:border-green-800 dark:text-green-400 shrink-0"
              >
                Cu avans
                {res.deposit_amount ? ` (${formatEur(res.deposit_amount)})` : ''}
              </Badge>
            )}
          </div>

          {/* Row 2: stock, vin, type, date */}
          <div className="flex items-center gap-3 mt-1 flex-wrap text-xs text-muted-foreground">
            {res.car?.stock_number && <span>Stoc: {res.car.stock_number}</span>}
            {res.car?.vin && <span className="font-mono hidden sm:inline">{res.car.vin}</span>}
            <span>{res.reservation_type === 'temporary' ? 'Temporară' : 'Cu avans'}</span>
            <span>{safeFormat(res.reserved_at, 'd MMM yyyy')}</span>
          </div>

          {/* Row 3: price */}
          {res.car?.list_price != null && (
            <div className="mt-1">
              <span className="text-sm font-semibold">{formatEur(res.car.list_price)}</span>
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="flex gap-0.5 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity shrink-0">
          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={onEdit} title="Editează">
            <Pencil className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={onCancel}
            title="Anulează"
          >
            <X className="h-3.5 w-3.5 text-destructive" />
          </Button>
        </div>
      </div>
    </div>
  );
}

// --- Past Reservation Card ---

function PastReservationCard({ res }: { res: CarReservation }) {
  const reasonCfg = RELEASE_REASON_CONFIG[res.release_reason ?? ''] ?? DEFAULT_RELEASE_REASON;

  return (
    <div className="border border-border/60 rounded-md p-3 opacity-60 bg-background">
      <div className="flex-1 min-w-0">
        {/* Row 1: car + reason badge */}
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-sm font-medium truncate">{getCarLabel(res)}</span>
          <Badge
            variant="outline"
            className={`text-[10px] px-1.5 py-0 h-4 shrink-0 ${reasonCfg.className}`}
          >
            {reasonCfg.label}
          </Badge>
          {res.reservation_type === 'deposit' && res.deposit_amount != null && (
            <Badge
              variant="outline"
              className="text-[10px] px-1.5 py-0 h-4 border-green-300 text-green-600 dark:border-green-800 dark:text-green-400 shrink-0"
            >
              Avans: {formatEur(res.deposit_amount)}
            </Badge>
          )}
        </div>

        {/* Row 2: date range */}
        <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
          <span>
            {safeFormat(res.reserved_at, 'd MMM yyyy')} —{' '}
            {safeFormat(res.released_at, 'd MMM yyyy')}
          </span>
        </div>
      </div>
    </div>
  );
}

// --- Main Component ---

export function ReservationsTab({ customerId, enabled, onReserve }: ReservationsTabProps) {
  const { activeReservations, pastReservations, isLoading } = useCarReservations(
    enabled ? customerId : undefined
  );
  const { unreserveCarRpc } = useCarReservationMutations();

  const [editingRes, setEditingRes] = useState<CarReservation | null>(null);
  const [cancellingRes, setCancellingRes] = useState<CarReservation | null>(null);
  const [isCancelling, setIsCancelling] = useState(false);

  // Sort: active by expiry ascending (soonest first), past by released_at descending
  const sortedActive = useMemo(
    () =>
      [...activeReservations].sort((a, b) => {
        const ea = a.expires_at ? new Date(a.expires_at).getTime() : Number.MAX_SAFE_INTEGER;
        const eb = b.expires_at ? new Date(b.expires_at).getTime() : Number.MAX_SAFE_INTEGER;
        return ea - eb;
      }),
    [activeReservations]
  );

  const sortedPast = useMemo(
    () =>
      [...pastReservations].sort((a, b) => {
        const ra = a.released_at ? new Date(a.released_at).getTime() : 0;
        const rb = b.released_at ? new Date(b.released_at).getTime() : 0;
        return rb - ra;
      }),
    [pastReservations]
  );

  const totalCount = activeReservations.length + pastReservations.length;

  const handleCancel = async () => {
    if (!cancellingRes) return;
    setIsCancelling(true);
    try {
      await unreserveCarRpc.mutateAsync({
        p_car_id: cancellingRes.car_id,
        p_new_status: 'available',
      });
      toast.success('Rezervare anulată!');
    } catch {
      toast.error('Eroare la anularea rezervării');
    } finally {
      setIsCancelling(false);
      setCancellingRes(null);
    }
  };

  return (
    <>
      <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-primary" />
            Rezervări
            {totalCount > 0 && (
              <span className="min-w-[18px] h-[18px] flex items-center justify-center rounded-full bg-primary text-primary-foreground text-[11px] font-medium px-1.5">
                {totalCount}
              </span>
            )}
          </h3>
          {onReserve && (
            <Button variant="outline" size="xs" onClick={onReserve}>
              <Plus className="h-3.5 w-3.5 mr-1" />
              Rezervă
            </Button>
          )}
        </div>

        {/* Content */}
        {isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        ) : totalCount === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <Car className="h-12 w-12 text-muted-foreground/40 mb-3" />
            <p className="text-sm text-muted-foreground">Nicio rezervare înregistrată.</p>
          </div>
        ) : (
          <>
            {sortedActive.length > 0 && (
              <ReservationSection title="Active">
                {sortedActive.map((res) => (
                  <ActiveReservationCard
                    key={res.id}
                    res={res}
                    onEdit={() => setEditingRes(res)}
                    onCancel={() => setCancellingRes(res)}
                  />
                ))}
              </ReservationSection>
            )}
            {sortedPast.length > 0 && (
              <ReservationSection title="Istoric">
                {sortedPast.map((res) => (
                  <PastReservationCard key={res.id} res={res} />
                ))}
              </ReservationSection>
            )}
          </>
        )}
      </div>

      {/* Edit Dialog */}
      <ReservationEditDialog
        open={!!editingRes}
        onOpenChange={(open) => {
          if (!open) setEditingRes(null);
        }}
        reservation={editingRes}
      />

      {/* Cancel Confirmation */}
      <AlertDialog
        open={!!cancellingRes}
        onOpenChange={(open) => {
          if (!open) setCancellingRes(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Anulează rezervarea</AlertDialogTitle>
            <AlertDialogDescription>
              Sigur vrei să anulezi rezervarea pentru{' '}
              <span className="font-medium text-foreground">
                {cancellingRes ? getCarLabel(cancellingRes) : ''}
              </span>
              ?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isCancelling}>Nu</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={isCancelling}
              onClick={(e) => {
                e.preventDefault();
                handleCancel();
              }}
            >
              {isCancelling ? 'Se anulează...' : 'Anulează rezervarea'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
