import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { Calendar, Car, ChevronDown, ChevronRight, Lock, Pencil, Plus, Trash2 } from 'lucide-react';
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
import { useCurrencyFormat } from '@/contexts/CurrencyContext';
import {
  type CarReservation,
  useCarReservationMutations,
  useCarReservationsByCar,
} from '@/hooks/useCarReservations';
import type { Car as CarType } from '@/hooks/useCars';
import { useTintaFerestrei } from '@/hooks/useTintaFerestrei';

// --- Props ---

interface CarReservationsTabProps {
  car: CarType;
  /* ⚠️ NELEGAT. `CarDetailsPage` chiar are implementarea (`updateReservation
     .mutateAsync`) și o trimite până aici, dar în filă nu există niciun buton
     care s-o cheme. Funcția e scrisă, doar declanșatorul lipsește. Se păstrează
     ca să nu se piardă lucrul făcut — de decis dacă se leagă sau se scoate tot
     lanțul, din `CarDetailsPage` până aici. */
  onUpdateReservation?: (reservationId: string, customerId: string | null) => Promise<void>;
  onCancelReservations?: (
    reservationIds: { car_id: string; customer_id: string | null }[]
  ) => Promise<void>;
  onReserve?: () => void;
}

// --- Helpers ---

function safeFormat(dateStr: string | null, fmt: string): string {
  if (!dateStr) return '—';
  try {
    return format(new Date(dateStr), fmt, { locale: ro });
  } catch {
    return '—';
  }
}

function getCustomerLabel(res: CarReservation): string {
  if (!res.customer) return 'Rezervare generală';
  const c = res.customer;
  if (c.customer_type === 'business') return c.company_name || '—';
  return `${c.first_name || ''} ${c.last_name || ''}`.trim() || '—';
}

function getStatusBadge(res: CarReservation): { label: string; className: string } {
  const isActive = !res.released_at;
  if (isActive) {
    if (res.reservation_type === 'temporary' && res.expires_at) {
      const now = new Date();
      const exp = new Date(res.expires_at);
      if (exp < now) {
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
  if (res.release_reason === 'sold') {
    return {
      label: 'Vândut',
      className:
        'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-800',
    };
  }
  return {
    label: 'Anulat',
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
      <div
        className="grid overflow-hidden transition-[grid-template-rows] duration-300 ease-in-out"
        style={{ gridTemplateRows: expanded ? '1fr' : '0fr' }}
      >
        <div className="min-h-0 overflow-hidden">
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
        </div>
      </div>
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
  const fmt = useCurrencyFormat();
  const statusBadge = getStatusBadge(res);

  return (
    <div className="group bg-muted/30 rounded-md border border-border/60 p-3 hover:border-border hover:shadow-sm transition-all cursor-pointer">
      <div className="flex items-start justify-between gap-2">
        {/* biome-ignore lint/a11y/useKeyWithClickEvents: card click area */}
        {/* biome-ignore lint/a11y/noStaticElementInteractions: card click area */}
        <div className="flex-1 min-w-0" onClick={onView}>
          {/* Row 1: customer label */}
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium truncate">{getCustomerLabel(res)}</span>
          </div>

          {/* Row 2: metadata */}
          <div className="flex items-center gap-1.5 mt-1 flex-wrap text-xs text-muted-foreground">
            <span className="flex items-center gap-1">
              <Calendar className="h-3 w-3" />
              {safeFormat(res.reserved_at, 'd MMM yyyy')}
            </span>
            <span className="text-muted-foreground/40">•</span>
            <span>{res.reservation_type === 'temporary' ? 'Temporară' : 'Cu avans'}</span>
            {res.agent?.full_name && (
              <>
                <span className="text-muted-foreground/40">•</span>
                <span className="text-primary">{res.agent.full_name}</span>
              </>
            )}
            {res.reservation_type === 'deposit' && res.deposit_amount != null && (
              <>
                <span className="text-muted-foreground/40">•</span>
                <span>Avans: {fmt(res.deposit_amount, 'RON')}</span>
              </>
            )}
          </div>
        </div>

        {/* Right side: badge + hover actions */}
        <div className="flex items-center gap-1">
          {!isActive && (
            <Badge
              variant="outline"
              className={`text-xs px-1.5 py-0 pointer-events-none shrink-0 ${statusBadge.className}`}
            >
              {statusBadge.label}
            </Badge>
          )}
          {(onEdit || onCancel) && (
            <div className="flex gap-0.5 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
              {onEdit && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  onClick={(e) => {
                    e.stopPropagation();
                    onEdit();
                  }}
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
                  onClick={(e) => {
                    e.stopPropagation();
                    onCancel();
                  }}
                  title="Anulează rezervarea"
                >
                  <Trash2 className="h-3.5 w-3.5 text-destructive" />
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

export function CarReservationsTab({
  car,
  onCancelReservations,
  onUpdateReservation,
  onReserve,
}: CarReservationsTabProps) {
  const { activeReservations, pastReservations, isLoading } = useCarReservationsByCar(car.id);
  const { unreserveCarRpc } = useCarReservationMutations();

  const [editingRes, setEditingRes] = useState<CarReservation | null>(null);
  const [cancellingRes, setCancellingRes] = useState<CarReservation | null>(null);
  const [isCancelling, setIsCancelling] = useState(false);
  const [viewRes, setViewRes] = useState<CarReservation | null>(null);

  // Cele trei ferestre se DESENEAZĂ din ținta înghețată. Radix le ține montate
  // ~150 ms cât ține animația de dispariție, iar în milisecundele alea ținta e
  // deja goală: numele clientului dispare din „Anulezi rezervarea lui X?", iar
  // ferestrele de editare/vizualizare se sting brusc, fără animație, fiindcă
  // fac `if (!reservation) return null`. Ce se EXECUTĂ rămâne pe ținta vie.
  const editareaDesenata = useTintaFerestrei(editingRes);
  const anulareaDesenata = useTintaFerestrei(cancellingRes);
  const vizualizareaDesenata = useTintaFerestrei(viewRes);

  // Sort: active by expiry ascending, past by released_at descending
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
      if (onCancelReservations) {
        await onCancelReservations([
          { car_id: cancellingRes.car_id, customer_id: cancellingRes.customer_id },
        ]);
      } else {
        await unreserveCarRpc.mutateAsync({
          p_car_id: cancellingRes.car_id,
          p_new_status: 'available',
        });
        toast.success('Rezervare anulată!');
      }
    } catch {
      toast.error('Eroare la anularea rezervării');
    } finally {
      setIsCancelling(false);
      setCancellingRes(null);
    }
  };

  return (
    <>
      <div className="rounded-xl border border-border bg-card p-5">
        {/* Header */}
        <div className="flex items-center justify-between mb-4 h-8">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <Lock className="h-4 w-4 text-primary" />
            Rezervări
          </h3>
          {onReserve && (
            <Button size="xs" onClick={onReserve}>
              <Plus className="h-3.5 w-3.5 mr-1" />
              Rezervare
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
        reservation={editareaDesenata}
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
                {anulareaDesenata ? getCustomerLabel(anulareaDesenata) : ''}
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
        reservation={vizualizareaDesenata}
        context="car"
      />
    </>
  );
}
