import {
  ArrowLeft,
  Check,
  ChevronDown,
  ClipboardList,
  Copy,
  FileText,
  GitCompareArrows,
  Key,
  MoreVertical,
  Pencil,
  Share2,
  Trash2,
  UserPlus,
  Zap,
} from 'lucide-react';
import { useCallback, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import type { Car } from '@/hooks/useCars';
import { cn } from '@/lib/utils';

interface CarDetailHeaderProps {
  car: Car;
  onStatusChange: (carId: string, status: string) => void;
  onReserve?: () => void;
  onCreateDocument?: () => void;
  onAddTestDrive?: () => void;
  onAddTask: () => void;
  onShare: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onCompare: () => void;
  isUpdating?: boolean;
  carSale?: {
    id: string;
    status: string;
    customer?: {
      first_name?: string;
      last_name?: string;
      company_name?: string;
      customer_type?: string;
    } | null;
  } | null;
  activePipelineDeals?: {
    id: string;
    deal_name: string;
    stage: string;
    expected_price: number;
    customer?: {
      first_name?: string;
      last_name?: string;
      company_name?: string;
      customer_type?: string;
    } | null;
  }[];
  activeReservation?: {
    customer_id?: string | null;
    customer?: {
      first_name?: string;
      last_name?: string;
      company_name?: string;
      customer_type?: string;
    } | null;
  } | null;
  onCancelReservation?: () => void;
}

const STATUSES = [
  { value: 'available', label: 'Disponibil', color: 'bg-green-500' },
  { value: 'reserved', label: 'Rezervat', color: 'bg-yellow-500' },
  { value: 'in_transit', label: 'Pe drum', color: 'bg-purple-500' },
  { value: 'in_compliance', label: 'Conformizare', color: 'bg-sky-500' },
  { value: 'sold', label: 'Vândut', color: 'bg-red-500' },
];

const statusTriggerColors: Record<string, string> = {
  'bg-green-500':
    'bg-green-100 text-green-700 border-green-200 hover:bg-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800',
  'bg-yellow-500':
    'bg-yellow-100 text-yellow-700 border-yellow-200 hover:bg-yellow-200 dark:bg-yellow-950 dark:text-yellow-300 dark:border-yellow-800',
  'bg-purple-500':
    'bg-purple-100 text-purple-700 border-purple-200 hover:bg-purple-200 dark:bg-purple-950 dark:text-purple-300 dark:border-purple-800',
  'bg-sky-500':
    'bg-sky-100 text-sky-700 border-sky-200 hover:bg-sky-200 dark:bg-sky-950 dark:text-sky-300 dark:border-sky-800',
  'bg-red-500':
    'bg-red-100 text-red-700 border-red-200 hover:bg-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800',
};

function getCustomerDisplayName(
  customer?: {
    first_name?: string;
    last_name?: string;
    company_name?: string;
    customer_type?: string;
  } | null
): string {
  if (!customer) return '—';
  if (customer.customer_type === 'company') return customer.company_name || '—';
  return `${customer.first_name || ''} ${customer.last_name || ''}`.trim() || '—';
}

export function CarDetailHeader({
  car,
  onStatusChange,
  onReserve,
  onCreateDocument,
  onAddTestDrive,
  onAddTask,
  onShare,
  onEdit,
  onDelete,
  onCompare,
  isUpdating,
  carSale,
  activePipelineDeals = [],
  activeReservation,
  onCancelReservation,
}: CarDetailHeaderProps) {
  const navigate = useNavigate();

  // VIN copy state
  const [vinCopied, setVinCopied] = useState(false);
  const vinTimeoutRef = useRef<ReturnType<typeof setTimeout>>();

  const handleCopyVIN = useCallback(async () => {
    if (!car.vin) return;
    try {
      await navigator.clipboard.writeText(car.vin);
      setVinCopied(true);
      toast.success('VIN copiat', { description: car.vin });
      if (vinTimeoutRef.current) clearTimeout(vinTimeoutRef.current);
      vinTimeoutRef.current = setTimeout(() => setVinCopied(false), 2000);
    } catch {
      toast.error('Nu s-a putut copia');
    }
  }, [car.vin]);

  const currentStatus = STATUSES.find((s) => s.value === car.status) ?? STATUSES[0];

  return (
    <div className="sticky top-0 z-10 bg-background px-3 md:px-6 pt-3 md:pt-6 pb-3 md:pb-5 border-b border-border/40 flex flex-col gap-3">
      {/* ── Header row ── */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {/* Identity */}
        <div className="flex items-center gap-2 min-w-0">
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 shrink-0"
            onClick={() => navigate('/cars')}
            aria-label="Înapoi la mașini"
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <h1 className="text-xl font-bold truncate">
            {car.make} {car.model}
          </h1>
        </div>

        {/* Actions — grouped right */}
        <div className="flex items-center gap-2 shrink-0">
          {/* VIN copy */}
          {car.vin && (
            <Button
              variant="ghost"
              size="sm"
              className={cn(
                'h-8 text-xs font-mono gap-1.5 transition-colors',
                vinCopied && 'text-green-600'
              )}
              onClick={handleCopyVIN}
            >
              {vinCopied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{car.vin}</span>
              <span className="sm:hidden">VIN</span>
            </Button>
          )}

          <Separator orientation="vertical" className="h-5 mx-1" />

          {/* Status select */}
          <Select
            value={car.status ?? 'available'}
            onValueChange={(value) => {
              onStatusChange(car.id, value);
              const newStatus = STATUSES.find((s) => s.value === value);
              if (newStatus) {
                toast.success('Status actualizat', { description: newStatus.label });
              }
            }}
            disabled={isUpdating}
          >
            <SelectTrigger
              className={cn(
                'w-[140px] h-8 text-sm px-3 gap-1.5 border rounded-md font-medium whitespace-nowrap',
                statusTriggerColors[currentStatus.color]
              )}
              aria-label="Status mașină"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {STATUSES.map((s) => (
                <SelectItem key={s.value} value={s.value}>
                  {s.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {/* Acțiuni dropdown */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="h-8 text-sm gap-1.5">
                <Zap className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Acțiuni</span>
                <ChevronDown className="h-3 w-3 text-muted-foreground" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              {car.status !== 'sold' && (
                <>
                  <DropdownMenuItem className="gap-2 text-sm" onSelect={() => onReserve?.()}>
                    <UserPlus className="h-3.5 w-3.5" />
                    Rezervă mașină
                  </DropdownMenuItem>
                  <DropdownMenuItem className="gap-2 text-sm" onSelect={() => onAddTestDrive?.()}>
                    <Key className="h-3.5 w-3.5" />
                    Programează Test Drive
                  </DropdownMenuItem>
                </>
              )}
              <DropdownMenuItem className="gap-2 text-sm" onSelect={onAddTask}>
                <ClipboardList className="h-3.5 w-3.5" />
                Adaugă Task
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem className="gap-2 text-sm" onSelect={() => onCreateDocument?.()}>
                <FileText className="h-3.5 w-3.5" />
                Generare Document
              </DropdownMenuItem>
              <DropdownMenuItem className="gap-2 text-sm" onSelect={onShare}>
                <Share2 className="h-3.5 w-3.5" />
                Distribuie
              </DropdownMenuItem>
              <DropdownMenuItem className="gap-2 text-sm" onSelect={onCompare}>
                <GitCompareArrows className="h-3.5 w-3.5" />
                Comparație
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Edit */}
          <Button variant="default" size="sm" className="h-8 text-sm gap-1.5" onClick={onEdit}>
            <Pencil className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Editează</span>
          </Button>

          {/* More / Delete */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="h-8 w-8">
                <MoreVertical className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                className="gap-2 text-sm text-destructive focus:text-destructive"
                onSelect={onDelete}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Șterge mașină
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* ── Contextual alerts ── */}
      <div className="flex flex-col gap-2 empty:hidden">
        {/* Reservation banner */}
        {car.status === 'reserved' && activeReservation && (
          <div className="flex items-center gap-2 rounded-md bg-yellow-50 border border-yellow-200 px-3 py-2 text-sm dark:bg-yellow-950/50 dark:border-yellow-800">
            <span className="font-medium text-yellow-700 dark:text-yellow-300">
              Rezervat pentru{' '}
              {activeReservation.customer_id ? (
                <Link
                  to={`/customers/${activeReservation.customer_id}`}
                  className="underline hover:no-underline"
                >
                  {getCustomerDisplayName(activeReservation.customer)}
                </Link>
              ) : (
                getCustomerDisplayName(activeReservation.customer)
              )}
            </span>
            {onCancelReservation && (
              <Button
                variant="ghost"
                size="sm"
                className="h-6 text-xs ml-auto text-yellow-700 hover:text-yellow-900 dark:text-yellow-300"
                onClick={onCancelReservation}
              >
                Anulează rezervarea
              </Button>
            )}
          </div>
        )}

        {/* Internal notes */}
        {car.notes && (
          <div className="rounded-md bg-amber-50 border border-amber-200 px-3 py-2 text-sm dark:bg-amber-950/50 dark:border-amber-800">
            <span className="font-medium text-amber-700 dark:text-amber-300">Note interne: </span>
            <span className="text-amber-600 dark:text-amber-400">{car.notes}</span>
          </div>
        )}

        {/* Inspection notes */}
        {car.inspection_notes && (
          <div className="rounded-md bg-orange-50 border border-orange-200 px-3 py-2 text-sm dark:bg-orange-950/50 dark:border-orange-800">
            <span className="font-medium text-orange-700 dark:text-orange-300">
              Note inspecție:{' '}
            </span>
            <span className="text-orange-600 dark:text-orange-400">{car.inspection_notes}</span>
          </div>
        )}
      </div>
    </div>
  );
}
