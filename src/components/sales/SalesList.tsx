import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  FileText,
  MoreVertical,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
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
import type { Contract } from '@/hooks/useContracts';
import { SALE_STATUSES, type SaleWithRelations } from '@/hooks/useSales';
import { cn } from '@/lib/utils';
import { FinancialBadge, SaleStatusBadge } from './SaleStatusBadge';

interface SalesListProps {
  sales: SaleWithRelations[];
  isLoading: boolean;
  contracts?: Contract[];
  onView: (sale: SaleWithRelations) => void;
  onEdit?: (sale: SaleWithRelations) => void;
  onStatusChange?: (sale: SaleWithRelations, newStatus: string) => void;
  onAdd?: () => void;
  selectedIds: Set<string>;
  onSelectionChange: (ids: Set<string>) => void;
  onBatchStatusChange?: (status: string) => void;
  onBatchDelete?: () => void;
  onBatchExport?: () => void;
  onClearSelection?: () => void;
}

const ITEMS_PER_PAGE = 20;

function getCustomerName(sale: SaleWithRelations) {
  if (!sale.customer) return '—';
  if (sale.customer.customer_type === 'business') return sale.customer.company_name || '—';
  return [sale.customer.first_name, sale.customer.last_name].filter(Boolean).join(' ') || '—';
}

function getCarLabel(sale: SaleWithRelations) {
  if (!sale.car) return '—';
  return `${sale.car.make} ${sale.car.model}`;
}

function getFinancial(sale: SaleWithRelations): string {
  return (sale.substatus as Record<string, string>)?.financial || 'unpaid';
}

function saleStatusTriggerClass(status: string) {
  const found = SALE_STATUSES.find((s) => s.value === status);
  return found?.color || '';
}

