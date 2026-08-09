import {
  CalendarCheck,
  Car as CarIcon,
  Check,
  ChevronDown,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Handshake,
  ImageIcon,
  MoreVertical,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Share2,
  Trash2,
  UserPlus,
  UserX,
  Wrench,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ListPaginationFooter } from '@/components/ui/list-pagination-footer';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useCurrencyFormat } from '@/contexts/CurrencyContext';
import type { Car } from '@/hooks/useCars';
import { useListPagination } from '@/hooks/useListPagination';
import { cn } from '@/lib/utils';
import { CustomerTypeBadge } from '../customers/CustomerTypeBadge';
import { CarActionsDropdown } from './CarActionsDropdown';
import { CarStatusBadge } from './CarStatusBadge';
import { CarsBatchBar } from './CarsBatchBar';
import { CarsMobileCards } from './CarsMobileCards';
import {
  getAgeColorClass,
  getDaysInStock,
  STATUS_OPTIONS,
  statusTriggerClass,
} from './carListHelpers';
import { ItpRcaAlerts } from './ItpRcaBadge';
import { ShareCarDialog } from './ShareCarDialog';

interface CarsListProps {
  cars: Car[];
  isLoading: boolean;
  /**
   * Câte rânduri există pe SERVER. Subsolul arăta câte s-au ÎNCĂRCAT, iar omul
   * citea „astea sunt toate" — la Maşini scria „din 25" pentru un dealer cu 48.
   */
  serverTotal?: number | null;

  /** Ca lista goală să nu spună „n-ai nicio mașină" când de fapt filtrezi. */
  areFiltreActive?: boolean;
  onViewDetails: (car: Car) => void;
  onEdit: (car: Car) => void;
  onDelete: (car: Car) => void;
  onReserve?: (car: Car) => void;
  onStatusChange?: (car: Car, status: string) => void;
  onCreateDocument?: (car: Car, type?: string) => void;
  onAdd?: () => void;
  selectedIds: Set<string>;
  onSelectionChange: (ids: Set<string>) => void;
  onBatchStatusChange?: (status: string) => void;
  onBatchDelete?: () => void;
  onBatchExport?: () => void;
  /** Infinite-scroll wiring (server keyset pagination) */
  hasMore?: boolean;
  onLoadMore?: () => void;
  isFetchingNextPage?: boolean;
}

