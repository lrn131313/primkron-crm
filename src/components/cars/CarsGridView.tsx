import {
  CalendarCheck,
  Car as CarIcon,
  Check,
  Copy,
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
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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
import { useCurrencyFormat } from '@/contexts/CurrencyContext';
import type { Car } from '@/hooks/useCars';
import { cn } from '@/lib/utils';
import { CarStatusBadge } from './CarStatusBadge';
import { getAgeColorClass, getDaysInStock } from './carListHelpers';
import { ItpRcaAlerts } from './ItpRcaBadge';
import { ShareCarDialog } from './ShareCarDialog';

interface CarsGridViewProps {
  cars: Car[];
  isLoading: boolean;
  /** Câte rânduri există pe SERVER — vezi `ListPaginationFooter`. */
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
  /** Infinite-scroll wiring (server keyset pagination) */
  hasMore?: boolean;
  onLoadMore?: () => void;
  isFetchingNextPage?: boolean;
}

const ITEMS_PER_PAGE = 20;

const STATUS_OPTIONS = [
  { value: 'available', label: 'Disponibil' },
  { value: 'reserved', label: 'Rezervat' },
  { value: 'in_compliance', label: 'Conformizare' },
  { value: 'in_transit', label: 'Pe drum' },
  { value: 'sold_pending', label: 'Vânzare în curs' },
  { value: 'sold', label: 'Vândut' },
];

const CopyableVin = ({ vin }: { vin: string }) => {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="flex items-center gap-1 text-xs text-muted-foreground font-mono truncate hover:text-foreground transition-colors"
      onClick={(e) => {
        e.stopPropagation();
        navigator.clipboard
          .writeText(vin)
          .then(() => {
            toast.success('VIN copiat');
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          })
          .catch(() => toast.error('Nu s-a putut copia'));
      }}
      title="Click pentru a copia VIN"
    >
      <span className="truncate">{vin}</span>
      {copied ? (
        <Check className="h-3 w-3 shrink-0 text-green-600 dark:text-green-400" />
      ) : (
        <Copy className="h-3 w-3 shrink-0 text-muted-foreground" />
      )}
    </button>
  );
};

