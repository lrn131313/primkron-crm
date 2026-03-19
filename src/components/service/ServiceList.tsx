import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { Eye, Pencil, Plus, Trash2, Wrench } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import type { ServiceOrderWithRelations } from '@/hooks/useServiceOrders';
import { cn, safeFormatDate } from '@/lib/utils';
import { ServiceActionsDropdown } from './ServiceActionsDropdown';

const SERVICE_STATUS_OPTIONS = [
  { value: 'scheduled', label: 'Programat' },
  { value: 'in_service', label: 'În Service' },
  { value: 'completed', label: 'Finalizat' },
  { value: 'cancelled', label: 'Anulat' },
];

const serviceStatusTriggerClass = (status: string | null) => {
  switch (status) {
    case 'scheduled':
      return 'bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800';
    case 'in_service':
      return 'bg-orange-100 text-orange-700 border-orange-200 dark:bg-orange-950 dark:text-orange-300 dark:border-orange-800';
    case 'completed':
      return 'bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800';
    case 'cancelled':
      return 'bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800';
    default:
      return 'bg-gray-100 text-gray-700 border-gray-200 dark:bg-gray-950 dark:text-gray-300 dark:border-gray-800';
  }
};

interface ServiceListProps {
  orders: ServiceOrderWithRelations[];
  isLoading: boolean;
  onViewDetails: (order: ServiceOrderWithRelations) => void;
  onEdit: (order: ServiceOrderWithRelations) => void;
  onDelete: (orderId: string) => void;
  onStatusChange: (orderId: string, status: string) => void;
  onAdd: () => void;
  selectedIds: Set<string>;
  onSelectionChange: (ids: Set<string>) => void;
  displayCurrency?: 'EUR' | 'RON';
}

const ITEMS_PER_PAGE = 20;

const formatters = new Map<string, Intl.NumberFormat>();
const formatTotal = (amount: number, currency: string = 'RON') => {
  if (!formatters.has(currency)) {
    formatters.set(
      currency,
      new Intl.NumberFormat('ro-RO', { style: 'currency', currency, maximumFractionDigits: 0 })
    );
  }
  return formatters.get(currency)?.format(amount);
};

function convertAmount(
  amount: number,
  orderCurrency: string,
  targetCurrency: string | undefined,
  exchangeRate: number | null
): { value: number; currency: string } {
  if (!targetCurrency || orderCurrency === targetCurrency) {
    return { value: amount, currency: orderCurrency };
  }
  const rate = exchangeRate || 5.0;
  if (orderCurrency === 'EUR' && targetCurrency === 'RON') {
    return { value: amount * rate, currency: 'RON' };
  }
  if (orderCurrency === 'RON' && targetCurrency === 'EUR') {
    return { value: amount / rate, currency: 'EUR' };
  }
  return { value: amount, currency: orderCurrency };
}

const getCarName = (car: ServiceOrderWithRelations['car']) => {
  if (!car) return 'Mașină necunoscută';
  return [car.make, car.model].filter(Boolean).join(' ') || 'Mașină necunoscută';
};

const getWorkDescription = (items: ServiceOrderWithRelations['service_items']) => {
  if (!items || items.length === 0) return 'Fără lucrări';
  const text = items
    .slice(0, 2)
    .map((i) => i.description)
    .join(' + ');
  return items.length > 2 ? `${text} + altele` : text;
};

