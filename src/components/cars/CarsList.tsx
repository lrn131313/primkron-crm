import {
  CalendarCheck,
  Car as CarIcon,
  CarFront,
  Copy,
  ExternalLink,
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
  UserX,
  Wrench,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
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
import { useCompare } from '@/contexts/CompareContext';
import type { Car } from '@/hooks/useCars';
import { cn } from '@/lib/utils';
import { CustomerTypeBadge } from '../customers/CustomerTypeBadge';
import { CarStatusBadge } from './CarStatusBadge';
import { ItpRcaAlerts } from './ItpRcaBadge';

interface CarsListProps {
  cars: Car[];
  isLoading: boolean;
  onViewDetails: (car: Car) => void;
  onEdit: (car: Car) => void;
  onDelete: (car: Car) => void;
  onReserve?: (car: Car) => void;
  onStatusChange?: (car: Car, status: string) => void;
  onCreateDocument?: (car: Car, type?: string) => void;
  onAdd?: () => void;
  selectedIds: Set<string>;
  onSelectionChange: (ids: Set<string>) => void;
}

const ITEMS_PER_PAGE = 20;

const STATUS_OPTIONS = [
  { value: 'available', label: 'Disponibil' },
  { value: 'reserved', label: 'Rezervat' },
  { value: 'in_compliance', label: 'Conformizare' },
  { value: 'in_transit', label: 'Pe drum' },
  { value: 'sold', label: 'Vândut' },
];

const statusTriggerClass = (status: string | null) => {
  switch (status) {
    case 'available':
      return 'bg-green-100 text-green-800 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800';
    case 'reserved':
      return 'bg-yellow-100 text-yellow-800 border-yellow-200 dark:bg-yellow-950 dark:text-yellow-300 dark:border-yellow-800';
    case 'sold':
      return 'bg-red-100 text-red-800 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800';
    case 'in_transit':
      return 'bg-purple-100 text-purple-800 border-purple-200 dark:bg-purple-950 dark:text-purple-300 dark:border-purple-800';
    case 'in_compliance':
      return 'bg-sky-100 text-sky-800 border-sky-200 dark:bg-sky-950 dark:text-sky-300 dark:border-sky-800';
    default:
      return 'bg-green-100 text-green-800 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800';
  }
};

interface CarActionsDropdownProps {
  car: Car;
  onViewDetails: (car: Car) => void;
  onEdit: (car: Car) => void;
  onDelete: (car: Car) => void;
  onReserve?: (car: Car) => void;
  onStatusChange?: (car: Car, status: string) => void;
  onCreateDocument?: (car: Car, type?: string) => void;
  onShowReservation: (car: Car) => void;
  onCopyVIN: (car: Car, e: React.MouseEvent) => void;
  onAddToCompare: (car: Car, e: React.MouseEvent) => void;
  isInCompare: boolean;
  canAddMore: boolean;
  triggerClassName?: string;
}

const CarActionsDropdown = ({
  car,
  onViewDetails,
  onEdit,
  onDelete,
  onReserve,
  onStatusChange,
  onCreateDocument,
  onShowReservation,
  onCopyVIN,
  onAddToCompare,
  isInCompare,
  canAddMore,
  triggerClassName,
}: CarActionsDropdownProps) => {
  const navigate = useNavigate();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
        <Button variant="ghost" size="icon" className={triggerClassName || 'h-8 w-8'}>
          <MoreVertical className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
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
              onShowReservation(car);
            }}
          >
            <CalendarCheck className="h-4 w-4 mr-2" />
            Vezi rezervarea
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
        {car.vin && (
          <DropdownMenuItem onClick={(e) => onCopyVIN(car, e)}>
            <Copy className="h-4 w-4 mr-2" />
            Copiază VIN
          </DropdownMenuItem>
        )}
        <DropdownMenuItem
          onClick={(e) => onAddToCompare(car, e)}
          disabled={isInCompare || !canAddMore}
        >
          <GitCompareArrows className="h-4 w-4 mr-2" />
          {isInCompare ? 'În comparație' : 'Adaugă la comparație'}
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
                {STATUS_OPTIONS.filter((s) => s.value !== car.status).map((status) => (
                  <DropdownMenuItem
                    key={status.value}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (onStatusChange) onStatusChange(car, status.value);
                    }}
                  >
                    {status.label}
                  </DropdownMenuItem>
                ))}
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
  );
};