export const CarsGridView = ({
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
  hasMore,
  onLoadMore,
  isFetchingNextPage,
}: CarsGridViewProps) => {
  const [currentPage, setCurrentPage] = useState(1);
  const [shareCar, setShareCar] = useState<Car | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  const goToPage = (page: number) => {
    setCurrentPage(page);
    gridRef.current?.closest('main')?.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const totalPages = Math.ceil(cars.length / ITEMS_PER_PAGE);
  const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
  const paginatedCars = cars.slice(startIndex, startIndex + ITEMS_PER_PAGE);

  // INV-pagination: IntersectionObserver on sentinel — auto-loads next server
  // page when the user scrolls near the bottom. Mirrors CarsList.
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

  const fmt = useCurrencyFormat();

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
    <div className="space-y-4" ref={gridRef}>
      <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5">
        {paginatedCars.map((car) => {
          const { days, label } = getDaysInStock(car.invoice_date);
          return (
            <div
              key={car.id}
              className="group relative rounded-md border bg-card overflow-hidden transition-shadow"
            >
              {/* Image */}
              <div className="aspect-[4/3] relative bg-muted">
                {car.primary_image_url ? (
                  <img
                    src={car.primary_image_url}
                    alt={`${car.make} ${car.model}`}
                    className="w-full h-full object-cover object-center"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <ImageIcon className="h-12 w-12 text-muted-foreground" />
                  </div>
                )}

                {/* Status badge overlay */}
                <div className="absolute top-2 left-2">
                  <CarStatusBadge status={car.status} />
                </div>

                {/* Actions menu */}
                <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                      <Button
                        variant="secondary"
                        size="icon"
                        className="h-8 w-8 rounded-md bg-black/50 hover:bg-black/70 text-white border-0"
                      >
                        <MoreVertical className="h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      {car.vin && (
                        <DropdownMenuItem
                          onClick={(e) => {
                            e.stopPropagation();
                            navigator.clipboard.writeText(car.vin);
                            toast.success(`VIN copiat: ${car.vin}`);
                          }}
                        >
                          <Copy className="h-4 w-4 mr-2" />
                          Copiază VIN
                        </DropdownMenuItem>
                      )}
                      {car.status === 'available' && onReserve && (
                        <DropdownMenuItem
                          onClick={(e) => {
                            e.stopPropagation();
                            onReserve(car);
                          }}
                        >
                          <UserPlus className="h-4 w-4 mr-2" />
                          Rezervă mașină
                        </DropdownMenuItem>
                      )}
                      {car.status === 'reserved' && (
                        <DropdownMenuItem
                          onClick={(e) => {
                            e.stopPropagation();
                            onViewDetails(car);
                          }}
                        >
                          <CalendarCheck className="h-4 w-4 mr-2" />
                          Vezi rezervarea
                        </DropdownMenuItem>
                      )}
                      {car.status === 'reserved' && car.reserved_customer?.phone && (
                        <DropdownMenuItem
                          onClick={(e) => {
                            e.stopPropagation();
                            window.open(`tel:${car.reserved_customer!.phone}`, '_self');
                          }}
                        >
                          <Phone className="h-4 w-4 mr-2" />
                          Sună clientul
                        </DropdownMenuItem>
                      )}
                      {car.status === 'reserved' && onStatusChange && (
                        <DropdownMenuItem
                          onClick={(e) => {
                            e.stopPropagation();
                            onStatusChange(car, 'available');
                          }}
                        >
                          <UserX className="h-4 w-4 mr-2" />
                          Anulează rezervarea
                        </DropdownMenuItem>
                      )}
                      {onCreateDocument && (
                        <DropdownMenuItem
                          onClick={(e) => {
                            e.stopPropagation();
                            onCreateDocument(car);
                          }}
                        >
                          <FileText className="h-4 w-4 mr-2" />
                          Generare Document
                        </DropdownMenuItem>
                      )}
                      <DropdownMenuItem
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(`/pipeline/oportunitati/nou?carId=${car.id}`);
                        }}
                      >
                        <Handshake className="h-4 w-4 mr-2" />
                        Crează deal
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(`/test-drive/nou?carId=${car.id}`);
                        }}
                      >
                        <CarIcon className="h-4 w-4 mr-2" />
                        Programează test drive
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(`/service/nou?carId=${car.id}`);
                        }}
                      >
                        <Wrench className="h-4 w-4 mr-2" />
                        Adaugă la service
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={(e) => {
                          e.stopPropagation();
                          setShareCar(car);
                        }}
                      >
                        <Share2 className="h-4 w-4 mr-2" />
                        Distribuie
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        onClick={(e) => {
                          e.stopPropagation();
                          onViewDetails(car);
                        }}
                      >
                        <Eye className="h-4 w-4 mr-2" />
                        Detalii
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={(e) => {
                          e.stopPropagation();
                          onEdit(car);
                        }}
                      >
                        <Pencil className="h-4 w-4 mr-2" />
                        Editează
                      </DropdownMenuItem>
                      {onStatusChange && (
                        <DropdownMenuSub>
                          <DropdownMenuSubTrigger onClick={(e) => e.stopPropagation()}>
                            <RefreshCw className="h-4 w-4 mr-2" />
                            Schimbă status
                          </DropdownMenuSubTrigger>
                          <DropdownMenuPortal>
                            <DropdownMenuSubContent>
                              {STATUS_OPTIONS.filter((s) => s.value !== car.status).map(
                                (status) => (
                                  <DropdownMenuItem
                                    key={status.value}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onStatusChange(car, status.value);
                                    }}
                                  >
                                    {status.label}
                                  </DropdownMenuItem>
                                )
                              )}
                            </DropdownMenuSubContent>
                          </DropdownMenuPortal>
                        </DropdownMenuSub>
                      )}
                      <DropdownMenuItem
                        onClick={(e) => {
                          e.stopPropagation();
                          onDelete(car);
                        }}
                        className="text-destructive focus:text-destructive"
                      >
                        <Trash2 className="h-4 w-4 mr-2" />
                        Șterge
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>

                {/* Days in stock badge */}
                <div className="absolute bottom-2 right-2">
                  <Badge variant="secondary" className={cn('text-xs', getAgeColorClass(days))}>
                    {label}
                  </Badge>
                </div>
              </div>

              {/* Card content */}
              <div className="p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3
                    className="font-semibold text-sm truncate cursor-pointer hover:underline"
                    onClick={(e) => {
                      e.stopPropagation();
                      onViewDetails(car);
                    }}
                  >
                    {car.make} {car.model}
                  </h3>
                  <span className="text-sm font-bold text-nowrap">
                    {fmt(car.list_price, 'EUR', { zeroCaLiniuta: true })}
                  </span>
                </div>

                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <span>{car.year}</span>
                  {car.fuel_type && (
                    <>
                      <span>•</span>
                      <span>{car.fuel_type}</span>
                    </>
                  )}
                  {car.mileage && (
                    <>
                      <span>•</span>
                      <span>{new Intl.NumberFormat('ro-RO').format(car.mileage)} km</span>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  {car.transmission && (
                    <span>{car.transmission === 'automatic' ? 'Automată' : 'Manuală'}</span>
                  )}
                  {car.horsepower && (
                    <>
                      <span>•</span>
                      <span>{car.horsepower} CP</span>
                    </>
                  )}
                </div>

                {/* ITP/RCA alerts */}
                <ItpRcaAlerts
                  itpExpiryDate={car.itp_expiry_date}
                  rcaExpiryDate={car.rca_expiry_date}
                  inline
                />

                {car.vin && <CopyableVin vin={car.vin} />}
              </div>
            </div>
          );
        })}
      </div>

      {/* Infinite-scroll sentinel + loading indicator */}
      {hasMore && <div ref={sentinelRef} aria-hidden="true" className="h-px" />}
      {isFetchingNextPage && (
        <p className="text-center text-sm text-muted-foreground py-2">Se încarcă…</p>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex flex-col items-center gap-2 px-2">
          <div className="flex gap-1">
            <Button
              variant="outline"
              size="sm"
              onClick={() => goToPage(Math.max(1, currentPage - 1))}
              disabled={currentPage === 1}
            >
              Anterior
            </Button>
            {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
              let pageNum: number;
              if (totalPages <= 5) {
                pageNum = i + 1;
              } else if (currentPage <= 3) {
                pageNum = i + 1;
              } else if (currentPage >= totalPages - 2) {
                pageNum = totalPages - 4 + i;
              } else {
                pageNum = currentPage - 2 + i;
              }
              return (
                <Button
                  key={pageNum}
                  variant={currentPage === pageNum ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => goToPage(pageNum)}
                >
                  {pageNum}
                </Button>
              );
            })}
            <Button
              variant="outline"
              size="sm"
              onClick={() => goToPage(Math.min(totalPages, currentPage + 1))}
              disabled={currentPage === totalPages}
            >
              Următor
            </Button>
          </div>
          <p className="text-sm text-muted-foreground">
            Afișare {startIndex + 1}-{Math.min(startIndex + ITEMS_PER_PAGE, cars.length)} din{' '}
            {cars.length} mașini
          </p>
        </div>
      )}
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
