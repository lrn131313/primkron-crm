import { Plus, Wrench, X } from 'lucide-react';
import { useRef } from 'react';
import { Button } from '@/components/ui/button';
import { ListPaginationFooter } from '@/components/ui/list-pagination-footer';
import { Skeleton } from '@/components/ui/skeleton';
import { useListPagination } from '@/hooks/useListPagination';
import type { ServiceOrderWithRelations } from '@/hooks/useServiceOrders';
import { ServicesDesktopTable } from './ServicesDesktopTable';
import { ServicesMobileCards } from './ServicesMobileCards';

interface ServiceListProps {
  orders: ServiceOrderWithRelations[];
  isLoading: boolean;
  /**
   * Câte rânduri există pe SERVER. Subsolul arăta câte s-au ÎNCĂRCAT, iar omul
   * citea „astea sunt toate" — la Maşini scria „din 25" pentru un dealer cu 48.
   */
  serverTotal?: number | null;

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
  /** Ca lista goală să nu spună „n-ai nicio comandă" când de fapt filtrezi. */
  areFiltreActive?: boolean;
  onResetFilters?: () => void;
}

export function ServiceList({
  orders,
  isLoading,
  serverTotal,
  areFiltreActive = false,
  onResetFilters,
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
  const listRef = useRef<HTMLDivElement>(null);

  const {
    page,
    totalPages,
    startIndex,
    pageSize,
    totalCount,
    paginated: paginatedOrders,
    goToPage: setPage,
  } = useListPagination(orders);

  const goToPage = (next: number) => {
    setPage(next);
    listRef.current?.closest('main')?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const toggleSelect = (id: string) => {
    const next = new Set(selectedIds);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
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
          {['m-a', 'm-b', 'm-c'].map((key) => (
            <Skeleton key={key} className="h-32 w-full rounded-md" />
          ))}
        </div>
        <div className="hidden lg:block space-y-2">
          {['d-a', 'd-b', 'd-c', 'd-d', 'd-e'].map((key) => (
            <Skeleton key={key} className="h-14 w-full rounded-md" />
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
        <h3 className="mt-4 text-lg font-semibold">
          {areFiltreActive
            ? 'Nicio comandă nu corespunde filtrelor'
            : 'Nu există comenzi de service'}
        </h3>
        <p className="mt-1 text-sm text-muted-foreground">
          {areFiltreActive
            ? 'Ai comenzi în service, dar niciuna nu trece de filtrele puse acum.'
            : 'Adaugă prima comandă de service pentru a începe.'}
        </p>
        {areFiltreActive ? (
          <Button variant="outline" className="mt-4" onClick={onResetFilters}>
            <X className="mr-2 h-4 w-4" />
            Resetează filtrele
          </Button>
        ) : (
          <Button className="mt-4" onClick={onAdd}>
            <Plus className="mr-2 h-4 w-4" />
            Adaugă comandă
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4" ref={listRef}>
      <ServicesMobileCards
        orders={paginatedOrders}
        selectedIds={selectedIds}
        onToggleSelect={toggleSelect}
        onViewDetails={onViewDetails}
        onEdit={onEdit}
        onDelete={onDelete}
        onStatusChange={onStatusChange}
      />

      <ServicesDesktopTable
        orders={paginatedOrders}
        selectedIds={selectedIds}
        allPageSelected={allPageSelected}
        someSelected={someSelected}
        onToggleAll={toggleAll}
        onToggleSelect={toggleSelect}
        onViewDetails={onViewDetails}
        onEdit={onEdit}
        onDelete={onDelete}
        onStatusChange={onStatusChange}
        onBatchStatusChange={onBatchStatusChange}
        onBatchDelete={onBatchDelete}
        onBatchExport={onBatchExport}
        onClearSelection={onClearSelection}
      />

      <ListPaginationFooter
        page={page}
        totalPages={totalPages}
        totalCount={totalCount}
        serverTotal={serverTotal}
        startIndex={startIndex}
        pageSize={pageSize}
        itemLabel={{ singular: 'comandă', plural: 'comenzi' }}
        onPageChange={goToPage}
      />
    </div>
  );
}
