import {
  Car as CarIcon,
  CarFront,
  Copy,
  Eye,
  FileText,
  GitCompareArrows,
  Handshake,
  History,
  ImageIcon,
  MoreVertical,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  UserPlus,
  Wrench,
} from 'lucide-react';
import { useRef, useState } from 'react';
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
import { useCompare } from '@/contexts/CompareContext';
import type { Car } from '@/hooks/useCars';
import { cn } from '@/lib/utils';
import { CarStatusBadge } from './CarStatusBadge';
import { ItpRcaAlerts } from './ItpRcaBadge';

interface CarsGridViewProps {
  cars: Car[];
  isLoading: boolean;
  onViewDetails: (car: Car) => void;
  onEdit: (car: Car) => void;
  onDelete: (car: Car) => void;
  onReserve?: (car: Car) => void;
  onStatusChange?: (car: Car, status: string) => void;
  onCreateDocument?: (car: Car, type?: string) => void;
  onAdd?: () => void;
}

const ITEMS_PER_PAGE = 20;

const STATUS_OPTIONS = [
  { value: 'available', label: 'Disponibil' },
  { value: 'reserved', label: 'Rezervat' },
  { value: 'in_compliance', label: 'Conformizare' },
  { value: 'in_transit', label: 'Pe drum' },
  { value: 'sold', label: 'Vândut' },
];

export const CarsGridView = ({
  cars,
  isLoading,
  onViewDetails,
  onEdit,
  onDelete,
  onReserve,
  onStatusChange,
  onCreateDocument,
  onAdd,
}: CarsGridViewProps) => {
  const [currentPage, setCurrentPage] = useState(1);
  const gridRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  const goToPage = (page: number) => {
    setCurrentPage(page);
    gridRef.current?.closest('main')?.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const { addCar, isSelected, canAddMore } = useCompare();

  const totalPages = Math.ceil(cars.length / ITEMS_PER_PAGE);
  const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
  const paginatedCars = cars.slice(startIndex, startIndex + ITEMS_PER_PAGE);

  const formatPrice = (price: number | null) => {
    if (!price) return '—';
    return new Intl.NumberFormat('ro-RO', {
      style: 'currency',
      currency: 'EUR',
      maximumFractionDigits: 0,
    }).format(price);
  };

  const getDaysInStock = (createdAt: string | null) => {
    if (!createdAt) return { days: 0, label: '—' };
    const days = Math.floor((Date.now() - new Date(createdAt).getTime()) / (1000 * 60 * 60 * 24));
    return { days, label: `${days} zile` };
  };

  const getAgeColorClass = (days: number): string => {
    if (days <= 30) return 'text-green-600';
    if (days <= 60) return 'text-yellow-600';
    if (days <= 90) return 'text-orange-500';
    return 'text-red-600';
  };

  const handleAddToCompare = (car: Car, e: React.MouseEvent) => {
    e.stopPropagation();
    const added = addCar(car.id);
    if (added) {
      toast.success(`${car.make} ${car.model} adăugat la comparație`);
    } else {
      toast.error(
        isSelected(car.id) ? 'Mașina este deja în comparație.' : 'Ai atins limita de 4 mașini.'
      );
    }
  };

  if (!isLoading && cars.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <div className="rounded-full bg-muted p-4">
          <CarIcon className="h-12 w-12 text-muted-foreground" />
        </div>
        <h3 className="mt-4 text-lg font-semibold">Nu există mașini în inventar</h3>
        <p className="mt-1 text-sm text-muted-foreground">Adaugă prima mașină pentru a începe.</p>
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
          const { days, label } = getDaysInStock(car.invoice_date || car.created_at);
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
                      {car.status === 'available' && onReserve && (
                        <DropdownMenuItem
                          onClick={(e) => {
                            e.stopPropagation();
                            onReserve(car);
                          }}
                        >
                          <UserPlus className="h-4 w-4 mr-2" />
                          Rezervă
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
                      <DropdownMenuItem
                        onClick={(e) => handleAddToCompare(car, e)}
                        disabled={isSelected(car.id) || !canAddMore}
                      >
                        <GitCompareArrows className="h-4 w-4 mr-2" />
                        {isSelected(car.id) ? 'În comparație' : 'Compară'}
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(`/pipeline/deals/new?carId=${car.id}`);
                        }}
                      >
                        <Handshake className="h-4 w-4 mr-2" />
                        Crează deal
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(`/test-drives/new?carId=${car.id}`);
                        }}
                      >
                        <CarFront className="h-4 w-4 mr-2" />
                        Programează test drive
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(`/service/new?carId=${car.id}`);
                        }}
                      >
                        <Wrench className="h-4 w-4 mr-2" />
                        Adaugă la service
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(`/service?carId=${car.id}`);
                        }}
                      >
                        <History className="h-4 w-4 mr-2" />
                        Vezi istoric service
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
                    {formatPrice(car.list_price)}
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
                  compact
                />

                <div className="text-xs text-muted-foreground">Stoc #{car.stock_number}</div>
              </div>
            </div>
          );
        })}
      </div>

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
    </div>
  );
};