export function ServiceList({
  orders,
  isLoading,
  onViewDetails,
  onEdit,
  onDelete,
  onStatusChange,
  onAdd,
  selectedIds,
  onSelectionChange,
  displayCurrency,
}: ServiceListProps) {
  const [currentPage, setCurrentPage] = useState(1);
  const listRef = useRef<HTMLDivElement>(null);

  const goToPage = (page: number) => {
    setCurrentPage(page);
    listRef.current?.closest('main')?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const toggleSelect = (id: string) => {
    const next = new Set(selectedIds);
    next.has(id) ? next.delete(id) : next.add(id);
    onSelectionChange(next);
  };

  const allSelected = orders.length > 0 && orders.every((o) => selectedIds.has(o.id));
  const someSelected = selectedIds.size > 0 && !allSelected;
  const toggleAll = () => {
    if (allSelected) {
      onSelectionChange(new Set());
    } else {
      onSelectionChange(new Set(orders.map((o) => o.id)));
    }
  };

  const totalPages = Math.ceil(orders.length / ITEMS_PER_PAGE);
  const safePage = Math.min(currentPage, Math.max(1, totalPages));

  // Sync state when page exceeds total (e.g. filters applied)
  useEffect(() => {
    if (currentPage > Math.max(1, totalPages)) {
      setCurrentPage(1);
    }
  }, [totalPages, currentPage]);

  const startIndex = (safePage - 1) * ITEMS_PER_PAGE;
  const paginatedOrders = orders.slice(startIndex, startIndex + ITEMS_PER_PAGE);

  // ---------- Loading ----------
  if (isLoading) {
    return (
      <div className="space-y-3">
        {/* Mobile skeletons */}
        <div className="grid gap-3 lg:hidden">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-32 w-full rounded-md" />
          ))}
        </div>
        {/* Desktop skeletons */}
        <div className="hidden lg:block space-y-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-14 w-full rounded-md" />
          ))}
        </div>
      </div>
    );
  }

  // ---------- Empty ----------
  if (orders.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <div className="rounded-full bg-muted p-4">
          <Wrench className="h-12 w-12 text-muted-foreground" />
        </div>
        <h3 className="mt-4 text-lg font-semibold">Nicio comandă de service</h3>
        <p className="mt-1 text-sm text-muted-foreground">Creează prima comandă de service.</p>
        <Button className="mt-4" onClick={onAdd}>
          <Plus className="mr-2 h-4 w-4" />
          Comandă Nouă
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 flex-1 min-h-0" ref={listRef}>
      {/* ====== Mobile cards ====== */}
      <div className="grid gap-3 lg:hidden">
        {paginatedOrders.map((order) => {
          const carName = getCarName(order.car);
          const workDescription = getWorkDescription(order.service_items);
          const converted = convertAmount(
            Number(order.total_amount || 0),
            order.currency || 'RON',
            displayCurrency,
            order.exchange_rate
          );
          const formattedTotal = formatTotal(converted.value, converted.currency);
          const formattedDate = safeFormatDate(order.reception_date, 'dd MMM yyyy');

          return (
            <Card
              key={order.id}
              className={cn('p-4', selectedIds.has(order.id) && 'ring-2 ring-primary')}
            >
              <div className="flex items-start justify-between gap-3">
                <Checkbox
                  checked={selectedIds.has(order.id)}
                  onCheckedChange={() => toggleSelect(order.id)}
                  onClick={(e) => e.stopPropagation()}
                  className="mt-1 shrink-0"
                />
                <div className="flex-1 min-w-0 space-y-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      className="font-mono text-sm font-medium cursor-pointer hover:underline text-left"
                      onClick={(e) => {
                        e.stopPropagation();
                        onViewDetails(order);
                      }}
                    >
                      {order.order_number}
                    </button>
                    <div onClick={(e) => e.stopPropagation()}>
                      <Select
                        value={order.status || 'scheduled'}
                        onValueChange={(val) => onStatusChange(order.id, val)}
                      >
                        <SelectTrigger
                          className={cn(
                            'h-7 w-[140px] text-xs font-medium',
                            serviceStatusTriggerClass(order.status || 'scheduled')
                          )}
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {SERVICE_STATUS_OPTIONS.map((o) => (
                            <SelectItem key={o.value} value={o.value}>
                              {o.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <p className="font-medium truncate">{carName}</p>
                  <p className="text-sm text-muted-foreground line-clamp-1">{workDescription}</p>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-sm font-medium">{formattedTotal}</span>
                    <span className="text-xs text-muted-foreground">{formattedDate}</span>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    onClick={(e) => {
                      e.stopPropagation();
                      onEdit(order);
                    }}
                    title="Editează"
                    aria-label="Editează"
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <ServiceActionsDropdown
                    serviceOrder={order}
                    onView={() => onViewDetails(order)}
                    onEdit={() => onEdit(order)}
                    onDelete={() => onDelete(order.id)}
                    onStatusChange={(status) => onStatusChange(order.id, status)}
                  />
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      {/* ====== Desktop table ====== */}
      <div className="hidden lg:block rounded-md border overflow-auto flex-1 min-h-[50vh] bg-white dark:bg-background">
        <Table className="table-fixed w-full">
          <colgroup>
            <col style={{ width: '3%' }} />
            <col style={{ width: '11%' }} />
            <col style={{ width: '19%' }} />
            <col style={{ width: '9%' }} />
            <col style={{ width: '14%' }} />
            <col style={{ width: '14%' }} />
            <col style={{ width: '9%' }} />
            <col style={{ width: '13%' }} />
            <col style={{ width: '8%' }} />
          </colgroup>
          <TableHeader className="sticky top-0 z-10 bg-muted/40 dark:bg-muted/40">
            <TableRow className="bg-muted/40 dark:bg-muted/40 [&>th]:py-1.5 [&>th]:text-[12.5px]">
              <TableHead className="w-[40px]">
                <Checkbox
                  checked={allSelected ? true : someSelected ? 'indeterminate' : false}
                  onCheckedChange={toggleAll}
                />
              </TableHead>
              <TableHead>Nr. Comandă</TableHead>
              <TableHead>Mașină</TableHead>
              <TableHead>Dată</TableHead>
              <TableHead>Mecanic / Service</TableHead>
              <TableHead>Lucrare</TableHead>
              <TableHead>Total</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Acțiuni</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {paginatedOrders.map((order) => {
              const carName = getCarName(order.car);
              const workDescription = getWorkDescription(order.service_items);

              return (
                <TableRow
                  key={order.id}
                  className={cn(
                    'bg-white dark:bg-background hover:bg-muted/50',
                    selectedIds.has(order.id) && 'bg-primary/5'
                  )}
                >
                  <TableCell className="pl-4" onClick={(e) => e.stopPropagation()}>
                    <Checkbox
                      checked={selectedIds.has(order.id)}
                      onCheckedChange={() => toggleSelect(order.id)}
                    />
                  </TableCell>
                  <TableCell className="font-mono text-sm">
                    <button
                      type="button"
                      className="cursor-pointer hover:underline text-left"
                      onClick={(e) => {
                        e.stopPropagation();
                        onViewDetails(order);
                      }}
                    >
                      {order.order_number}
                    </button>
                  </TableCell>
                  <TableCell>
                    <div>
                      <span className="font-medium">{carName}</span>
                      {order.car?.year && (
                        <span className="text-muted-foreground text-sm ml-1">
                          ({order.car.year})
                        </span>
                      )}
                      {order.car?.registration_number && (
                        <p className="text-xs text-muted-foreground">
                          {order.car.registration_number}
                        </p>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="text-muted-foreground text-sm">
                    {safeFormatDate(order.reception_date, 'dd MMM yyyy')}
                  </TableCell>
                  <TableCell
                    className="text-muted-foreground text-sm truncate"
                    title={order.mechanic_text || '—'}
                  >
                    {order.mechanic_text || '—'}
                  </TableCell>
                  <TableCell
                    className="text-muted-foreground text-sm truncate"
                    title={workDescription}
                  >
                    {workDescription}
                  </TableCell>
                  <TableCell className="font-medium">
                    {(() => {
                      const c = convertAmount(
                        Number(order.total_amount || 0),
                        order.currency || 'RON',
                        displayCurrency,
                        order.exchange_rate
                      );
                      return formatTotal(c.value, c.currency);
                    })()}
                  </TableCell>
                  <TableCell onClick={(e) => e.stopPropagation()}>
                    <Select
                      value={order.status || 'scheduled'}
                      onValueChange={(val) => onStatusChange(order.id, val)}
                    >
                      <SelectTrigger
                        className={cn(
                          'h-7 w-[140px] text-xs font-medium',
                          serviceStatusTriggerClass(order.status || 'scheduled')
                        )}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {SERVICE_STATUS_OPTIONS.map((o) => (
                          <SelectItem key={o.value} value={o.value}>
                            {o.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-0.5">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        onClick={(e) => {
                          e.stopPropagation();
                          onViewDetails(order);
                        }}
                        title="Detalii"
                        aria-label="Detalii"
                      >
                        <Eye className="h-4 w-4 text-muted-foreground" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        onClick={(e) => {
                          e.stopPropagation();
                          onEdit(order);
                        }}
                        title="Editează"
                        aria-label="Editează"
                      >
                        <Pencil className="h-4 w-4 text-muted-foreground" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive hover:text-destructive"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDelete(order.id);
                        }}
                        title="Șterge"
                        aria-label="Șterge"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                      <ServiceActionsDropdown
                        serviceOrder={order}
                        onView={() => onViewDetails(order)}
                        onEdit={() => onEdit(order)}
                        onDelete={() => onDelete(order.id)}
                        onStatusChange={(status) => onStatusChange(order.id, status)}
                      />
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {/* ====== Pagination ====== */}
      {totalPages > 1 && (
        <div className="flex flex-col items-center gap-2 px-2">
          <div className="flex gap-1">
            <Button
              variant="outline"
              size="sm"
              onClick={() => goToPage(Math.max(1, safePage - 1))}
              disabled={safePage === 1}
            >
              Anterior
            </Button>
            {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
              let pageNum: number;
              if (totalPages <= 5) pageNum = i + 1;
              else if (safePage <= 3) pageNum = i + 1;
              else if (safePage >= totalPages - 2) pageNum = totalPages - 4 + i;
              else pageNum = safePage - 2 + i;
              return (
                <Button
                  key={pageNum}
                  variant={safePage === pageNum ? 'default' : 'outline'}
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
              onClick={() => goToPage(Math.min(totalPages, safePage + 1))}
              disabled={safePage === totalPages}
            >
              Următor
            </Button>
          </div>
          <p className="text-sm text-muted-foreground">
            Afișare {startIndex + 1}-{Math.min(startIndex + ITEMS_PER_PAGE, orders.length)} din{' '}
            {orders.length} comenzi
          </p>
        </div>
      )}
    </div>
  );
}
