import { ChevronLeft, ChevronRight, Plus, Users } from 'lucide-react';
import type React from 'react';
import { useEffect, useRef, useState } from 'react';
import { LogCommunicationDialog } from '@/components/customers/LogCommunicationDialog';
import { Button } from '@/components/ui/button';
import type { Customer } from '@/hooks/useCustomers';
import { CustomersDesktopTable } from './CustomersDesktopTable';
import { CustomersMobileCards } from './CustomersMobileCards';

interface CustomersListProps {
  customers: Customer[];
  isLoading: boolean;
  onView: (customer: Customer) => void;
  onEdit: (customer: Customer) => void;
  onDelete: (customer: Customer) => void;
  onCreateDocument?: (customer: Customer) => void;
  onReserveCar?: (customer: Customer) => void;
  onCancelReservation?: (customer: Customer) => void;
  reservedCarsByCustomer?: Map<string, { id: string; make: string; model: string; year: number }>;
  onCreateTask?: (customer: Customer) => void;
  onStatusChange?: (customer: Customer, status: string) => void;
  onAdd?: () => void;
  selectedIds: Set<string>;
  onSelectionChange: (ids: Set<string>) => void;
  onBatchStatusChange?: (status: string) => void;
  onBatchDelete?: () => void;
  onBatchExport?: () => void;
  /** Infinite-scroll wiring (server keyset pagination) */
  hasMore?: boolean;
  onLoadMore?: () => void;
  isFetchingNextPage?: boolean;
}

const ITEMS_PER_PAGE = 20;

export const CustomersList = ({
  customers,
  isLoading,
  onView,
  onEdit,
  onDelete,
  onCreateDocument,
  onReserveCar,
  onCancelReservation,
  reservedCarsByCustomer,
  onCreateTask,
  onStatusChange,
  onAdd,
  selectedIds,
  onSelectionChange,
  onBatchStatusChange,
  onBatchDelete,
  onBatchExport,
  hasMore,
  onLoadMore,
  isFetchingNextPage,
}: CustomersListProps) => {
  const [currentPage, setCurrentPage] = useState(1);
  const [logCustomerId, setLogCustomerId] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);

  const goToPage = (page: number) => {
    setCurrentPage(page);
    listRef.current?.closest('main')?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Clamp page — single source of truth used everywhere in render
  const totalPages = Math.max(1, Math.ceil(customers.length / ITEMS_PER_PAGE));
  const page = Math.min(currentPage, totalPages);
  useEffect(() => {
    if (currentPage > totalPages) setCurrentPage(totalPages);
  }, [totalPages, currentPage]);
  const startIndex = (page - 1) * ITEMS_PER_PAGE;
  const paginatedCustomers = customers.slice(startIndex, startIndex + ITEMS_PER_PAGE);

  // INV-pagination: IntersectionObserver on sentinel — auto-loads next server
  // page when user scrolls near the bottom of the loaded list. Without this the
  // list is capped at the first 25 rows from useServerPaginatedQuery.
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

  const toggleSelect = (id: string) => {
    const next = new Set(selectedIds);
    next.has(id) ? next.delete(id) : next.add(id);
    onSelectionChange(next);
  };
  const allPageSelected =
    paginatedCustomers.length > 0 && paginatedCustomers.every((c) => selectedIds.has(c.id));
  const someSelected = selectedIds.size > 0;

  const toggleAll = () => {
    if (allPageSelected) {
      const pageIds = new Set(paginatedCustomers.map((c) => c.id));
      onSelectionChange(new Set([...selectedIds].filter((id) => !pageIds.has(id))));
    } else {
      onSelectionChange(new Set([...selectedIds, ...paginatedCustomers.map((c) => c.id)]));
    }
  };

  const getDisplayName = (customer: Customer) => {
    if (customer.customer_type === 'business') {
      return customer.company_name || '—';
    }
    return `${customer.first_name || ''} ${customer.last_name || ''}`.trim() || '—';
  };

  const getLocation = (customer: Customer) => {
    return customer.county || '—';
  };

  if (!isLoading && customers.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <div className="rounded-full bg-muted p-4">
          <Users className="h-12 w-12 text-muted-foreground" />
        </div>
        <h3 className="mt-4 text-lg font-semibold">Nu există clienți</h3>
        {onAdd && (
          <>
            <p className="mt-1 text-sm text-muted-foreground">
              Adaugă primul client pentru a începe.
            </p>
            <Button className="mt-4" onClick={onAdd}>
              <Plus className="mr-2 h-4 w-4" />
              Adaugă client
            </Button>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4" ref={listRef}>
      {/* Mobile & Tablet: Card view */}
      <CustomersMobileCards
        customers={paginatedCustomers}
        selectedIds={selectedIds}
        onToggleSelect={toggleSelect}
        onView={onView}
        onEdit={onEdit}
        onDelete={onDelete}
        onCreateDocument={onCreateDocument}
        onReserveCar={onReserveCar}
        onCancelReservation={onCancelReservation}
        reservedCarsByCustomer={reservedCarsByCustomer}
        onCreateTask={onCreateTask}
        onStatusChange={onStatusChange}
        onLogCommunication={setLogCustomerId}
        getDisplayName={getDisplayName}
      />

      {/* Desktop: Table view */}
      <CustomersDesktopTable
        customers={paginatedCustomers}
        selectedIds={selectedIds}
        onToggleSelect={toggleSelect}
        onToggleAll={toggleAll}
        onClearSelection={() => onSelectionChange(new Set())}
        allPageSelected={allPageSelected}
        someSelected={someSelected}
        onView={onView}
        onEdit={onEdit}
        onDelete={onDelete}
        onCreateDocument={onCreateDocument}
        onReserveCar={onReserveCar}
        onCancelReservation={onCancelReservation}
        reservedCarsByCustomer={reservedCarsByCustomer}
        onCreateTask={onCreateTask}
        onStatusChange={onStatusChange}
        onBatchStatusChange={onBatchStatusChange}
        onBatchDelete={onBatchDelete}
        onBatchExport={onBatchExport}
        onLogCommunication={setLogCustomerId}
        getDisplayName={getDisplayName}
        getLocation={getLocation}
      />

      {/* Infinite-scroll sentinel + loading indicator */}
      {hasMore && <div ref={sentinelRef} aria-hidden="true" className="h-px" />}
      {isFetchingNextPage && (
        <p className="text-center text-sm text-muted-foreground py-2">Se încarcă…</p>
      )}

      {/* Pagination */}
      {customers.length > 0 && (
        <div className="flex items-center justify-between gap-2 px-2">
          <p className="text-sm text-muted-foreground">
            {`Afișare ${startIndex + 1}-${Math.min(startIndex + ITEMS_PER_PAGE, customers.length)} din ${customers.length} clienți`}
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

      {logCustomerId && (
        <LogCommunicationDialog
          open
          onOpenChange={(open) => {
            if (!open) setLogCustomerId(null);
          }}
          customerId={logCustomerId}
        />
      )}
    </div>
  );
};
