import { ChevronLeft, ChevronRight, Plus, Wrench } from 'lucide-react';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import type { ServiceOrderWithRelations } from '@/hooks/useServiceOrders';
import { ServicesDesktopTable } from './ServicesDesktopTable';
import { ServicesMobileCards } from './ServicesMobileCards';
import { ITEMS_PER_PAGE } from './service-list-utils';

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

  const totalPages = Math.max(1, Math.ceil(orders.length / ITEMS_PER_PAGE));
  const page = Math.min(currentPage, totalPages);

  useEffect(() => {
    if (currentPage > totalPages) setCurrentPage(totalPages);
  }, [totalPages, currentPage]);

  const goToPage = (next: number) => {
    setCurrentPage(next);
    listRef.current?.closest('main')?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const startIndex = (page - 1) * ITEMS_PER_PAGE;
  const paginatedOrders = orders.slice(startIndex, startIndex + ITEMS_PER_PAGE);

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

      {renderPagination(page, totalPages, startIndex, orders.length, goToPage)}
    </div>
  );
}

function renderPagination(
  page: number,
  totalPages: number,
  startIndex: number,
  totalCount: number,
  goToPage: (page: number) => void
): ReactNode {
  if (totalCount === 0) return null;

  const pageButtons: ReactNode[] = [];
  if (totalPages <= 7) {
    for (let p = 1; p <= totalPages; p++) {
      pageButtons.push(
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
    pageButtons.push(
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
      pageButtons.push(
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
      pageButtons.push(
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
      pageButtons.push(
        <span
          key="ellipsis-right"
          className="flex h-8 w-8 items-center justify-center text-sm text-muted-foreground"
        >
          …
        </span>
      );
    }
    pageButtons.push(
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

  return (
    <div className="flex items-center justify-between gap-2 px-2">
      <p className="text-sm text-muted-foreground">
        {`Afișare ${startIndex + 1}-${Math.min(startIndex + ITEMS_PER_PAGE, totalCount)} din ${totalCount} comenzi`}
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
          {pageButtons}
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
}
