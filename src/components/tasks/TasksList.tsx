import { CheckCircle2, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import type { ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import type { TaskWithRelations } from '@/hooks/useTasks';
import { TasksListDesktop } from './TasksListDesktop';
import { TasksListMobile } from './TasksListMobile';

interface TasksListProps {
  tasks: TaskWithRelations[];
  isLoading: boolean;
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
  onBatchExport?: () => void;
  onClearSelection?: () => void;
  /** Infinite-scroll wiring (server keyset pagination) */
  hasMore?: boolean;
  onLoadMore?: () => void;
  isFetchingNextPage?: boolean;
}

const ITEMS_PER_PAGE = 20;

export function TasksList({
  tasks,
  isLoading,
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
  onBatchExport,
  onClearSelection,
  hasMore,
  onLoadMore,
  isFetchingNextPage,
}: TasksListProps) {
  const navigate = useNavigate();
  const [currentPage, setCurrentPage] = useState(1);
  const listRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);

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

  const totalPages = Math.max(1, Math.ceil(tasks.length / ITEMS_PER_PAGE));
  const page = Math.min(currentPage, totalPages);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const startIndex = (page - 1) * ITEMS_PER_PAGE;
  const paginatedTasks = tasks.slice(startIndex, startIndex + ITEMS_PER_PAGE);

  const goToPage = (nextPage: number) => {
    setCurrentPage(nextPage);
    listRef.current?.closest('main')?.scrollTo({ top: 0, behavior: 'smooth' });
  };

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
        onBatchExport={onBatchExport}
        onClearSelection={clearSelection}
      />

      {/* Infinite-scroll sentinel + loading indicator */}
      {hasMore && <div ref={sentinelRef} aria-hidden="true" className="h-px" />}
      {isFetchingNextPage && (
        <p className="text-center text-sm text-muted-foreground py-2">Se încarcă…</p>
      )}

      {tasks.length > 0 && (
        <div className="flex items-center justify-between gap-2 px-2">
          <p className="text-sm text-muted-foreground">
            {`Afișare ${startIndex + 1}-${Math.min(startIndex + ITEMS_PER_PAGE, tasks.length)} din ${tasks.length} task-uri`}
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
      )}
    </div>
  );
}
