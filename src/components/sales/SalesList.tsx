import { Copy, Eye, FileText, HandCoins, Pencil } from 'lucide-react';
import { useMemo, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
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
}: SalesListProps) {
  const navigate = useNavigate();
  const [currentPage, setCurrentPage] = useState(1);
  const listRef = useRef<HTMLDivElement>(null);

  // Build a map of (customer_id + car_id) -> document count
  const docCountMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const contract of contracts) {
      if (!contract.customer_id) continue;
      const key = `${contract.customer_id}__${contract.car_id || ''}`;
      map.set(key, (map.get(key) || 0) + 1);
    }
    return map;
  }, [contracts]);

  const goToPage = (page: number) => {
    setCurrentPage(page);
    listRef.current?.closest('main')?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const totalPages = Math.max(1, Math.ceil(sales.length / ITEMS_PER_PAGE));
  const validPage = Math.min(currentPage, totalPages);
  useEffect(() => {
    if (currentPage > totalPages) setCurrentPage(totalPages);
  }, [totalPages, currentPage]);
  const startIndex = (validPage - 1) * ITEMS_PER_PAGE;
  const paginatedSales = sales.slice(startIndex, startIndex + ITEMS_PER_PAGE);

  if (isLoading) {
    return (
      <div className="space-y-2">
        {[1, 2, 3, 4, 5].map((i) => (
          <Skeleton key={i} className="h-[52px] w-full rounded-md" />
        ))}
      </div>
    );
  }

  if (sales.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <div className="rounded-full bg-muted p-4">
          <HandCoins className="h-12 w-12 text-muted-foreground" />
        </div>
        <h3 className="mt-4 text-lg font-semibold">Nicio vânzare</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Vânzările apar automat când un deal din Pipeline este câștigat.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 flex-1 min-h-0" ref={listRef}>
      {/* Mobile & Tablet: Card view */}
      <div className="grid gap-3 lg:hidden">
        {paginatedSales.map((sale) => (
          <Card key={sale.id} className="p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex-1 min-w-0 space-y-2">
                <div className="flex items-center gap-2 flex-wrap">
                  {sale.customer ? (
                    <Link
                      to={`/customers/${sale.customer.id}`}
                      className="font-medium truncate hover:underline text-primary"
                    >
                      {getCustomerName(sale)}
                    </Link>
                  ) : (
                    <span className="font-medium truncate">—</span>
                  )}
                  <SaleStatusBadge status={sale.status} />
                </div>
                <div className="flex flex-col gap-1 text-sm text-muted-foreground">
                  {sale.car ? (
                    <Link to={`/cars/${sale.car.id}`} className="truncate hover:underline">
                      {getCarLabel(sale)} · {sale.car?.stock_number || ''}
                    </Link>
                  ) : (
                    <span className="truncate">—</span>
                  )}
                  {sale.customer?.phone && <span>{sale.customer.phone}</span>}
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium">
                    {sale.sale_price.toLocaleString('ro-RO')} RON
                  </span>
                  <FinancialBadge financial={getFinancial(sale)} />
                  {(() => {
                    const count = docCountMap.get(`${sale.customer_id}__${sale.car_id || ''}`) || 0;
                    if (count === 0) return null;
                    return (
                      <button
                        type="button"
                        className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-primary transition-colors"
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(
                            `/documente/lista?customerId=${sale.customer_id}&carId=${sale.car_id || ''}`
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
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 shrink-0"
                onClick={() => onView(sale)}
              >
                <Eye className="h-4 w-4 text-muted-foreground" />
              </Button>
            </div>
          </Card>
        ))}
      </div>

      {/* Desktop: Table view */}
      <div className="hidden lg:block rounded-md border overflow-auto flex-1 min-h-[50vh] bg-white dark:bg-background">
        <Table className="table-fixed w-full">
          <colgroup>
            <col style={{ width: '15%' }} />
            <col style={{ width: '17%' }} />
            <col style={{ width: '9%' }} />
            <col style={{ width: '7%' }} />
            <col style={{ width: '7%' }} />
            <col style={{ width: '7%' }} />
            <col style={{ width: '7%' }} />
            <col style={{ width: '6%' }} />
            <col style={{ width: '16%' }} />
            <col style={{ width: '9%' }} />
          </colgroup>
          <TableHeader className="sticky top-0 z-10 bg-muted/40 dark:bg-muted/40">
            <TableRow className="bg-muted/40 dark:bg-muted/40 [&>th]:py-1.5 [&>th]:text-[12.5px]">
              <TableHead>Client</TableHead>
              <TableHead>Mașină</TableHead>
              <TableHead>Agent</TableHead>
              <TableHead>Data</TableHead>
              <TableHead>Plată</TableHead>
              <TableHead>Sumă</TableHead>
              <TableHead>Rest</TableHead>
              <TableHead>Documente</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Acțiuni</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {paginatedSales.map((sale) => (
              <TableRow key={sale.id} className="bg-white dark:bg-background hover:bg-muted/30">
                <TableCell className="font-medium truncate">
                  {sale.customer ? (
                    <Link
                      to={`/customers/${sale.customer.id}`}
                      className="hover:underline text-primary"
                    >
                      {getCustomerName(sale)}
                    </Link>
                  ) : (
                    <span>—</span>
                  )}
                  <div className="text-xs text-muted-foreground font-normal truncate">
                    {sale.customer?.phone || ''}
                  </div>
                  {sale.customer?.email && (
                    <div className="text-xs text-muted-foreground font-normal truncate">
                      {sale.customer.email}
                    </div>
                  )}
                </TableCell>
                <TableCell className="truncate">
                  {sale.car ? (
                    <Link
                      to={`/cars/${sale.car.id}`}
                      className="text-sm hover:underline text-primary"
                    >
                      {getCarLabel(sale)}
                    </Link>
                  ) : (
                    <span className="text-sm">—</span>
                  )}
                  <div className="text-xs text-muted-foreground truncate">
                    {sale.car?.stock_number || ''}
                  </div>
                  {sale.car?.vin && (
                    <button
                      type="button"
                      className="text-xs text-muted-foreground truncate hover:text-foreground transition-colors flex items-center gap-1 text-left group"
                      onClick={() => {
                        navigator.clipboard.writeText(sale.car?.vin || '');
                        toast.success('VIN copiat');
                      }}
                    >
                      <span className="truncate">{sale.car.vin}</span>
                      <Copy className="h-3 w-3 shrink-0 opacity-50 group-hover:opacity-100 transition-opacity" />
                    </button>
                  )}
                </TableCell>
                <TableCell>
                  {sale.agent ? (
                    <span className="text-sm truncate">{sale.agent.full_name}</span>
                  ) : (
                    <span className="text-xs text-muted-foreground">—</span>
                  )}
                </TableCell>
                <TableCell className="text-xs text-muted-foreground">
                  {new Date(sale.created_at).toLocaleDateString('ro-RO', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                  })}
                </TableCell>
                <TableCell>
                  <FinancialBadge financial={getFinancial(sale)} />
                </TableCell>
                <TableCell className="text-sm font-medium">
                  {sale.sale_price.toLocaleString('ro-RO')}
                </TableCell>
                <TableCell
                  className={cn(
                    'text-sm',
                    (sale.remaining_amount || 0) > 0
                      ? 'text-red-600 font-medium'
                      : 'text-muted-foreground'
                  )}
                >
                  {(sale.remaining_amount || 0) > 0
                    ? (sale.remaining_amount || 0).toLocaleString('ro-RO')
                    : '0'}
                </TableCell>
                <TableCell>
                  {(() => {
                    const count = docCountMap.get(`${sale.customer_id}__${sale.car_id || ''}`) || 0;
                    if (count === 0)
                      return <span className="text-xs text-muted-foreground">—</span>;
                    return (
                      <button
                        type="button"
                        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-primary transition-colors"
                        onClick={() =>
                          navigate(
                            `/documente/lista?customerId=${sale.customer_id}&carId=${sale.car_id || ''}`
                          )
                        }
                        title="Vezi documente"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        <span className="font-medium">{count}</span>
                      </button>
                    );
                  })()}
                </TableCell>
                <TableCell>
                  {onStatusChange ? (
                    <div>
                      <Select
                        value={sale.status}
                        onValueChange={(val) => onStatusChange(sale, val)}
                      >
                        <SelectTrigger
                          className={cn(
                            'h-7 w-[155px] text-xs font-medium [&>span]:line-clamp-none [&>span]:truncate',
                            saleStatusTriggerClass(sale.status)
                          )}
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {SALE_STATUSES.map((s) => (
                            <SelectItem key={s.value} value={s.value}>
                              {s.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  ) : (
                    <span className="text-sm">
                      {SALE_STATUSES.find((s) => s.value === sale.status)?.label || sale.status}
                    </span>
                  )}
                </TableCell>
                <TableCell>
                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      onClick={() => onView(sale)}
                      title="Detalii"
                      aria-label="Detalii vânzare"
                    >
                      <Eye className="h-4 w-4 text-muted-foreground" />
                    </Button>
                    {onEdit && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => onEdit(sale)}
                        title="Editează"
                        aria-label="Editează vânzare"
                      >
                        <Pencil className="h-4 w-4 text-muted-foreground" />
                      </Button>
                    )}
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
            Afișare {startIndex + 1}-{Math.min(startIndex + ITEMS_PER_PAGE, sales.length)} din{' '}
            {sales.length} vânzări
          </p>
        </div>
      )}
    </div>
  );
}
