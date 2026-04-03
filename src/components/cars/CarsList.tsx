import {
  CalendarCheck,
  Car as CarIcon,
  CarFront,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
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
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useCurrencyFormat } from '@/contexts/CurrencyContext';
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
import type { Car } from '@/hooks/useCars';
import { cn } from '@/lib/utils';
import { CustomerTypeBadge } from '../customers/CustomerTypeBadge';
import { CarStatusBadge } from './CarStatusBadge';
import { ItpRcaAlerts } from './ItpRcaBadge';
import { ShareCarDialog } from './ShareCarDialog';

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
  onBatchStatusChange?: (status: string) => void;
  onBatchDelete?: () => void;
  onBatchExport?: () => void;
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
  onShare: (car: Car) => void;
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
  onShare,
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
        {car.vin && (
          <DropdownMenuItem onClick={(e) => onCopyVIN(car, e)}>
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
              onShowReservation(car);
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
            onShare(car);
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
  onBatchStatusChange,
  onBatchDelete,
  onBatchExport,
}: CarsListProps) => {
  const [currentPage, setCurrentPage] = useState(1);
  const [reservationCar, setReservationCar] = useState<Car | null>(null);
  const [shareCar, setShareCar] = useState<Car | null>(null);
  const tableRef = useRef<HTMLDivElement>(null);

  const totalPages = Math.max(1, Math.ceil(cars.length / ITEMS_PER_PAGE));
  const page = Math.min(currentPage, totalPages);
  useEffect(() => {
    if (currentPage > totalPages) setCurrentPage(totalPages);
  }, [totalPages, currentPage]);

  const goToPage = (p: number) => {
    setCurrentPage(p);
    tableRef.current?.closest('main')?.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const startIndex = (page - 1) * ITEMS_PER_PAGE;
  const paginatedCars = useMemo(
    () => cars.slice(startIndex, startIndex + ITEMS_PER_PAGE),
    [cars, startIndex]
  );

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
          const { days, label } = getDaysInStock(car.invoice_date);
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
                              'h-7 w-[140px] text-xs md:text-xs font-medium px-2.5 py-1',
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
                    <span className="font-medium">{fmt(car.list_price)}</span>
                  </div>
                  <ItpRcaAlerts
                    itpExpiryDate={car.itp_expiry_date}
                    rcaExpiryDate={car.rca_expiry_date}
                    compact
                  />
                  <span className={cn('text-sm font-medium', getAgeColorClass(days))}>{label}</span>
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
                  onShare={setShareCar}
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
                <TableHead colSpan={8}>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium whitespace-nowrap">
                      {selectedIds.size} selectați
                    </span>
                    {onBatchStatusChange && (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="outline" size="sm" className="h-7 text-xs px-2 gap-1">
                            Status
                            <ChevronDown className="h-3 w-3" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="start" className="text-xs">
                          {STATUS_OPTIONS.map((o) => (
                            <DropdownMenuItem
                              key={o.value}
                              className="text-xs"
                              onSelect={() => onBatchStatusChange(o.value)}
                            >
                              {o.label}
                            </DropdownMenuItem>
                          ))}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                    {onBatchDelete && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 text-xs text-destructive hover:text-destructive"
                        onClick={onBatchDelete}
                      >
                        <Trash2 className="h-3 w-3 mr-1" />
                        Șterge
                      </Button>
                    )}
                    {onBatchExport && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 text-xs"
                        onClick={onBatchExport}
                      >
                        <Download className="h-3 w-3 mr-1" />
                        Export
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 w-7 px-0"
                      onClick={() => onSelectionChange(new Set())}
                    >
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </TableHead>
              ) : (
                <>
                  <TableHead className="text-xs uppercase tracking-wider">Mașină</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider">Motor</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider">În stoc</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider">An / KM</TableHead>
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
                  'bg-white dark:bg-background hover:bg-muted/50 [&>td]:py-2 even:bg-muted/30',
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
                        {car.vehicle_condition && (
                          <Badge
                            variant="outline"
                            className={cn(
                              'rounded-md text-[10px] px-1 py-0 leading-tight font-medium',
                              car.vehicle_condition === 'new'
                                ? 'bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-800'
                                : 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-900 dark:text-slate-400 dark:border-slate-700',
                            )}
                          >
                            {car.vehicle_condition === 'new' ? 'NOU' : 'SH'}
                          </Badge>
                        )}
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
                    </div>
                  </div>
                </TableCell>
                <TableCell className="text-muted-foreground text-xs truncate">
                  <div>{car.fuel_type || '—'}</div>
                  {car.transmission && (
                    <div className="text-xs text-muted-foreground">{car.transmission}</div>
                  )}
                </TableCell>
                <TableCell className="text-xs">
                  {(() => {
                    const { days, label } = getDaysInStock(car.invoice_date);
                    return (
                      <span className={cn('font-medium', getAgeColorClass(days))}>{label}</span>
                    );
                  })()}
                </TableCell>
                <TableCell className="text-xs">
                  <div>{car.year}</div>
                  <div className="text-xs text-muted-foreground">
                    {car.mileage != null ? `${car.mileage.toLocaleString('ro-RO')} km` : '—'}
                  </div>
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
                  {fmt(car.list_price)}
                </TableCell>
                <TableCell onClick={(e) => e.stopPropagation()}>
                  {onStatusChange ? (
                    <Select
                      value={car.status || 'available'}
                      onValueChange={(val) => onStatusChange(car, val)}
                    >
                      <SelectTrigger
                        className={cn(
                          'h-7 w-[140px] text-xs md:text-xs font-medium px-2.5 py-1',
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

      {/* Pagination */}
      {cars.length > 0 && (
        <div className="flex items-center justify-between gap-2 px-2">
          <p className="text-sm text-muted-foreground">
            {`Afișare ${startIndex + 1}-${Math.min(startIndex + ITEMS_PER_PAGE, cars.length)} din ${cars.length} mașini`}
          </p>
          {totalPages > 1 && (
            <div className="flex gap-1">
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                onClick={() => goToPage(Math.max(1, currentPage - 1))}
                disabled={currentPage === 1}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              {(() => {
                const items: React.ReactNode[] = [];
                if (totalPages <= 7) {
                  for (let p = 1; p <= totalPages; p++) {
                    items.push(
                      <Button
                        key={p}
                        variant={currentPage === p ? 'default' : 'outline'}
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => goToPage(p)}
                      >
                        {p}
                      </Button>
                    );
                  }
                } else {
                  items.push(
                    <Button
                      key={1}
                      variant={currentPage === 1 ? 'default' : 'outline'}
                      size="icon"
                      className="h-8 w-8"
                      onClick={() => goToPage(1)}
                    >
                      1
                    </Button>
                  );
                  if (currentPage > 3) {
                    items.push(
                      <span
                        key="ellipsis-left"
                        className="flex h-8 w-8 items-center justify-center text-sm text-muted-foreground"
                      >
                        …
                      </span>
                    );
                  }
                  const start = Math.max(2, currentPage - 1);
                  const end = Math.min(totalPages - 1, currentPage + 1);
                  for (let p = start; p <= end; p++) {
                    items.push(
                      <Button
                        key={p}
                        variant={currentPage === p ? 'default' : 'outline'}
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => goToPage(p)}
                      >
                        {p}
                      </Button>
                    );
                  }
                  if (currentPage < totalPages - 2) {
                    items.push(
                      <span
                        key="ellipsis-right"
                        className="flex h-8 w-8 items-center justify-center text-sm text-muted-foreground"
                      >
                        …
                      </span>
                    );
                  }
                  items.push(
                    <Button
                      key={totalPages}
                      variant={currentPage === totalPages ? 'default' : 'outline'}
                      size="icon"
                      className="h-8 w-8"
                      onClick={() => goToPage(totalPages)}
                    >
                      {totalPages}
                    </Button>
                  );
                }
                return items;
              })()}
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                onClick={() => goToPage(Math.min(totalPages, currentPage + 1))}
                disabled={currentPage === totalPages}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          )}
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
