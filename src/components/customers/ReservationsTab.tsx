import { differenceInDays, differenceInHours, format } from 'date-fns';
import { ro } from 'date-fns/locale';
import {
  Calendar,
  Car,
  ChevronDown,
  ChevronRight,
  Pencil,
  Plus,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { ReservationEditDialog } from '@/components/customers/ReservationEditDialog';
import { ReservationViewDialog } from '@/components/customers/ReservationViewDialog';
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

function getCarLabel(res: CarReservation): string {
  if (!res.car) return 'Mașină nespecificată';
  return `${res.car.make} ${res.car.model}${res.car.year ? ` (${res.car.year})` : ''}`;
}

function getStatusBadge(res: CarReservation): { label: string; className: string } {
  if (res.status === 'active') {
    const expiry = res.reservation_type === 'temporary' ? getExpiryInfo(res.expires_at) : null;
    if (expiry && expiry.label === 'Expirat') {
      return {
        label: 'Expirat',
        className:
          'bg-red-100 text-red-800 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800',
      };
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

// --- Section Component ---

function ReservationSection({
  title,
  items,
  onView,
  onEdit,
  onCancel,
  collapsible,
  isActive,
}: {
  title: string;
  items: CarReservation[];
  onView: (res: CarReservation) => void;
  onEdit?: (res: CarReservation) => void;
  onCancel?: (res: CarReservation) => void;
  collapsible?: boolean;
  isActive?: boolean;
}) {
  const [expanded, setExpanded] = useState(!collapsible);
  if (items.length === 0) return null;

  return (
    <div className="mt-4 first:mt-0">
      {collapsible ? (
        <button
          type="button"
          className="flex items-center gap-2 w-full mb-2"
          onClick={() => setExpanded((v) => !v)}
        >
          {expanded ? (
            <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />
          )}
          <h4 className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
            {title} ({items.length})
          </h4>
          <div className="flex-1 border-t border-border/40" />
        </button>
      ) : (
        <div className="flex items-center gap-2 mb-2">
          <h4 className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
            {title}
          </h4>
          <div className="flex-1 border-t border-border/40" />
        </div>
      )}
      {expanded && (
        <div className="space-y-2">
          {items.map((res) => (
            <ReservationCard
              key={res.id}
              res={res}
              onView={() => onView(res)}
              onEdit={onEdit ? () => onEdit(res) : undefined}
              onCancel={onCancel ? () => onCancel(res) : undefined}
              isActive={isActive}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// --- Card Component ---

function ReservationCard({
  res,
  onView,
  onEdit,
  onCancel,
  isActive,
}: {
  res: CarReservation;
  onView: () => void;
  onEdit?: () => void;
  onCancel?: () => void;
  isActive?: boolean;
}) {
  const statusBadge = getStatusBadge(res);
  const expiry =
    isActive && res.reservation_type === 'temporary' ? getExpiryInfo(res.expires_at) : null;

  return (
    <div className="border border-border/60 hover:border-border hover:shadow-sm transition-all rounded-md p-3 cursor-pointer group bg-background">
      <div className="flex items-start justify-between gap-2">
        {/* Left side - clickable */}
        {/* biome-ignore lint/a11y/useKeyWithClickEvents: card click area */}
        {/* biome-ignore lint/a11y/noStaticElementInteractions: card click area */}
        <div className="flex-1 min-w-0" onClick={onView}>
          {/* Row 1: circle + car label */}
          <div className="flex items-center gap-2">
            {isActive ? (
              <div className="w-[18px] h-[18px] rounded-full bg-amber-500 flex-shrink-0" />
            ) : (
              <div className="w-[18px] h-[18px] rounded-full bg-gray-400 flex items-center justify-center flex-shrink-0">
                <span className="text-white text-[10px] font-bold leading-none">✕</span>
              </div>
            )}
            <span className="text-sm font-medium truncate">{getCarLabel(res)}</span>
          </div>

          {/* Row 2: metadata with Calendar icon */}
          <div className="flex items-center gap-1.5 mt-1 ml-[26px] flex-wrap text-xs text-muted-foreground">
            <span className="flex items-center gap-1">
              <Calendar className="h-3 w-3" />
              {safeFormat(res.reserved_at, 'd MMM yyyy')}
            </span>
            <span className="text-muted-foreground/40">•</span>
            <span>{res.reservation_type === 'temporary' ? 'Temporară' : 'Cu avans'}</span>
            {res.car?.stock_number && (
              <>
                <span className="text-muted-foreground/40">•</span>
                <span>Stoc: {res.car.stock_number}</span>
              </>
            )}
          </div>

          {/* Row 3 (optional): deposit info */}
          {res.reservation_type === 'deposit' && res.deposit_amount != null && (
            <div className="flex items-center gap-1.5 mt-1 ml-[26px] text-xs text-muted-foreground">
              <span>Avans: {formatEur(res.deposit_amount)}</span>
            </div>
          )}

          {/* Row 3b (optional): expiry warning for active */}
          {expiry && (
            <div className="mt-1 ml-[26px]">
              <Badge
                variant="outline"
                className={`text-[10px] px-1.5 py-0 h-4 shrink-0 ${expiry.className} ${expiry.pulse ? 'animate-pulse' : ''}`}
              >
                {expiry.label}
              </Badge>
            </div>
          )}

          {/* Row for past: date range */}
          {!isActive && res.released_at && (
            <div className="flex items-center gap-1.5 mt-1 ml-[26px] text-xs text-muted-foreground">
              <span>Eliberat: {safeFormat(res.released_at, 'd MMM yyyy')}</span>
            </div>
          )}
        </div>

        {/* Right side: badge + hover actions */}
        <div className="flex items-center gap-1">
          <Badge
            variant="outline"
            className={`text-xs px-1.5 py-0 pointer-events-none shrink-0 ${statusBadge.className}`}
          >
            {statusBadge.label}
          </Badge>
          {(onEdit || onCancel) && (
            <div className="flex gap-0.5 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
              {onEdit && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  onClick={onEdit}
                  title="Editează"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </Button>
              )}
              {onCancel && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  onClick={onCancel}
                  title="Anulează"
                >
                  <X className="h-3.5 w-3.5 text-destructive" />
                </Button>
              )}
            </div>
          )}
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
  const [viewRes, setViewRes] = useState<CarReservation | null>(null);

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

  const activeCount = activeReservations.length;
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
            {activeCount > 0 && (
              <span className="min-w-[18px] h-[18px] flex items-center justify-center rounded-full bg-primary text-primary-foreground text-[11px] font-medium px-1.5">
                {activeCount}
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
            <ReservationSection
              title="Active"
              items={sortedActive}
              onView={setViewRes}
              onEdit={setEditingRes}
              onCancel={setCancellingRes}
              isActive
            />
            <ReservationSection
              title="Istoric"
              items={sortedPast}
              onView={setViewRes}
              collapsible
            />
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

      {/* View Dialog */}
      <ReservationViewDialog
        open={!!viewRes}
        onOpenChange={(open) => {
          if (!open) setViewRes(null);
        }}
        reservation={viewRes}
      />
    </>
  );
}
