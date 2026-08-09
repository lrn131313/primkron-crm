import { CheckCircle2, Plus } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { ListPaginationFooter } from '@/components/ui/list-pagination-footer';
import { useListPagination } from '@/hooks/useListPagination';
import type { TaskWithRelations } from '@/hooks/useTasks';
import { TasksListDesktop } from './TasksListDesktop';
import { TasksListMobile } from './TasksListMobile';

interface TasksListProps {
  tasks: TaskWithRelations[];
  isLoading: boolean;
  /**
   * Câte rânduri există pe SERVER. Subsolul arăta câte s-au ÎNCĂRCAT, iar omul
   * citea „astea sunt toate" — la Maşini scria „din 25" pentru un dealer cu 48.
   */
  serverTotal?: number | null;

  selectedIds: Set<string>;
  onSelectionChange: (ids: Set<string>) => void;
  onViewDetails: (task: TaskWithRelations) => void;
  onEdit: (task: TaskWithRelations) => void;
  onComplete: (taskId: string) => void;
  onDelete: (taskId: string) => void;
  onAdd?: () => void;
  onStatusChange?: (taskId: string, newStatus: string) => void;
  onSnooze?: (taskId: string, days: number) => void;
  onBatchComplete?: () => void;
  onBatchReassign?: () => void;
  onBatchDelete?: () => void;
  onClearSelection?: () => void;
  /** Infinite-scroll wiring (server keyset pagination) */
  hasMore?: boolean;
  onLoadMore?: () => void;
  isFetchingNextPage?: boolean;
}

export function TasksList({
  tasks,
  isLoading,
  serverTotal,
  selectedIds,
  onSelectionChange,
  onViewDetails,
  onEdit,
  onComplete,
  onDelete,
  onAdd,
  onStatusChange,
  onSnooze,
  onBatchComplete,
  onBatchReassign,
  onBatchDelete,
  onClearSelection,
  hasMore,
  onLoadMore,
  isFetchingNextPage,
}: TasksListProps) {
  const navigate = useNavigate();
  const listRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);

  const {
    page,
    totalPages,
    startIndex,
    pageSize,
    totalCount,
    paginated: paginatedTasks,
    goToPage: setPage,
  } = useListPagination(tasks);

  const goToPage = (nextPage: number) => {
    setPage(nextPage);
    listRef.current?.closest('main')?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // INV-pagination: IntersectionObserver on sentinel — auto-loads next server
  // page when user scrolls near the bottom of the loaded list. Mirrors
  // CustomersList to give Tasks real pagination parity.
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

  const toggleSelect = (taskId: string) => {
    const next = new Set(selectedIds);
    if (next.has(taskId)) {
      next.delete(taskId);
    } else {
      next.add(taskId);
    }
    onSelectionChange(next);
  };

  const allPageSelected =
    paginatedTasks.length > 0 && paginatedTasks.every((task) => selectedIds.has(task.id));
  const someSelected = selectedIds.size > 0;

  const toggleAll = () => {
    const pageIds = paginatedTasks.map((task) => task.id);
    if (allPageSelected) {
      onSelectionChange(new Set([...selectedIds].filter((id) => !pageIds.includes(id))));
      return;
    }
    onSelectionChange(new Set([...selectedIds, ...pageIds]));
  };

  const openRelatedRecord = (task: TaskWithRelations) => {
    if (task.related_customer_id) {
      navigate(`/clienti/${task.related_customer_id}`);
      return;
    }
    if (task.related_car_id) {
      navigate(`/masini?carId=${task.related_car_id}`);
    }
  };

  const clearSelection = () => {
    if (onClearSelection) {
      onClearSelection();
      return;
    }
    onSelectionChange(new Set());
  };

  if (!isLoading && tasks.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <div className="rounded-full bg-muted p-4">
          <CheckCircle2 className="h-12 w-12 text-muted-foreground" />
        </div>
        <h3 className="mt-4 text-lg font-semibold">Nu există task-uri</h3>
        {onAdd && (
          <>
            <p className="mt-1 text-sm text-muted-foreground">
              Adaugă primul task pentru a începe.
            </p>
            <Button className="mt-4" onClick={onAdd}>
              <Plus className="mr-2 h-4 w-4" />
              Adaugă task
            </Button>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4" ref={listRef}>
      <TasksListMobile
        tasks={paginatedTasks}
        selectedIds={selectedIds}
        onToggleSelect={toggleSelect}
        onViewDetails={onViewDetails}
        onEdit={onEdit}
        onComplete={onComplete}
        onDelete={onDelete}
        onStatusChange={onStatusChange}
        onSnooze={onSnooze}
        onOpenRelated={openRelatedRecord}
      />

      <TasksListDesktop
        tasks={paginatedTasks}
        selectedIds={selectedIds}
        allPageSelected={allPageSelected}
        someSelected={someSelected}
        onToggleSelect={toggleSelect}
        onToggleAll={toggleAll}
        onViewDetails={onViewDetails}
        onEdit={onEdit}
        onComplete={onComplete}
        onDelete={onDelete}
        onStatusChange={onStatusChange}
        onSnooze={onSnooze}
        onOpenRelated={openRelatedRecord}
        onBatchComplete={onBatchComplete}
        onBatchReassign={onBatchReassign}
        onBatchDelete={onBatchDelete}
        onClearSelection={clearSelection}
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
        itemLabel={{ singular: 'task', plural: 'task-uri' }}
        onPageChange={goToPage}
      />
    </div>
  );
}