export const CarsList = ({
  cars,
  isLoading,
  onViewDetails,
  onEdit,
  onDelete,
  onReserve,
  onStatusChange,
  onCreateDocument,
  onAdd,
  selectedIds,
  onSelectionChange,
}: CarsListProps) => {
  const toggleSelect = (id: string) => {
    const next = new Set(selectedIds);
    next.has(id) ? next.delete(id) : next.add(id);
    onSelectionChange(next);
  };
  const allSelected = useMemo(
    () => cars.length > 0 && cars.every((c) => selectedIds.has(c.id)),
    [cars, selectedIds]
  );
  const someSelected = useMemo(
    () => cars.some((c) => selectedIds.has(c.id)) && !allSelected,
    [cars, selectedIds, allSelected]
  );
  const toggleAll = () => {
    if (allSelected) {
      onSelectionChange(new Set());
    } else {
      onSelectionChange(new Set(cars.map((c) => c.id)));
    }
  };

  const [currentPage, setCurrentPage] = useState(1);
  const [reservationCar, setReservationCar] = useState<Car | null>(null);
  const tableRef = useRef<HTMLDivElement>(null);
  const _navigate = useNavigate();

  const totalPages = Math.ceil(cars.length / ITEMS_PER_PAGE);

  useEffect(() => {
    if (currentPage > Math.max(1, totalPages)) {
      setCurrentPage(1);
    }
  }, [totalPages, currentPage]);

  const goToPage = (page: number) => {
    setCurrentPage(page);
    tableRef.current?.closest('main')?.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const { addCar, isSelected, canAddMore } = useCompare();

  const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
  const paginatedCars = useMemo(
    () => cars.slice(startIndex, startIndex + ITEMS_PER_PAGE),
    [cars, startIndex]
  );

  const formatPrice = (price: number | null) => {
    if (price == null) return '—';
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

  const getAgeDotClass = (days: number): string => {
    if (days <= 30) return 'bg-green-500';
    if (days <= 60) return 'bg-yellow-500';
    if (days <= 90) return 'bg-orange-500';
    return 'bg-red-500';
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

  const handleCopyVIN = (car: Car, e: React.MouseEvent) => {
    e.stopPropagation();
    if (car.vin) {
      if (navigator.clipboard?.writeText) {
        navigator.clipboard
          .writeText(car.vin)
          .then(() => toast.success(`VIN copiat: ${car.vin}`))
          .catch(() => toast.error('Eroare: Nu am putut copia VIN-ul'));
      } else {
        toast.error('Clipboard indisponibil (necesită HTTPS)');
      }
    }
  };

  const _handleCreateDocument = (car: Car, type: string | undefined, e: React.MouseEvent) => {
    e.stopPropagation();
    if (onCreateDocument) {
      onCreateDocument(car, type);
    }
  };

  const _handleStatusChange = (car: Car, status: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (onStatusChange) {
      onStatusChange(car, status);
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
    <div className="flex flex-col gap-4 flex-1 min-h-0" ref={tableRef}>
      {/* Mobile & Tablet: Card view */}
      <div className="grid gap-3 lg:hidden">
        {paginatedCars.map((car) => {
          const { days, label } = getDaysInStock(car.invoice_date || car.created_at);
          return (
            <Card
              key={car.id}
              className={cn('p-4', selectedIds.has(car.id) && 'ring-2 ring-primary')}
            >
              <div className="flex items-start gap-3">
                <Checkbox
                  checked={selectedIds.has(car.id)}
                  onCheckedChange={() => toggleSelect(car.id)}
                  onClick={(e) => e.stopPropagation()}
                  className="mt-1 shrink-0"
                />
                {/* Image */}
                {car.primary_image_url ? (
                  <img
                    src={car.primary_image_url}
                    alt={`${car.make} ${car.model}`}
                    className="h-16 w-16 rounded object-cover object-center shrink-0"
                  />
                ) : (
                  <div className="h-16 w-16 rounded bg-muted flex items-center justify-center shrink-0">
                    <ImageIcon className="h-6 w-6 text-muted-foreground" />
                  </div>
                )}

                {/* Info */}
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className="font-medium cursor-pointer hover:underline"
                      onClick={(e) => {
                        e.stopPropagation();
                        onViewDetails(car);
                      }}
                    >
                      {car.make} {car.model}
                    </span>
                    <span className="text-muted-foreground text-sm">({car.year})</span>
                  </div>
                  <div className="text-sm text-muted-foreground">Stoc #{car.stock_number}</div>
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    {onStatusChange ? (
                      <div onClick={(e) => e.stopPropagation()}>
                        <Select
                          value={car.status || 'available'}
                          onValueChange={(val) => onStatusChange(car, val)}
                        >
                          <SelectTrigger
                            className={cn(
                              'h-7 w-[140px] text-xs font-medium',
                              statusTriggerClass(car.status)
                            )}
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {STATUS_OPTIONS.map((o) => (
                              <SelectItem key={o.value} value={o.value}>
                                {o.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    ) : (
                      <CarStatusBadge status={car.status} />
                    )}
                    <span className="font-medium">{formatPrice(car.list_price)}</span>
                  </div>
                  <ItpRcaAlerts
                    itpExpiryDate={car.itp_expiry_date}
                    rcaExpiryDate={car.rca_expiry_date}
                    compact
                  />
                  <div className="flex items-center gap-2 text-sm">
                    <span className={cn('h-2 w-2 rounded-full', getAgeDotClass(days))} />
                    <span className={cn('text-sm', getAgeColorClass(days))}>{label}</span>
                  </div>
                </div>

                {/* Actions */}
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
                  onAddToCompare={handleAddToCompare}
                  isInCompare={isSelected(car.id)}
                  canAddMore={canAddMore}
                  triggerClassName="h-8 w-8 shrink-0"
                />
              </div>
            </Card>
          );
        })}
      </div>

      {/* Desktop: Table view */}
      <div className="hidden lg:block rounded-md border overflow-auto flex-1 min-h-[50vh] bg-white dark:bg-background">
        <Table className="table-fixed w-full">
          <colgroup>
            <col style={{ width: '3%' }} />
            <col style={{ width: '27%' }} />
            <col style={{ width: '8%' }} />
            <col style={{ width: '10%' }} />
            <col style={{ width: '9%' }} />
            <col style={{ width: '11%' }} />
            <col style={{ width: '11%' }} />
            <col style={{ width: '13%' }} />
            <col style={{ width: '8%' }} />
          </colgroup>
          <TableHeader className="sticky top-0 z-10 bg-muted/40 dark:bg-muted/40">
            <TableRow className="bg-muted/40 dark:bg-muted/40 [&>th]:py-1.5 [&>th]:text-[12.5px]">
              <TableHead>
                <Checkbox
                  checked={allSelected ? true : someSelected ? 'indeterminate' : false}
                  onCheckedChange={toggleAll}
                />
              </TableHead>
              <TableHead>Mașină</TableHead>
              <TableHead>Motor</TableHead>
              <TableHead>În stoc</TableHead>
              <TableHead>An / KM</TableHead>
              <TableHead>ITP/RCA</TableHead>
              <TableHead>Preț</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-left">Acțiuni</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {paginatedCars.map((car) => (
              <TableRow
                key={car.id}
                className={cn(
                  'hover:bg-muted/50 bg-white dark:bg-background',
                  selectedIds.has(car.id) && 'bg-primary/5'
                )}
              >
                <TableCell className="pl-4 pr-2" onClick={(e) => e.stopPropagation()}>
                  <Checkbox
                    checked={selectedIds.has(car.id)}
                    onCheckedChange={() => toggleSelect(car.id)}
                  />
                </TableCell>
                <TableCell>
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
                    {car.stock_number && <span>#{car.stock_number}</span>}
                    {car.vin && (
                      <span className="inline-flex items-center gap-0.5 font-mono">
                        <span className="truncate max-w-[120px]">{car.vin}</span>
                        <button
                          onClick={(e) => handleCopyVIN(car, e)}
                          className="inline-flex items-center justify-center h-5 w-5 rounded hover:bg-primary/15 hover:text-primary transition-colors shrink-0"
                          title="Copiază VIN"
                          aria-label="Copiază VIN"
                        >
                          <Copy className="h-3 w-3" />
                        </button>
                      </span>
                    )}
                  </div>
                </TableCell>
                <TableCell
                  className="text-sm text-muted-foreground truncate"
                  title={car.fuel_type || undefined}
                >
                  {car.fuel_type || '—'}
                </TableCell>
                <TableCell>
                  {(() => {
                    const { days, label } = getDaysInStock(car.invoice_date || car.created_at);
                    return (
                      <div className="flex items-center gap-2">
                        <span className={cn('h-2 w-2 rounded-full', getAgeDotClass(days))} />
                        <span className={cn('text-sm font-medium', getAgeColorClass(days))}>
                          {label}
                        </span>
                      </div>
                    );
                  })()}
                </TableCell>
                <TableCell className="text-sm">
                  <div>{car.year}</div>
                  <div className="text-xs text-muted-foreground">
                    {car.mileage ? `${car.mileage.toLocaleString('ro-RO')} km` : '—'}
                  </div>
                </TableCell>
                <TableCell>
                  <ItpRcaAlerts
                    itpExpiryDate={car.itp_expiry_date}
                    rcaExpiryDate={car.rca_expiry_date}
                    compact
                  />
                </TableCell>
                <TableCell className="font-medium text-sm truncate">
                  {formatPrice(car.list_price)}
                </TableCell>
                <TableCell onClick={(e) => e.stopPropagation()}>
                  {onStatusChange ? (
                    <Select
                      value={car.status || 'available'}
                      onValueChange={(val) => onStatusChange(car, val)}
                    >
                      <SelectTrigger
                        className={cn(
                          'h-7 w-[140px] text-xs font-medium',
                          statusTriggerClass(car.status)
                        )}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {STATUS_OPTIONS.map((o) => (
                          <SelectItem key={o.value} value={o.value}>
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
                      className="h-8 w-8 hidden xl:inline-flex"
                      title="Detalii"
                      onClick={(e) => {
                        e.stopPropagation();
                        onViewDetails(car);
                      }}
                    >
                      <Eye className="h-4 w-4 text-muted-foreground" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 hidden xl:inline-flex"
                      title="Editează"
                      onClick={(e) => {
                        e.stopPropagation();
                        onEdit(car);
                      }}
                    >
                      <Pencil className="h-4 w-4 text-muted-foreground" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-destructive hover:text-destructive hidden xl:inline-flex"
                      title="Șterge"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDelete(car);
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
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
                      onAddToCompare={handleAddToCompare}
                      isInCompare={isSelected(car.id)}
                      canAddMore={canAddMore}
                    />
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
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
              if (totalPages <= 5) pageNum = i + 1;
              else if (currentPage <= 3) pageNum = i + 1;
              else if (currentPage >= totalPages - 2) pageNum = totalPages - 4 + i;
              else pageNum = currentPage - 2 + i;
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
                      to={`/customers/${reservationCar.reserved_customer.id}`}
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
    </div>
  );
};