export function SalesList({
  sales,
  isLoading,
  contracts = [],
  onView,
  onEdit,
  onStatusChange,
  onAdd,
  selectedIds,
  onSelectionChange,
  onBatchStatusChange,
  onBatchDelete,
  onBatchExport,
  onClearSelection,
}: SalesListProps) {
  const [currentPage, setCurrentPage] = useState(1);
  const listRef = useRef<HTMLDivElement>(null);

  const goToPage = (page: number) => {
    setCurrentPage(page);
    listRef.current?.closest('main')?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const docMap = new Map<string, number>();
  for (const contract of contracts) {
    if (!contract.customer_id) continue;
    const key = `${contract.customer_id}__${contract.car_id || ''}`;
    docMap.set(key, (docMap.get(key) || 0) + 1);
  }

  const totalPages = Math.max(1, Math.ceil(sales.length / ITEMS_PER_PAGE));
  const page = Math.min(currentPage, totalPages);
  useEffect(() => {
    if (currentPage > totalPages) setCurrentPage(totalPages);
  }, [totalPages, currentPage]);
  const startIndex = (page - 1) * ITEMS_PER_PAGE;
  const paginatedSales = sales.slice(startIndex, startIndex + ITEMS_PER_PAGE);

  const toggleSelect = (id: string) => {
    const next = new Set(selectedIds);
    next.has(id) ? next.delete(id) : next.add(id);
    onSelectionChange(next);
  };

  const allPageSelected =
    paginatedSales.length > 0 && paginatedSales.every((sale) => selectedIds.has(sale.id));
  const someSelected = selectedIds.size > 0;

  const toggleAll = () => {
    if (allPageSelected) {
      const pageIds = new Set(paginatedSales.map((sale) => sale.id));
      onSelectionChange(new Set([...selectedIds].filter((id) => !pageIds.has(id))));
    } else {
      onSelectionChange(new Set([...selectedIds, ...paginatedSales.map((sale) => sale.id)]));
    }
  };

  if (!isLoading && sales.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <div className="rounded-full bg-muted p-4">
          <Eye className="h-12 w-12 text-muted-foreground" />
        </div>
        <h3 className="mt-4 text-lg font-semibold">Nu există vânzări</h3>
        {onAdd && (
          <>
            <p className="mt-1 text-sm text-muted-foreground">
              Adaugă prima vânzare pentru a începe.
            </p>
            <Button className="mt-4" onClick={onAdd}>
              <Plus className="mr-2 h-4 w-4" />
              Adaugă vânzare
            </Button>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4" ref={listRef}>
      <div className="grid gap-3 lg:hidden">
        {paginatedSales.map((sale) => (
          <Card key={sale.id} className={cn('p-4', selectedIds.has(sale.id) && 'ring-2 ring-primary')}>
            <div className="flex items-start justify-between gap-3">
              <Checkbox
                checked={selectedIds.has(sale.id)}
                onCheckedChange={() => toggleSelect(sale.id)}
                onClick={(e) => e.stopPropagation()}
                className="mt-1 shrink-0"
              />
              <div className="flex-1 min-w-0 space-y-2">
                <div className="flex items-center gap-2 flex-wrap">
                  {sale.customer ? (
                    <Link
                      to={`/customers/${sale.customer.id}`}
                      className="font-medium truncate hover:underline text-left w-full text-primary"
                    >
                      {getCustomerName(sale)}
                    </Link>
                  ) : (
                    <span className="font-medium truncate w-full">—</span>
                  )}
                  <SaleStatusBadge status={sale.status} />
                </div>
                <div className="flex flex-col gap-1 text-sm text-muted-foreground">
                  {sale.car ? (
                    <Link to={`/cars/${sale.car.id}`} className="truncate hover:underline">
                      {getCarLabel(sale)}
                    </Link>
                  ) : (
                    <span className="truncate">—</span>
                  )}
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-medium">
                    {sale.sale_price.toLocaleString('ro-RO')} RON
                  </span>
                  <FinancialBadge financial={getFinancial(sale)} />
                  {(() => {
                    const count = docMap.get(`${sale.customer_id}__${sale.car_id || ''}`) || 0;
                    if (count === 0) return null;
                    return (
                      <button
                        type="button"
                        className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-primary transition-colors"
                        onClick={(e) => {
                          e.stopPropagation();
                          window.open(
                            `/documente/lista?customerId=${sale.customer_id}&carId=${sale.car_id || ''}`,
                            '_self'
                          );
                        }}
                        title="Vezi documente"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        <span>{count}</span>
                      </button>
                    );
                  })()}
                </div>
              </div>
              <div className="flex items-center gap-1">
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 shrink-0"
                  onClick={() => onView(sale)}
                >
                  <Eye className="h-4 w-4 text-muted-foreground" />
                </Button>
                {onEdit && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 shrink-0"
                    onClick={() => onEdit(sale)}
                  >
                    <Pencil className="h-4 w-4 text-muted-foreground" />
                  </Button>
                )}
              </div>
            </div>
          </Card>
        ))}
      </div>

      <div className="hidden lg:block rounded-md border overflow-auto bg-white dark:bg-background">
        <Table className="table-fixed w-full">
          <colgroup>
            <col style={{ width: '4%' }} />
            <col style={{ width: '16%' }} />
            <col style={{ width: '14%' }} />
            <col style={{ width: '8%' }} />
            <col style={{ width: '8%' }} />
            <col style={{ width: '7%' }} />
            <col style={{ width: '7%' }} />
            <col style={{ width: '7%' }} />
            <col style={{ width: '7%' }} />
            <col style={{ width: '16%' }} />
            <col style={{ width: '8%' }} />
          </colgroup>
          <TableHeader className="sticky top-0 z-10">
            <TableRow className="bg-muted/40 dark:bg-muted/40 [&>th]:py-1.5 [&>th]:text-[12.5px]">
              <TableHead>
                <Checkbox
                  checked={allPageSelected ? true : someSelected ? 'indeterminate' : false}
                  onCheckedChange={toggleAll}
                  aria-label="Selectează toate vânzările"
                />
              </TableHead>
              {someSelected || allPageSelected ? (
                <TableHead colSpan={10}>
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
                          {SALE_STATUSES.map((status) => (
                            <DropdownMenuItem
                              key={status.value}
                              className="text-xs"
                              onSelect={() => onBatchStatusChange(status.value)}
                            >
                              {status.label}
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
                      <Button variant="outline" size="sm" className="h-7 text-xs" onClick={onBatchExport}>
                        <Download className="h-3 w-3 mr-1" />
                        Export
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 w-7 px-0"
                      onClick={() => onClearSelection?.()}
                    >
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </TableHead>
              ) : (
                <>
                  <TableHead className="text-xs uppercase tracking-wider">Client</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider">Mașină</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider">Agent</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider">Data</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider">Plată</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider">Sumă</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider">Rest</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider">Documente</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider">Status</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider whitespace-nowrap">
                    Acțiuni
                  </TableHead>
                </>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {paginatedSales.map((sale) => (
              <TableRow
                key={sale.id}
                className={cn(
                  'h-[57px] bg-white dark:bg-background hover:bg-muted/50 [&>td]:py-2 even:bg-muted/30',
                  selectedIds.has(sale.id) && 'bg-primary/5'
                )}
              >
                <TableCell className="pl-4">
                  <Checkbox
                    checked={selectedIds.has(sale.id)}
                    onCheckedChange={() => toggleSelect(sale.id)}
                  />
                </TableCell>
                <TableCell className="text-xs font-medium truncate">
                  {sale.customer ? (
                    <Link to={`/customers/${sale.customer.id}`} className="cursor-pointer hover:underline text-primary">
                      {getCustomerName(sale)}
                    </Link>
                  ) : (
                    '—'
                  )}
                </TableCell>
                <TableCell className="text-muted-foreground text-xs truncate">
                  {sale.car ? (
                    <Link to={`/cars/${sale.car.id}`} className="hover:underline text-primary">
                      {getCarLabel(sale)}
                    </Link>
                  ) : (
                    '—'
                  )}
                </TableCell>
                <TableCell className="text-muted-foreground text-xs truncate">
                  {sale.agent?.full_name || '—'}
                </TableCell>
                <TableCell className="text-muted-foreground text-xs truncate">
                  {sale.created_at
                    ? new Date(sale.created_at).toLocaleDateString('ro-RO', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })
                    : '—'}
                </TableCell>
                <TableCell>
                  <FinancialBadge financial={getFinancial(sale)} />
                </TableCell>
                <TableCell className="text-xs font-medium">
                  {sale.sale_price.toLocaleString('ro-RO')} RON
                </TableCell>
                <TableCell
                  className={cn(
                    'text-xs',
                    (sale.remaining_amount || 0) > 0
                      ? 'text-red-600 font-medium'
                      : 'text-muted-foreground'
                  )}
                >
                  {(sale.remaining_amount || 0) > 0
                    ? `${sale.remaining_amount || 0}`.toLocaleString('ro-RO')
                    : '0'}
                </TableCell>
                <TableCell className="text-xs text-muted-foreground">
                  {(() => {
                    const count = docMap.get(`${sale.customer_id}__${sale.car_id || ''}`) || 0;
                    if (count === 0) return '—';
                    return (
                      <button
                        type="button"
                        className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-primary transition-colors"
                        onClick={() =>
                          window.open(
                            `/documente/lista?customerId=${sale.customer_id}&carId=${sale.car_id || ''}`,
                            '_self'
                          )
                        }
                        title="Vezi documente"
                      >
                        <FileText className="h-3 w-3" />
                        <span className="font-medium">{count}</span>
                      </button>
                    );
                  })()}
                </TableCell>
                <TableCell>
                  {onStatusChange ? (
                    <Select value={sale.status} onValueChange={(val) => onStatusChange(sale, val)}>
                      <SelectTrigger
                        className={cn(
                          'h-7 w-[140px] text-xs md:text-xs font-medium px-2.5 py-1 [&>span]:line-clamp-none [&>span]:truncate',
                          saleStatusTriggerClass(sale.status)
                        )}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="[&_*]:!text-xs">
                        {SALE_STATUSES.map((s) => (
                          <SelectItem key={s.value} value={s.value} className="text-xs py-1 pl-6">
                            {s.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <SaleStatusBadge status={sale.status} />
                  )}
                </TableCell>
                <TableCell>
                  <div className="flex items-center gap-0.5">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7"
                      onClick={() => onView(sale)}
                      title="Detalii"
                      aria-label="Detalii vânzare"
                    >
                      <Eye className="h-3.5 w-3.5 text-muted-foreground" />
                    </Button>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          aria-label="Mai multe acțiuni"
                        >
                          <MoreVertical className="h-3.5 w-3.5" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-48">
                        {onEdit && (
                          <DropdownMenuItem onSelect={() => onEdit(sale)}>
                            <Pencil className="mr-2 h-4 w-4" />
                            Editează
                          </DropdownMenuItem>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {sales.length > 0 && (
        <div className="flex items-center justify-between gap-2 px-2">
          <p className="text-sm text-muted-foreground">
            {`Afișare ${startIndex + 1}-${Math.min(startIndex + ITEMS_PER_PAGE, sales.length)} din ${sales.length} vânzări`}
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
                const items: JSX.Element[] = [];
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
}
