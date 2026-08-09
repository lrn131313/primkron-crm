import { Plus, Users } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { LogCommunicationDialog } from '@/components/customers/LogCommunicationDialog';
import { Button } from '@/components/ui/button';
import { ListPaginationFooter } from '@/components/ui/list-pagination-footer';
import type { Customer } from '@/hooks/useCustomers';
import { useListPagination } from '@/hooks/useListPagination';
import { CustomersDesktopTable } from './CustomersDesktopTable';
import { CustomersMobileCards } from './CustomersMobileCards';

interface CustomersListProps {
  customers: Customer[];
  isLoading: boolean;
  /**
   * Câte rânduri există pe SERVER. Subsolul arăta câte s-au ÎNCĂRCAT, iar omul
   * citea „astea sunt toate" — la Maşini scria „din 25" pentru un dealer cu 48.
   */
  serverTotal?: number | null;

  /** Ca lista goală să nu spună „n-ai niciun client" când de fapt filtrezi. */
  areFiltreActive?: boolean;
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

export const CustomersList = ({
  customers,
  isLoading,
  serverTotal,
  areFiltreActive = false,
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
  const [logCustomerId, setLogCustomerId] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);

  const {
    page,
    totalPages,
    startIndex,
    pageSize,
    totalCount,
    paginated: paginatedCustomers,
    goToPage: setPage,
  } = useListPagination(customers);

  const goToPage = (next: number) => {
    setPage(next);
    listRef.current?.closest('main')?.scrollTo({ top: 0, behavior: 'smooth' });
  };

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
        <h3 className="mt-4 text-lg font-semibold">
          {areFiltreActive ? 'Niciun client nu corespunde filtrelor' : 'Nu există clienți'}
        </h3>
        {areFiltreActive ? (
          <p className="mt-1 text-sm text-muted-foreground">
            Ai clienți în bază, dar niciunul nu trece de filtrele puse acum.
          </p>
        ) : (
          onAdd && (
            <>
              <p className="mt-1 text-sm text-muted-foreground">
                Adaugă primul client pentru a începe.
              </p>
              <Button className="mt-4" onClick={onAdd}>
                <Plus className="mr-2 h-4 w-4" />
                Adaugă client
              </Button>
            </>
          )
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

      <ListPaginationFooter
        page={page}
        totalPages={totalPages}
        totalCount={totalCount}
        serverTotal={serverTotal}
        startIndex={startIndex}
        pageSize={pageSize}
        itemLabel={{ singular: 'client', plural: 'clienți' }}
        onPageChange={goToPage}
      />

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
