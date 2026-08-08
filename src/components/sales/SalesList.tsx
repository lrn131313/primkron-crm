import {
  Banknote,
  ChevronDown,
  Download,
  Eye,
  MoreVertical,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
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
import { useListPagination } from '@/hooks/useListPagination';
import { SALE_STATUSES, type SaleWithRelations } from '@/hooks/useSales';
import { getSaleCarLabel, getSaleCustomerName, getSaleTypeLabel } from '@/lib/saleLabel';
import { textDateLipsa } from '@/lib/sales/dateLipsa';
import { cn } from '@/lib/utils';
import { SaleStatusBadge } from './SaleStatusBadge';

interface SalesListProps {
  sales: SaleWithRelations[];
  isLoading: boolean;
  /**
   * Câte rânduri există pe SERVER. Subsolul arăta câte s-au ÎNCĂRCAT, iar omul
   * citea „astea sunt toate" — la Maşini scria „din 25" pentru un dealer cu 48.
   */
  serverTotal?: number | null;

  onView: (sale: SaleWithRelations) => void;
  onEdit?: (sale: SaleWithRelations) => void;
  onStatusChange?: (sale: SaleWithRelations, newStatus: string) => void;
  onAddPayment?: (sale: SaleWithRelations) => void;
  onDelete?: (sale: SaleWithRelations) => void;
  onAdd?: () => void;
  selectedIds?: Set<string>;
  onSelectionChange?: (ids: Set<string>) => void;
  onBatchStatusChange?: (status: string) => void;
  onBatchDelete?: () => void;
  onBatchExport?: () => void;
  onClearSelection?: () => void;
  /** V-U17 — server keyset pagination wiring (mirrors CustomersList) */
  hasMore?: boolean;
  onLoadMore?: () => void;
  isFetchingNextPage?: boolean;
}

function saleStatusTriggerClass(status: string) {
  const found = SALE_STATUSES.find((s) => s.value === status);
  return found?.color || '';
}

interface SaleActionsDropdownProps {
  sale: SaleWithRelations;
  onView: (sale: SaleWithRelations) => void;
  onEdit?: (sale: SaleWithRelations) => void;
  onAddPayment?: (sale: SaleWithRelations) => void;
  onStatusChange?: (sale: SaleWithRelations, newStatus: string) => void;
  onDelete?: (sale: SaleWithRelations) => void;
}

function SaleActionsDropdown({
  sale,
  onView,
  onEdit,
  onAddPayment,
  onStatusChange,
  onDelete,
}: SaleActionsDropdownProps) {
  const allowAddPayment = !!onAddPayment && sale.status !== 'pierdut';
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="h-7 w-7" aria-label="Mai multe acțiuni">
          <MoreVertical className="h-3.5 w-3.5 text-muted-foreground" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        {allowAddPayment && (
          <>
            <DropdownMenuItem onSelect={() => onAddPayment!(sale)}>
              <Banknote className="mr-2 h-4 w-4" />
              Adaugă plată
            </DropdownMenuItem>
            <DropdownMenuSeparator />
          </>
        )}
        <DropdownMenuItem onSelect={() => onView(sale)}>
          <Eye className="mr-2 h-4 w-4" />
          Detalii
        </DropdownMenuItem>
        {onEdit && (
          <DropdownMenuItem onSelect={() => onEdit(sale)}>
            <Pencil className="mr-2 h-4 w-4" />
            Editează
          </DropdownMenuItem>
        )}
        {onStatusChange && (
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <RefreshCw className="mr-2 h-4 w-4" />
              Schimbă status
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              {SALE_STATUSES.map((status) => (
                <DropdownMenuItem
                  key={status.value}
                  disabled={status.value === sale.status}
                  onSelect={() => onStatusChange(sale, status.value)}
                >
                  {status.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        )}
        {onDelete && (
          <DropdownMenuItem
            onSelect={() => onDelete(sale)}
            className="text-destructive focus:text-destructive"
          >
            <Trash2 className="mr-2 h-4 w-4" />
            Șterge
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const EMPTY_SET = new Set<string>();
const NOOP_SELECTION = () => {};

export function SalesList({
  sales,
  isLoading,
  serverTotal,
  onView,
  onEdit,
  onStatusChange,
  onAddPayment,
  onDelete,
  onAdd,
  selectedIds = EMPTY_SET,
  onSelectionChange = NOOP_SELECTION,
  onBatchStatusChange,
  onBatchDelete,
  onBatchExport,
  onClearSelection,
  hasMore,
  onLoadMore,
  isFetchingNextPage,
}: SalesListProps) {
  const listRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const fmt = useCurrencyFormat();

  const {
    page,
    totalPages,
    startIndex,
    pageSize,
    totalCount,
    paginated: paginatedSales,
    goToPage: setPage,
  } = useListPagination(sales);

  // V-U17 — IntersectionObserver pe sentinel: când userul navighează la o
  // pagină pentru care nu sunt încă rânduri în buffer (sau scrolează jos pe
  // pagina curentă), declanșează server load-more. Mirror direct
  // CustomersList:79-91.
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

  const goToPage = (next: number) => {
    setPage(next);
    listRef.current?.closest('main')?.scrollTo({ top: 0, behavior: 'smooth' });
  };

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
          <TrendingUp className="h-12 w-12 text-muted-foreground" />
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
          <Card
            key={sale.id}
            className={cn('p-4', selectedIds.has(sale.id) && 'ring-2 ring-primary')}
          >
            <div className="flex items-start justify-between gap-3">
              <Checkbox
                checked={selectedIds.has(sale.id)}
                onCheckedChange={() => toggleSelect(sale.id)}
                onClick={(e) => e.stopPropagation()}
                className="mt-1 shrink-0"
              />
              <div className="flex-1 min-w-0 space-y-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    className="text-left text-primary hover:underline"
                    onClick={() => onView(sale)}
                  >
                    <span className="block truncate font-medium">{getSaleCustomerName(sale)}</span>
                    {getSaleCarLabel(sale) && (
                      <span className="block truncate text-xs text-muted-foreground">
                        {getSaleCarLabel(sale)}
                      </span>
                    )}
                  </button>
                  <SaleStatusBadge status={sale.status} />
                </div>
                <div className="flex items-center gap-2 flex-wrap text-xs text-muted-foreground">
                  <span className="rounded-full bg-muted px-2 py-0.5">
                    {getSaleTypeLabel(sale.sale_type)}
                  </span>
                  {textDateLipsa(sale) && (
                    <>
                      <span className="text-muted-foreground/40">•</span>
                      <span className="text-red-500 font-medium">! {textDateLipsa(sale)}</span>
                    </>
                  )}
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-medium">{fmt(sale.sale_price, 'EUR')}</span>
                  <span
                    className={cn(
                      'text-sm',
                      (sale.remaining_amount || 0) > 0
                        ? 'text-red-600 font-medium'
                        : 'text-muted-foreground'
                    )}
                  >
                    Rest: {fmt(sale.remaining_amount || 0, 'EUR')}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-0.5">
                <SaleActionsDropdown
                  sale={sale}
                  onView={onView}
                  onEdit={onEdit}
                  onAddPayment={onAddPayment}
                  onStatusChange={onStatusChange}
                  onDelete={onDelete}
                />
              </div>
            </div>
          </Card>
        ))}
      </div>

      <div className="hidden lg:block rounded-md border overflow-auto bg-white dark:bg-background">
        <Table className="table-fixed w-full">
          <colgroup>
            <col style={{ width: '4%' }} />
            <col style={{ width: '22%' }} />
            <col style={{ width: '8%' }} />
            <col style={{ width: '13%' }} />
            <col style={{ width: '10%' }} />
            <col style={{ width: '8%' }} />
            <col style={{ width: '11%' }} />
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
                      onClick={() => onClearSelection?.()}
                    >
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </TableHead>
              ) : (
                <>
                  <TableHead className="text-xs uppercase tracking-wider">Vânzare</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider">Tip</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider">Agent</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider">Sumă</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider">Rest</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider">Livrare</TableHead>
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
                  <button
                    type="button"
                    className="cursor-pointer text-left hover:underline"
                    onClick={() => onView(sale)}
                  >
                    <span className="block truncate">{getSaleCustomerName(sale)}</span>
                    {getSaleCarLabel(sale) && (
                      <span className="block truncate text-[11px] font-normal text-muted-foreground">
                        {getSaleCarLabel(sale)}
                      </span>
                    )}
                  </button>
                </TableCell>
                <TableCell className="text-muted-foreground text-xs truncate">
                  {getSaleTypeLabel(sale.sale_type)}
                  {textDateLipsa(sale) && (
                    <span className="block text-red-500 font-medium">! {textDateLipsa(sale)}</span>
                  )}
                </TableCell>
                <TableCell className="text-muted-foreground text-xs truncate">
                  {sale.agent?.full_name || '—'}
                </TableCell>
                <TableCell className="text-xs font-medium">{fmt(sale.sale_price, 'EUR')}</TableCell>
                <TableCell
                  className={cn(
                    'text-xs',
                    (sale.remaining_amount || 0) > 0
                      ? 'text-red-600 font-medium'
                      : 'text-muted-foreground'
                  )}
                >
                  {/* Coloana afișa un număr gol, fără monedă. După ce „Sumă" a
                      trecut prin comutator, „Rest" ar fi rămas în euro pe un
                      rând afișat în lei — două unități pe același rând.

                      Ocolirea formatterului („: '0'") a dispărut: `formatPrice`
                      nu mai confundă zero cu valoare lipsă. */}
                  {fmt(sale.remaining_amount, 'EUR')}
                </TableCell>
                <TableCell className="text-muted-foreground text-xs truncate">
                  {(() => {
                    const d = sale.actual_delivery_date || sale.estimated_delivery_date;
                    return d
                      ? new Date(d).toLocaleDateString('ro-RO', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        })
                      : '—';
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
                    <SaleActionsDropdown
                      sale={sale}
                      onView={onView}
                      onEdit={onEdit}
                      onAddPayment={onAddPayment}
                      onStatusChange={onStatusChange}
                      onDelete={onDelete}
                    />
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* V-U17 — sentinel pentru auto-load-more pe scroll/page-change */}
      <div ref={sentinelRef} aria-hidden="true" className="h-px" />

      <ListPaginationFooter
        page={page}
        totalPages={totalPages}
        totalCount={totalCount}
        serverTotal={serverTotal}
        startIndex={startIndex}
        pageSize={pageSize}
        itemLabel={{ singular: 'vânzare', plural: 'vânzări' }}
        onPageChange={goToPage}
      />
    </div>
  );
}
