import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  Plus,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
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
import { Skeleton } from '@/components/ui/skeleton';
import { formatPrice } from '@/lib/currency';
import { cn, safeFormatDate } from '@/lib/utils';
import type { ServiceOrderWithRelations } from '@/hooks/useServiceOrders';
import { ServiceActionsDropdown } from './ServiceActionsDropdown';

const ITEMS_PER_PAGE = 20;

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

const toRon = (amount: number, orderCurrency: string, exchangeRate: number | null) => {
  if (orderCurrency === 'RON') return amount;
  const rate = exchangeRate || 5.0;
  return amount * rate;
};

const getCarName = (car: ServiceOrderWithRelations['car']) => {
  if (!car) return 'Mașină necunoscută';
  const baseName = [car.make, car.model].filter(Boolean).join(' ') || 'Mașină necunoscută';
  return car.year ? `${baseName} (${car.year})` : baseName;
};

const getMechanicName = (order: ServiceOrderWithRelations) => {
  return order.mechanic?.full_name || order.mechanic_text || '—';
};

const getWorkDescription = (items: ServiceOrderWithRelations['service_items']) => {
  if (!items || items.length === 0) return 'Fără lucrări';
  const text = items
    .slice(0, 2)
    .map((item) => item.description)
    .join(' + ');
  return items.length > 2 ? `${text} + altele` : text;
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
  onBatchStatusChange?: (status: string) => void;
  onBatchDelete?: () => void;
  onBatchExport?: () => void;
  onClearSelection?: () => void;
}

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
  onBatchStatusChange,
  onBatchDelete,
  onBatchExport,
  onClearSelection,
}: ServiceListProps) {
  const [currentPage, setCurrentPage] = useState(1);
  const listRef = useRef<HTMLDivElement>(null);

  const goToPage = (page: number) => {
    setCurrentPage(page);
    listRef.current?.closest('main')?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const totalPages = Math.max(1, Math.ceil(orders.length / ITEMS_PER_PAGE));
  const page = Math.min(currentPage, totalPages);

  useEffect(() => {
    if (currentPage > totalPages) setCurrentPage(totalPages);
  }, [totalPages, currentPage]);

  const startIndex = (page - 1) * ITEMS_PER_PAGE;
  const paginatedOrders = orders.slice(startIndex, startIndex + ITEMS_PER_PAGE);

  const toggleSelect = (id: string) => {
    const next = new Set(selectedIds);
    next.has(id) ? next.delete(id) : next.add(id);
    onSelectionChange(next);
  };

  const allPageSelected =
    paginatedOrders.length > 0 && paginatedOrders.every((order) => selectedIds.has(order.id));
  const someSelected = selectedIds.size > 0;

  const toggleAll = () => {
    if (allPageSelected) {
      const pageIds = new Set(paginatedOrders.map((order) => order.id));
      onSelectionChange(new Set([...selectedIds].filter((id) => !pageIds.has(id))));
      return;
    }
    onSelectionChange(new Set([...selectedIds, ...paginatedOrders.map((order) => order.id)]));
  };

  if (isLoading) {
    return (
      <div className="space-y-3">
        <div className="grid gap-3 lg:hidden">
          {Array.from({ length: 3 }).map((_, index) => (
            <Skeleton key={index} className="h-32 w-full rounded-md" />
          ))}
        </div>
        <div className="hidden lg:block space-y-2">
          {Array.from({ length: 5 }).map((_, index) => (
            <Skeleton key={index} className="h-14 w-full rounded-md" />
          ))}
        </div>
      </div>
    );
  }

  if (orders.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <div className="rounded-full bg-muted p-4">
          <Wrench className="h-12 w-12 text-muted-foreground" />
        </div>
        <h3 className="mt-4 text-lg font-semibold">Nu există comenzi de service</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Adaugă prima comandă de service pentru a începe.
        </p>
        <Button className="mt-4" onClick={onAdd}>
          <Plus className="mr-2 h-4 w-4" />
          Adaugă comandă
        </Button>
      </div>
    );
  }

  const renderCurrency = (order: ServiceOrderWithRelations) => {
    const ronAmount = toRon(
      Number(order.total_amount || 0),
      order.currency || 'RON',
      order.exchange_rate
    );
    return formatPrice(ronAmount, { currency: 'RON', decimals: 0 });
  };

  const renderPagination = () => {
    if (orders.length === 0) return null;

    return (
      <div className="flex items-center justify-between gap-2 px-2">
        <p className="text-sm text-muted-foreground">
          {`Afișare ${startIndex + 1}-${Math.min(startIndex + ITEMS_PER_PAGE, orders.length)} din ${orders.length} comenzi`}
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
              const items: ReactNode[] = [];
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
    );
  };

  return (
    <div className="flex flex-col gap-4" ref={listRef}>
      <div className="grid gap-3 lg:hidden">
        {paginatedOrders.map((order) => {
          const carName = getCarName(order.car);
          const workDescription = getWorkDescription(order.service_items);
          const formattedTotal = renderCurrency(order);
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
                      className="text-sm font-medium cursor-pointer hover:underline text-left"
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
                            'h-7 w-[140px] text-xs font-medium px-2.5 py-1',
                            serviceStatusTriggerClass(order.status || 'scheduled')
                          )}
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="[&_*]:!text-xs">
                          {SERVICE_STATUS_OPTIONS.map((option) => (
                            <SelectItem
                              key={option.value}
                              value={option.value}
                              className="text-xs py-1 pl-6"
                            >
                              {option.label}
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

      <div className="hidden lg:block rounded-md border overflow-auto bg-white dark:bg-background">
        <Table className="table-fixed w-full">
          <colgroup>
            <col style={{ width: '4%' }} />
            <col style={{ width: '16%' }} />
            <col style={{ width: '18%' }} />
            <col style={{ width: '8%' }} />
            <col style={{ width: '14%' }} />
            <col style={{ width: '16%' }} />
            <col style={{ width: '10%' }} />
            <col style={{ width: '16%' }} />
            <col style={{ width: '8%' }} />
          </colgroup>
          <TableHeader className="sticky top-0 z-10">
            <TableRow className="bg-muted/40 dark:bg-muted/40 [&>th]:py-1.5 [&>th]:text-[12.5px]">
              <TableHead>
                <Checkbox
                  checked={allPageSelected ? true : someSelected ? 'indeterminate' : false}
                  onCheckedChange={toggleAll}
                  aria-label="Selectează toate comenzile"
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
                          {SERVICE_STATUS_OPTIONS.map((option) => (
                            <DropdownMenuItem
                              key={option.value}
                              className="text-xs"
                              onSelect={() => onBatchStatusChange(option.value)}
                            >
                              {option.label}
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
                    {onClearSelection && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 w-7 px-0"
                        onClick={onClearSelection}
                      >
                        <X className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </TableHead>
              ) : (
                <>
                  <TableHead className="text-xs uppercase tracking-wider">Nr. Comandă</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider">Mașină</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider">Dată</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider">
                    Mecanic / Service
                  </TableHead>
                  <TableHead className="text-xs uppercase tracking-wider">Lucrare</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider">Total</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider">Status</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider whitespace-nowrap">
                    Acțiuni
                  </TableHead>
                </>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {paginatedOrders.map((order) => {
              const carName = getCarName(order.car);
              const workDescription = getWorkDescription(order.service_items);
              const formattedTotal = renderCurrency(order);
              const formattedDate = safeFormatDate(order.reception_date, 'dd MMM yyyy');

              return (
                <TableRow
                  key={order.id}
                  className={cn(
                    'h-[57px] bg-white dark:bg-background hover:bg-muted/50 [&>td]:py-2 even:bg-muted/30',
                    selectedIds.has(order.id) && 'bg-primary/5'
                  )}
                >
                  <TableCell className="pl-4">
                    <Checkbox
                      checked={selectedIds.has(order.id)}
                      onCheckedChange={() => toggleSelect(order.id)}
                    />
                  </TableCell>
                  <TableCell className="text-xs font-medium truncate">
                    <span
                      className="cursor-pointer hover:underline"
                      onClick={() => onViewDetails(order)}
                    >
                      {order.order_number}
                    </span>
                  </TableCell>
                  <TableCell className="text-xs truncate text-muted-foreground">
                    {carName}
                  </TableCell>
                  <TableCell className="text-muted-foreground text-xs truncate">
                    {formattedDate}
                  </TableCell>
                  <TableCell className="text-muted-foreground text-xs truncate">
                    {getMechanicName(order)}
                  </TableCell>
                  <TableCell className="text-muted-foreground text-xs truncate">
                    {workDescription}
                  </TableCell>
                  <TableCell className="text-xs font-medium truncate">{formattedTotal}</TableCell>
                  <TableCell>
                    <Select
                      value={order.status || 'scheduled'}
                      onValueChange={(val) => onStatusChange(order.id, val)}
                    >
                      <SelectTrigger
                        className={cn(
                          'h-7 w-[140px] text-xs md:text-xs font-medium px-2.5 py-1',
                          serviceStatusTriggerClass(order.status || 'scheduled')
                        )}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="[&_*]:!text-xs">
                        {SERVICE_STATUS_OPTIONS.map((option) => (
                          <SelectItem
                            key={option.value}
                            value={option.value}
                            className="text-xs py-1 pl-6"
                          >
                            {option.label}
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
                        className="h-7 w-7"
                        onClick={() => onViewDetails(order)}
                        title="Detalii"
                        aria-label="Detalii comandă"
                      >
                        <Eye className="h-3.5 w-3.5 text-muted-foreground" />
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

      {renderPagination()}
    </div>
  );
}
