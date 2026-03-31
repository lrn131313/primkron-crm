import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import {
  Banknote,
  Calendar,
  Car,
  CircleDot,
  Clock,
  ExternalLink,
  FileText,
  type LucideIcon,
  Tag,
  User,
  XCircle,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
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

const formatCurrency = (price: number) =>
  new Intl.NumberFormat('ro-RO', {
    style: 'currency',
    currency: 'RON',
    minimumFractionDigits: 0,
  }).format(price);

function getCarLabel(res: CarReservation): string {
  if (!res.car) return 'Mașină nespecificată';
  return `${res.car.make} ${res.car.model}${res.car.year ? ` (${res.car.year})` : ''}`;
}

function getCustomerLabel(res: CarReservation): string {
  if (!res.customer) return 'Rezervare generală';
  const c = res.customer;
  if (c.customer_type === 'business') return c.company_name || '—';
  return `${c.first_name || ''} ${c.last_name || ''}`.trim() || '—';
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
  /** 'customer' = shown on customer page (title = car), 'car' = shown on car page (title = customer) */
  context?: 'customer' | 'car';
}

export function ReservationViewDialog({
  open,
  onOpenChange,
  reservation: res,
  context = 'customer',
}: ReservationViewDialogProps) {
  if (!res) return null;

  const status = getStatusInfo(res);
  const isActive = !res.released_at;
  const isTemporaryActive = isActive && res.reservation_type === 'temporary';

  const carDescription = [
    res.car?.stock_number ? `Stoc: ${res.car.stock_number}` : null,
    res.car?.vin ? `VIN: ${res.car.vin}` : null,
  ]
    .filter(Boolean)
    .join(' | ');

  const navigate = useNavigate();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader className="pb-0">
          <DialogTitle className="text-lg font-bold leading-snug">
            {context === 'car' ? (
              res.customer_id ? (
                <button
                  type="button"
                  className="inline items-baseline text-primary hover:underline cursor-pointer"
                  onClick={() => {
                    onOpenChange(false);
                    navigate(`/customers/${res.customer_id}`);
                  }}
                >
                  {getCustomerLabel(res)}{' '}
                  <ExternalLink className="inline h-3.5 w-3.5 shrink-0 align-baseline" />
                </button>
              ) : (
                <span>{getCustomerLabel(res)}</span>
              )
            ) : (
              <button
                type="button"
                className="inline items-baseline text-primary hover:underline cursor-pointer"
                onClick={() => {
                  onOpenChange(false);
                  navigate(`/cars/${res.car_id}`);
                }}
              >
                {getCarLabel(res)}{' '}
                <ExternalLink className="inline h-3.5 w-3.5 shrink-0 align-baseline" />
              </button>
            )}
          </DialogTitle>
          {carDescription ? (
            <DialogDescription className="text-xs text-muted-foreground">
              {carDescription}
            </DialogDescription>
          ) : (
            <DialogDescription className="sr-only">Detalii rezervare</DialogDescription>
          )}
        </DialogHeader>

        {/* Notes box — like CommunicationLogViewDialog */}
        {res.notes && (
          <div className="rounded-md bg-muted/50 border border-border/60 px-3 py-2.5">
            <p className="text-sm whitespace-pre-wrap">{res.notes}</p>
          </div>
        )}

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

          {/* Agent */}
          <MetadataRow icon={User} label="Agent">
            {res.agent?.full_name ?? null}
          </MetadataRow>

          {/* Expiry (only for temporary active) */}
          <MetadataRow icon={Clock} label="Expiră">
            {isTemporaryActive && res.expires_at
              ? safeFormat(res.expires_at, 'd MMMM yyyy, HH:mm')
              : null}
          </MetadataRow>

          {/* Deposit amount (only for deposit type) */}
          <MetadataRow icon={Banknote} label="Avans">
            {res.reservation_type === 'deposit' && res.deposit_amount != null
              ? formatCurrency(res.deposit_amount)
              : null}
          </MetadataRow>

          {/* Car price */}
          <MetadataRow icon={Car} label="Preț mașină">
            {res.car?.list_price != null ? formatCurrency(res.car.list_price) : null}
          </MetadataRow>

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

        <div className="text-xs text-muted-foreground pt-2 text-right">
          Creat{res.agent?.full_name ? ` de ${res.agent.full_name}` : ''} ·{' '}
          {safeFormat(res.created_at, 'd MMMM yyyy, HH:mm')}
        </div>
      </DialogContent>
    </Dialog>
  );
}
