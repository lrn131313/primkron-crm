import React from 'react';
import { format, isValid, parseISO } from 'date-fns';
import { ro } from 'date-fns/locale';
import {
  Car,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  MoreVertical,
  Pencil,
  Search,
  User,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ItpRcaAlerts } from '@/components/masini/ItpRcaBadge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import type { AlertCar } from '@/hooks/useAlertsPaginated';
import { cn } from '@/lib/utils';

const ITEMS_PER_PAGE = 20;

const CAR_STATUS_LABELS: Record<string, { label: string; className: string }> = {
  available: {
    label: 'Disponibil',
    className:
      'bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800',
  },
  reserved: {
    label: 'Rezervat',
    className:
      'bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800',
  },
  sold: {
    label: 'Vândut',
    className:
      'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  },
  in_transit: {
    label: 'Pe drum',
    className:
      'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800',
  },
  in_compliance: {
    label: 'Conformizare',
    className:
      'bg-purple-100 text-purple-700 border-purple-200 dark:bg-purple-950 dark:text-purple-300 dark:border-purple-800',
  },
};

function safeFormatDate(date: string | null): string {
  if (!date) return '—';
  const parsed = parseISO(date);
  if (!isValid(parsed)) return '—';
  return format(parsed, 'd MMM yyyy', { locale: ro });
}

function getCustomerName(customer: AlertCar['customer']): string {
  if (!customer) return '—';
  if (customer.customer_type === 'business') {
    return customer.company_name || '—';
  }
  return `${customer.first_name || ''} ${customer.last_name || ''}`.trim() || '—';
}

interface AlertsListProps {
  cars: AlertCar[];
  isLoading: boolean;
  hasActiveFilters: boolean;
}

export const AlertsList = ({ cars, isLoading, hasActiveFilters }: AlertsListProps) => {
  const navigate = useNavigate();
  const [currentPage, setCurrentPage] = useState(1);
  const listRef = useRef<HTMLDivElement>(null);

  const goToPage = (page: number) => {
    setCurrentPage(page);
    listRef.current?.closest('main')?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Clamp page — single source of truth
  const totalPages = Math.max(1, Math.ceil(cars.length / ITEMS_PER_PAGE));
  const page = Math.min(currentPage, totalPages);
  useEffect(() => {
    if (currentPage > totalPages) setCurrentPage(totalPages);
  }, [totalPages, currentPage]);
  const startIndex = (page - 1) * ITEMS_PER_PAGE;
  const paginatedCars = cars.slice(startIndex, startIndex + ITEMS_PER_PAGE);

  if (!isLoading && cars.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        {hasActiveFilters ? (
          <>
            <div className="rounded-full bg-muted p-4">
              <Search className="h-12 w-12 text-muted-foreground" />
            </div>
            <h3 className="mt-4 text-lg font-semibold">
              Nu există rezultate pentru filtrele curente.
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Încearcă să modifici sau să resetezi filtrele.
            </p>
          </>
        ) : (
          <>
            <div className="rounded-full bg-muted p-4">
              <CheckCircle2 className="h-12 w-12 text-green-500" />
            </div>
            <h3 className="mt-4 text-lg font-semibold">Toate documentele sunt în regulă</h3>
            <p className="mt-1 text-sm text-muted-foreground">Nu există alerte ITP/RCA active.</p>
          </>
        )}
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="space-y-2">
        {[1, 2, 3, 4, 5].map((i) => (
          <Skeleton key={i} className="h-[52px] w-full rounded-md" />
        ))}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4" ref={listRef}>
      {/* Mobile: Card view */}
      <div className="grid gap-3 lg:hidden">
        {paginatedCars.map((car) => {
          const statusInfo = CAR_STATUS_LABELS[car.status] ?? CAR_STATUS_LABELS.available;
          const customerName = getCustomerName(car.customer);

          return (
            <Card key={car.id} className="p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1 min-w-0 space-y-2">
                  <div className="font-medium truncate">
                    {car.make} {car.model} {car.year ?? ''}
                  </div>
                  {car.vin && (
                    <p className="text-xs text-muted-foreground truncate">VIN: {car.vin}</p>
                  )}
                  <div className="flex flex-wrap gap-1">
                    <ItpRcaAlerts
                      itpExpiryDate={car.itp_expiry_date}
                      rcaExpiryDate={car.rca_expiry_date}
                      compact
                    />
                  </div>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span>ITP: {safeFormatDate(car.itp_expiry_date)}</span>
                    <span>·</span>
                    <span>RCA: {safeFormatDate(car.rca_expiry_date)}</span>
                  </div>
                  {customerName !== '—' && (
                    <button
                      type="button"
                      className="text-xs text-primary hover:underline"
                      onClick={() => car.customer && navigate(`/clienti/${car.customer.id}`)}
                    >
                      {customerName}
                    </button>
                  )}
                  <Badge
                    variant="outline"
                    className={cn('rounded-md text-xs', statusInfo.className)}
                  >
                    {statusInfo.label}
                  </Badge>
                </div>
                <div className="flex flex-col gap-1 shrink-0">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    onClick={() => navigate(`/masini/${car.id}/editare?tab=details`)}
                    title="Editează ITP/RCA"
                  >
                    <Pencil className="h-4 w-4 text-muted-foreground" />
                  </Button>
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Desktop: Table view — matches CustomersList structure */}
      <div className="hidden lg:block rounded-md border overflow-auto bg-white dark:bg-background">
        <Table className="table-fixed w-full">
          <colgroup>
            <col style={{ width: '24%' }} />
            <col style={{ width: '12%' }} />
            <col style={{ width: '12%' }} />
            <col style={{ width: '12%' }} />
            <col style={{ width: '16%' }} />
            <col style={{ width: '16%' }} />
            <col style={{ width: '8%' }} />
          </colgroup>
          <TableHeader className="sticky top-0 z-10">
            <TableRow className="bg-muted/40 dark:bg-muted/40 [&>th]:py-1.5 [&>th]:text-[12.5px]">
              <TableHead className="text-xs uppercase tracking-wider">Mașină</TableHead>
              <TableHead className="text-xs uppercase tracking-wider">ITP/RCA</TableHead>
              <TableHead className="text-xs uppercase tracking-wider">ITP Expiră</TableHead>
              <TableHead className="text-xs uppercase tracking-wider">RCA Expiră</TableHead>
              <TableHead className="text-xs uppercase tracking-wider">Client</TableHead>
              <TableHead className="text-xs uppercase tracking-wider">Status</TableHead>
              <TableHead className="text-xs uppercase tracking-wider whitespace-nowrap">
                Acțiuni
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {paginatedCars.map((car) => {
              const statusInfo = CAR_STATUS_LABELS[car.status] ?? CAR_STATUS_LABELS.available;
              const customerName = getCustomerName(car.customer);

              return (
                <TableRow
                  key={car.id}
                  className="h-[57px] bg-white dark:bg-background hover:bg-muted/50 [&>td]:py-2 even:bg-muted/30"
                >
                  <TableCell>
                    <div className="text-xs font-medium truncate">
                      {car.make} {car.model} {car.year ?? ''}
                    </div>
                    {car.vin && (
                      <div className="text-[11px] text-muted-foreground truncate">
                        VIN: {car.vin}
                      </div>
                    )}
                  </TableCell>
                  <TableCell>
                    <ItpRcaAlerts
                      itpExpiryDate={car.itp_expiry_date}
                      rcaExpiryDate={car.rca_expiry_date}
                      inline
                      hideOk
                    />
                  </TableCell>
                  <TableCell className="text-muted-foreground text-xs truncate">
                    {safeFormatDate(car.itp_expiry_date)}
                  </TableCell>
                  <TableCell className="text-muted-foreground text-xs truncate">
                    {safeFormatDate(car.rca_expiry_date)}
                  </TableCell>
                  <TableCell>
                    {car.customer ? (
                      <button
                        type="button"
                        className="text-xs text-primary hover:underline truncate block max-w-full text-left"
                        onClick={() => navigate(`/clienti/${car.customer!.id}`)}
                      >
                        {customerName}
                      </button>
                    ) : (
                      <span className="text-xs text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <div
                      className={cn(
                        'h-7 w-[140px] text-xs font-medium px-2.5 py-1 rounded-md border inline-flex items-center',
                        statusInfo.className
                      )}
                    >
                      {statusInfo.label}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-0.5">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        onClick={() => navigate(`/masini/${car.id}/editare?tab=details`)}
                        title="Editează ITP/RCA"
                        aria-label="Editează ITP/RCA"
                      >
                        <Pencil className="h-3.5 w-3.5 text-muted-foreground" />
                      </Button>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" className="h-7 w-7">
                            <MoreVertical className="h-3.5 w-3.5" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => navigate(`/masini?carId=${car.id}`)}>
                            <Car className="h-4 w-4 mr-2" />
                            Vezi mașina
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => navigate(`/masini/${car.id}/editare?tab=details`)}
                          >
                            <Pencil className="h-4 w-4 mr-2" />
                            Editează ITP/RCA
                          </DropdownMenuItem>
                          {car.customer && (
                            <DropdownMenuItem
                              onClick={() => navigate(`/clienti/${car.customer!.id}`)}
                            >
                              <User className="h-4 w-4 mr-2" />
                              Vezi client
                            </DropdownMenuItem>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {/* Pagination — matches CustomersList exactly */}
      {cars.length > 0 && (
        <div className="flex items-center justify-between gap-2 px-2">
          <p className="text-sm text-muted-foreground">
            {`Afișare ${startIndex + 1}-${Math.min(startIndex + ITEMS_PER_PAGE, cars.length)} din ${cars.length} mașini cu alerte`}
          </p>
          {totalPages > 1 && (
            <div className="flex gap-1">
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                onClick={() => goToPage(Math.max(1, page - 1))}
                disabled={page === 1}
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
                        variant={page === p ? 'default' : 'outline'}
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
                      variant={page === 1 ? 'default' : 'outline'}
                      size="icon"
                      className="h-8 w-8"
                      onClick={() => goToPage(1)}
                    >
                      1
                    </Button>
                  );
                  if (page > 3) {
                    items.push(
                      <span
                        key="ellipsis-left"
                        className="flex h-8 w-8 items-center justify-center text-sm text-muted-foreground"
                      >
                        …
                      </span>
                    );
                  }
                  const start = Math.max(2, page - 1);
                  const end = Math.min(totalPages - 1, page + 1);
                  for (let p = start; p <= end; p++) {
                    items.push(
                      <Button
                        key={p}
                        variant={page === p ? 'default' : 'outline'}
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => goToPage(p)}
                      >
                        {p}
                      </Button>
                    );
                  }
                  if (page < totalPages - 2) {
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
                      variant={page === totalPages ? 'default' : 'outline'}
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
                onClick={() => goToPage(Math.min(totalPages, page + 1))}
                disabled={page === totalPages}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