export const CarsList = ({
  cars,
  isLoading,
  serverTotal,
  areFiltreActive = false,
  onViewDetails,
  onEdit,
  onDelete,
  onReserve,
  onStatusChange,
  onCreateDocument,
  onAdd,
  selectedIds,
  onSelectionChange,
  onBatchStatusChange,
  onBatchDelete,
  onBatchExport,
  hasMore,
  onLoadMore,
  isFetchingNextPage,
}: CarsListProps) => {
  const [reservationCar, setReservationCar] = useState<Car | null>(null);
  const [shareCar, setShareCar] = useState<Car | null>(null);
  const tableRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);

  const {
    page,
    totalPages,
    startIndex,
    pageSize,
    totalCount,
    paginated: paginatedCars,
    goToPage: setPage,
  } = useListPagination(cars);

  const goToPage = (next: number) => {
    setPage(next);
    tableRef.current?.closest('main')?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // INV-pagination: IntersectionObserver on sentinel — auto-loads next server
  // page when user scrolls near the bottom. Without this the list is capped
  // at the first page from useCarsPaginated. Mirrors CustomersList:77-92.
  useEffect(() => {
    if (!onLoadMore || !hasMore || isFetchingNextPage) return;
    const sentinel = sentinelRef.current;
    if (!sentinel) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) onLoadMore();
      },
      { rootMargin: '300px' }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [onLoadMore, hasMore, isFetchingNextPage]);

  const toggleSelect = (id: string) => {
    const next = new Set(selectedIds);
    next.has(id) ? next.delete(id) : next.add(id);
    onSelectionChange(next);
  };
  const allPageSelected = useMemo(
    () => paginatedCars.length > 0 && paginatedCars.every((c) => selectedIds.has(c.id)),
    [paginatedCars, selectedIds]
  );
  const someSelected = useMemo(
    () => selectedIds.size > 0 && !allPageSelected,
    [selectedIds, allPageSelected]
  );
  const toggleAll = () => {
    if (allPageSelected) {
      const pageIds = new Set(paginatedCars.map((c) => c.id));
      onSelectionChange(new Set([...selectedIds].filter((id) => !pageIds.has(id))));
    } else {
      onSelectionChange(new Set([...selectedIds, ...paginatedCars.map((c) => c.id)]));
    }
  };

  const fmt = useCurrencyFormat();
  const [copiedVinId, setCopiedVinId] = useState<string | null>(null);
  const copyTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (copyTimeoutRef.current) clearTimeout(copyTimeoutRef.current);
    },
    []
  );

  const handleCopyVIN = (car: Car, e: React.MouseEvent) => {
    e.stopPropagation();
    if (car.vin) {
      if (navigator.clipboard?.writeText) {
        navigator.clipboard
          .writeText(car.vin)
          .then(() => {
            toast.success(`VIN copiat: ${car.vin}`);
            setCopiedVinId(car.id);
            if (copyTimeoutRef.current) clearTimeout(copyTimeoutRef.current);
            copyTimeoutRef.current = setTimeout(() => {
              setCopiedVinId((current) => (current === car.id ? null : current));
              copyTimeoutRef.current = null;
            }, 2000);
          })
          .catch(() => toast.error('Eroare: Nu am putut copia VIN-ul'));
      } else {
        toast.error('Clipboard indisponibil (necesită HTTPS)');
      }
    }
  };

  if (!isLoading && cars.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <div className="rounded-full bg-muted p-4">
          <CarIcon className="h-12 w-12 text-muted-foreground" />
        </div>
        <h3 className="mt-4 text-lg font-semibold">
          {areFiltreActive
            ? 'Nicio mașină nu corespunde filtrelor'
            : 'Nu există mașini în inventar'}
        </h3>
        <p className="mt-1 text-sm text-muted-foreground">
          {areFiltreActive
            ? 'Ai mașini în inventar, dar niciuna nu trece de filtrele puse acum.'
            : 'Adaugă prima mașină pentru a începe.'}
        </p>
        {onAdd && (
          <Button className="mt-4" onClick={onAdd}>
            <Plus className="mr-2 h-4 w-4" />
            Adaugă mașină
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4" ref={tableRef}>
      {/* Mobile & Tablet: Card view */}
      <CarsMobileCards
        cars={paginatedCars}
        selectedIds={selectedIds}
        onToggleSelect={toggleSelect}
        onViewDetails={onViewDetails}
        onEdit={onEdit}
        onDelete={onDelete}
        onReserve={onReserve}
        onStatusChange={onStatusChange}
        onCreateDocument={onCreateDocument}
        onShowReservation={setReservationCar}
        onShare={setShareCar}
        onCopyVIN={handleCopyVIN}
      />

      {/* Desktop: Table view */}
      <div className="hidden lg:block rounded-md border overflow-auto bg-white dark:bg-background">
        <Table className="table-fixed w-full">
          <colgroup>
            <col style={{ width: '3%' }} />
            <col style={{ width: '25%' }} />
            <col style={{ width: '14%' }} />
            <col style={{ width: '9%' }} />
            <col style={{ width: '12%' }} />
            <col style={{ width: '13%' }} />
            <col style={{ width: '16%' }} />
            <col style={{ width: '8%' }} />
          </colgroup>
          <TableHeader className="sticky top-0 z-10">
            <TableRow className="bg-muted/40 dark:bg-muted/40 [&>th]:py-1.5 [&>th]:text-[12.5px]">
              <TableHead>
                <Checkbox
                  checked={allPageSelected ? true : someSelected ? 'indeterminate' : false}
                  onCheckedChange={toggleAll}
                  aria-label="Selectează toate mașinile"
                />
              </TableHead>
              {someSelected || allPageSelected ? (
                <TableHead colSpan={7}>
                  <CarsBatchBar
                    selectedCount={selectedIds.size}
                    onClearSelection={() => onSelectionChange(new Set())}
                    onBatchStatusChange={onBatchStatusChange}
                    onBatchDelete={onBatchDelete}
                    onBatchExport={onBatchExport}
                  />
                </TableHead>
              ) : (
                <>
                  <TableHead className="text-xs uppercase tracking-wider">Mașină</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider">An / KM</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider">Stoc</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider">ITP/RCA</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider">Preț</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider">Status</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider">Acțiuni</TableHead>
                </>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {paginatedCars.map((car) => (
              <TableRow
                key={car.id}
                className={cn(
                  'h-[57px] bg-white dark:bg-background hover:bg-muted/50 [&>td]:py-2 even:bg-muted/30',
                  selectedIds.has(car.id) && 'bg-primary/5'
                )}
              >
                <TableCell className="pl-4 pr-2" onClick={(e) => e.stopPropagation()}>
                  <Checkbox
                    checked={selectedIds.has(car.id)}
                    onCheckedChange={() => toggleSelect(car.id)}
                  />
                </TableCell>
                <TableCell className="text-xs font-medium">
                  <div className="flex items-center gap-2.5">
                    {car.primary_image_url ? (
                      <img
                        src={car.primary_image_url}
                        alt={`${car.make} ${car.model}`}
                        className="h-10 w-10 rounded object-cover object-center shrink-0"
                      />
                    ) : (
                      <div className="h-10 w-10 rounded bg-muted flex items-center justify-center shrink-0">
                        <ImageIcon className="h-4 w-4 text-muted-foreground" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="truncate">
                        <button
                          type="button"
                          className="text-left bg-transparent border-none p-0 cursor-pointer hover:underline inline"
                          onClick={(e) => {
                            e.stopPropagation();
                            onViewDetails(car);
                          }}
                        >
                          <span className="font-medium">{car.make}</span>{' '}
                          <span className="text-muted-foreground">{car.model}</span>
                        </button>
                        {car.trim && (
                          <span className="text-muted-foreground text-xs ml-1">({car.trim})</span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 text-xs text-muted-foreground truncate">
                        {car.vin && (
                          <span className="inline-flex items-center gap-0.5 font-mono">
                            <span className="truncate max-w-[120px]">{car.vin}</span>
                            <button
                              onClick={(e) => handleCopyVIN(car, e)}
                              className="inline-flex items-center justify-center h-5 w-5 rounded hover:bg-primary/15 hover:text-primary transition-colors shrink-0"
                              title="Copiază VIN"
                              aria-label="Copiază VIN"
                            >
                              {copiedVinId === car.id ? (
                                <Check className="h-3 w-3 text-green-600 dark:text-green-400" />
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                            </button>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </TableCell>
                <TableCell className="text-xs">
                  <span>{car.year}</span>
                  <span className="text-muted-foreground"> / </span>
                  <span className="text-muted-foreground">
                    {car.mileage != null ? `${car.mileage.toLocaleString('ro-RO')} km` : '—'}
                  </span>
                </TableCell>
                <TableCell className="text-xs">
                  {(() => {
                    const { days, label } = getDaysInStock(car.invoice_date);
                    return (
                      <span className={cn('font-medium', getAgeColorClass(days))}>{label}</span>
                    );
                  })()}
                </TableCell>
                <TableCell>
                  <ItpRcaAlerts
                    itpExpiryDate={car.itp_expiry_date}
                    rcaExpiryDate={car.rca_expiry_date}
                    inline
                    hideOk
                  />
                </TableCell>
                <TableCell className="font-medium text-xs truncate">
                  {fmt(car.list_price, 'EUR', { zeroCaLiniuta: true })}
                </TableCell>
                <TableCell onClick={(e) => e.stopPropagation()}>
                  {onStatusChange ? (
                    <Select
                      value={car.status || 'available'}
                      onValueChange={(val) => onStatusChange(car, val)}
                    >
                      <SelectTrigger
                        className={cn(
                          'h-7 w-auto min-w-[170px] text-xs md:text-xs font-medium px-2.5 py-1 [&>span]:line-clamp-none',
                          statusTriggerClass(car.status)
                        )}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="[&_*]:!text-xs">
                        {STATUS_OPTIONS.map((o) => (
                          <SelectItem key={o.value} value={o.value} className="text-xs py-1 pl-6">
                            {o.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <CarStatusBadge status={car.status} />
                  )}
                </TableCell>
                <TableCell>
                  <div className="flex items-center gap-0.5">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7"
                      title="Detalii"
                      onClick={(e) => {
                        e.stopPropagation();
                        onViewDetails(car);
                      }}
                    >
                      <Eye className="h-3.5 w-3.5 text-muted-foreground" />
                    </Button>
                    <CarActionsDropdown
                      car={car}
                      onViewDetails={onViewDetails}
                      onEdit={onEdit}
                      onDelete={onDelete}
                      onReserve={onReserve}
                      onStatusChange={onStatusChange}
                      onCreateDocument={onCreateDocument}
                      onShowReservation={setReservationCar}
                      onCopyVIN={handleCopyVIN}
                      onShare={setShareCar}
                    />
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Infinite-scroll sentinel + loading indicator */}
      {hasMore && <div ref={sentinelRef} aria-hidden="true" className="h-px" />}
      {isFetchingNextPage && (
        <p className="text-center text-sm text-muted-foreground py-2">Se încarcă…</p>
      )}

      {/* Pagination */}
      <ListPaginationFooter
        page={page}
        totalPages={totalPages}
        totalCount={totalCount}
        serverTotal={serverTotal}
        startIndex={startIndex}
        pageSize={pageSize}
        itemLabel={{ singular: 'mașină', plural: 'mașini' }}
        onPageChange={goToPage}
      />
      {/* Reservation info dialog */}
      <Dialog open={!!reservationCar} onOpenChange={(open) => !open && setReservationCar(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Detalii rezervare</DialogTitle>
          </DialogHeader>
          {reservationCar && (
            <div className="space-y-3">
              <div>
                <p className="text-sm text-muted-foreground">Mașină</p>
                <p className="font-medium">
                  {reservationCar.make} {reservationCar.model} {reservationCar.year}
                </p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Tip rezervare</p>
                {reservationCar.reserved_customer ? (
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-medium">Client:</span>
                    <Link
                      to={`/clienti/${reservationCar.reserved_customer.id}`}
                      className="inline-flex items-center gap-1.5 text-primary hover:underline font-medium"
                      onClick={() => setReservationCar(null)}
                    >
                      {reservationCar.reserved_customer.customer_type === 'business'
                        ? reservationCar.reserved_customer.company_name ||
                          [
                            reservationCar.reserved_customer.first_name,
                            reservationCar.reserved_customer.last_name,
                          ]
                            .filter(Boolean)
                            .join(' ')
                        : [
                            reservationCar.reserved_customer.first_name,
                            reservationCar.reserved_customer.last_name,
                          ]
                            .filter(Boolean)
                            .join(' ')}
                      <ExternalLink className="h-3.5 w-3.5" />
                    </Link>
                    <CustomerTypeBadge type={reservationCar.reserved_customer.customer_type} />
                  </div>
                ) : (
                  <p className="font-medium">Rezervare generală</p>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
      {/* Share dialog */}
      {shareCar && (
        <ShareCarDialog
          car={shareCar}
          open={!!shareCar}
          onOpenChange={(open) => !open && setShareCar(null)}
        />
      )}
    </div>
  );
};
