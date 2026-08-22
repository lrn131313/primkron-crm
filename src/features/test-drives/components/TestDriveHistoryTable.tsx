import { addMinutes, format, parseISO } from 'date-fns';
import { ro } from 'date-fns/locale';
import { Calendar, Eye, Plus } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { ListPaginationFooter } from '@/components/ui/list-pagination-footer';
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
import type { TestDriveWithRelations } from '@/features/test-drives/hooks/useTestDrives';
import { useListPagination } from '@/hooks/useListPagination';
import { cn } from '@/lib/utils';
import { TestDriveActionsDropdown } from './TestDriveActionsDropdown';
import { TestDrivesBatchBar } from './TestDrivesBatchBar';
import { TestDrivesMobileCards } from './TestDrivesMobileCards';

interface TestDriveHistoryTableProps {
  testDrives: TestDriveWithRelations[];
  isLoading: boolean;
  onView: (td: TestDriveWithRelations) => void;
  onEdit: (td: TestDriveWithRelations) => void;
  onStatusChange: (id: string, status: string) => void;
  onAdd?: () => void;
  onCompleteKm?: (td: TestDriveWithRelations) => void;
  onDelete?: (td: TestDriveWithRelations) => void;
  selectedIds: Set<string>;
  onSelectionChange: (ids: Set<string>) => void;
  onBatchStatusChange?: (status: string) => void;
  onBatchDelete?: () => void;
  onBatchExport?: () => void;
  onClearSelection?: () => void;
  /** Infinite-scroll wiring (server keyset pagination) */
  hasMore?: boolean;
  onLoadMore?: () => void;
  isFetchingNextPage?: boolean;
}

const statusOptions = [
  { value: 'scheduled', label: 'Programat' },
  { value: 'completed', label: 'Finalizat' },
  { value: 'cancelled', label: 'Anulat' },
  { value: 'no_show', label: 'Neprezentat' },
];

const getCustomerName = (customer: TestDriveWithRelations['customer']) => {
  if (!customer) return 'Client necunoscut';
  if (customer.customer_type === 'business') {
    return customer.company_name || customer.email;
  }
  return `${customer.first_name || ''} ${customer.last_name || ''}`.trim() || customer.email;
};

const getTestDriveTitle = (td: TestDriveWithRelations) => {
  const customerName = getCustomerName(td.customer);
  const carLabel = td.car ? `${td.car.make} ${td.car.model}` : '';

  if (customerName && carLabel) return `${customerName} - ${carLabel}`;
  if (customerName) return customerName;
  if (carLabel) return carLabel;
  return 'Test drive fără titlu';
};

const getStatusBadge = (status: string | null) => {
  switch (status) {
    case 'cancelled':
      return (
        <Badge
          variant="outline"
          className="rounded-md bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800"
        >
          Anulat
        </Badge>
      );
    case 'completed':
      return (
        <Badge
          variant="outline"
          className="rounded-md bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800"
        >
          Finalizat
        </Badge>
      );
    case 'no_show':
      return (
        <Badge
          variant="outline"
          className="rounded-md bg-gray-100 text-gray-700 border-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-700"
        >
          Neprezentat
        </Badge>
      );
    default:
      return (
        <Badge
          variant="outline"
          className="rounded-md bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800"
        >
          Programat
        </Badge>
      );
  }
};

const statusTriggerClass = (status: string | null) => {
  switch (status) {
    case 'completed':
      return 'bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800';
    case 'cancelled':
      return 'bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800';
    case 'no_show':
      return 'bg-gray-100 text-gray-700 border-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-700';
    default:
      return 'bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800';
  }
};

const formatDate = (dateStr: string | null) => {
  if (!dateStr) return '—';
  try {
    const d = parseISO(dateStr);
    return Number.isNaN(d.getTime()) ? '—' : format(d, 'd MMM yyyy', { locale: ro });
  } catch {
    return '—';
  }
};

const formatTime = (dateStr: string | null) => {
  if (!dateStr) return '—';
  try {
    const d = parseISO(dateStr);
    return Number.isNaN(d.getTime()) ? '—' : format(d, 'HH:mm', { locale: ro });
  } catch {
    return '—';
  }
};

const getAgentName = (agent: TestDriveWithRelations['agent']) => {
  if (!agent) return '—';
  return agent.full_name || `${agent.first_name || ''} ${agent.last_name || ''}`.trim() || '—';
};

export const TestDriveHistoryTable = ({
  testDrives,
  isLoading,
  onView,
  onEdit,
  onStatusChange,
  onAdd,
  onCompleteKm,
  onDelete,
  selectedIds,
  onSelectionChange,
  onBatchStatusChange,
  onBatchDelete,
  onBatchExport,
  onClearSelection,
  hasMore,
  onLoadMore,
  isFetchingNextPage,
}: TestDriveHistoryTableProps) => {
  const listRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);

  const {
    page,
    totalPages,
    startIndex,
    pageSize,
    totalCount,
    paginated: paginatedTestDrives,
    goToPage: setPage,
  } = useListPagination(testDrives);

  const goToPage = (next: number) => {
    setPage(next);
    listRef.current?.closest('main')?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // INV-pagination: IntersectionObserver on sentinel — auto-loads next server
  // page when user scrolls near the bottom of the loaded list. Without this the
  // list is capped at the first 25 rows from useAllTestDrivesPaginated.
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
    paginatedTestDrives.length > 0 && paginatedTestDrives.every((td) => selectedIds.has(td.id));
  const someSelected = selectedIds.size > 0;

  const toggleAll = () => {
    if (allPageSelected) {
      const pageIds = new Set(paginatedTestDrives.map((td) => td.id));
      onSelectionChange(new Set([...selectedIds].filter((id) => !pageIds.has(id))));
    } else {
      onSelectionChange(new Set([...selectedIds, ...paginatedTestDrives.map((td) => td.id)]));
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-3">
        {[1, 2, 3, 4].map((i) => (
          <Skeleton key={i} className="h-14 w-full rounded-md" />
        ))}
      </div>
    );
  }

  if (testDrives.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <div className="rounded-full bg-muted p-4">
          <Calendar className="h-12 w-12 text-muted-foreground" />
        </div>
        <h3 className="mt-4 text-lg font-semibold">Nu există test drive-uri</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Adaugă primul test drive pentru a începe.
        </p>
        {onAdd && (
          <Button className="mt-4" onClick={onAdd}>
            <Plus className="mr-2 h-4 w-4" />
            Adaugă test drive
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4" ref={listRef} style={{ overflowAnchor: 'none' }}>
      {/* Mobile & Tablet: Card view */}
      <TestDrivesMobileCards
        testDrives={paginatedTestDrives}
        selectedIds={selectedIds}
        onToggleSelect={toggleSelect}
        onView={onView}
        onEdit={onEdit}
        onStatusChange={onStatusChange}
        onCompleteKm={onCompleteKm}
        onDelete={onDelete}
        getCustomerName={getCustomerName}
        getTestDriveTitle={getTestDriveTitle}
        getAgentName={getAgentName}
        formatDate={formatDate}
        formatTime={formatTime}
      />

      {/* Desktop Table */}
      <div className="hidden lg:block rounded-md border overflow-auto bg-white dark:bg-background">
        <Table className="table-fixed w-full">
          <colgroup>
            <col style={{ width: '4%' }} />
            <col style={{ width: '24%' }} />
            <col style={{ width: '12%' }} />
            <col style={{ width: '8%' }} />
            <col style={{ width: '16%' }} />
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
                  aria-label="Selectează toate test drive-urile"
                />
              </TableHead>
              {someSelected || allPageSelected ? (
                <TableHead colSpan={7}>
                  <TestDrivesBatchBar
                    selectedCount={selectedIds.size}
                    onClearSelection={onClearSelection ?? (() => onSelectionChange(new Set()))}
                    onBatchStatusChange={onBatchStatusChange}
                    onBatchDelete={onBatchDelete}
                    onBatchExport={onBatchExport}
                  />
                </TableHead>
              ) : (
                <>
                  <TableHead className="text-xs uppercase tracking-wider">Test Drive</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider">Data</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider">Durată</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider">Rută</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider">Agent</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider">Status</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider whitespace-nowrap">
                    Acțiuni
                  </TableHead>
                </>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {paginatedTestDrives.map((td) => (
              <TableRow
                key={td.id}
                className={cn(
                  'h-[57px] bg-white dark:bg-background hover:bg-muted/50 [&>td]:py-2 even:bg-muted/30',
                  selectedIds.has(td.id) && 'bg-primary/5'
                )}
              >
                <TableCell className="pl-4" onClick={(e) => e.stopPropagation()}>
                  <Checkbox
                    checked={selectedIds.has(td.id)}
                    onCheckedChange={() => toggleSelect(td.id)}
                    aria-label={`Selectează test drive pentru ${getCustomerName(td.customer)}`}
                  />
                </TableCell>
                <TableCell className="text-xs font-medium truncate">
                  <div className="truncate">
                    <span className="cursor-pointer hover:underline" onClick={() => onView(td)}>
                      {getTestDriveTitle(td)}
                    </span>
                  </div>
                  {/* Acordul emis, sub nume.

                      🟥 Caseta „Acord" din filtre exista de mult, dar nu se
                      uita la niciun acord: „Cu acord" însemna de fapt
                      „Finalizat" (măsurat 22 aug 2026 — 12 rânduri, 0 cu
                      hârtie). Acum filtrul spune adevărul, iar rândul arată
                      CARE hârtie, ca omul să nu filtreze pe încredere. */}
                  {td.acordNumar && (
                    <span className="mt-0.5 block truncate text-[11px] text-sky-700 dark:text-sky-400">
                      Acord {td.acordNumar}
                    </span>
                  )}
                </TableCell>
                <TableCell className="text-xs">
                  {td.test_drive_date ? (
                    <>
                      {formatDate(td.test_drive_date)}
                      {formatTime(td.test_drive_date) !== '—' && (
                        <span className="text-muted-foreground">
                          , {formatTime(td.test_drive_date)}
                        </span>
                      )}
                    </>
                  ) : (
                    '—'
                  )}
                </TableCell>
                <TableCell className="text-xs">
                  {td.test_drive_duration ? (
                    <span>
                      {td.test_drive_duration} min
                      {td.test_drive_date &&
                        (() => {
                          const end = addMinutes(
                            parseISO(td.test_drive_date),
                            td.test_drive_duration!
                          );
                          if (Number.isNaN(end.getTime())) return null;
                          return (
                            <span className="text-muted-foreground ml-1">
                              (→{format(end, 'HH:mm')})
                            </span>
                          );
                        })()}
                    </span>
                  ) : (
                    '—'
                  )}
                </TableCell>
                <TableCell className="text-xs truncate">{td.test_drive_route || '—'}</TableCell>
                <TableCell className="text-xs truncate">{getAgentName(td.agent)}</TableCell>
                <TableCell onClick={(e) => e.stopPropagation()}>
                  <Select
                    value={td.status || 'scheduled'}
                    onValueChange={(val) => onStatusChange(td.id, val)}
                  >
                    <SelectTrigger
                      className={cn(
                        // SelectTrigger has `text-base md:text-sm` baked in, so a bare
                        // `text-xs` is overridden at md+. Force `md:text-xs` to match
                        // Customer index status badge (12px) — INV-57.
                        'h-7 w-[140px] text-xs md:text-xs font-medium',
                        statusTriggerClass(td.status)
                      )}
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="[&_*]:!text-xs">
                      {statusOptions.map((o) => (
                        <SelectItem key={o.value} value={o.value}>
                          {o.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </TableCell>
                <TableCell>
                  <div className="flex items-center gap-0.5 flex-nowrap">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7"
                      onClick={(e) => {
                        e.stopPropagation();
                        onView(td);
                      }}
                      title="Detalii"
                      aria-label="Detalii test drive"
                    >
                      <Eye className="h-3.5 w-3.5 text-muted-foreground" />
                    </Button>
                    <TestDriveActionsDropdown
                      testDrive={td}
                      onView={onView}
                      onEdit={() => onEdit(td)}
                      onStatusChange={onStatusChange}
                      onCompleteKm={onCompleteKm}
                      onDelete={onDelete}
                    />
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Infinite-scroll sentinel + loading indicator */}
      {hasMore && <div ref={sentinelRef} aria-hidden="true" className="h-px" />}
      {isFetchingNextPage && (
        <p className="text-center text-sm text-muted-foreground py-2">Se încarcă…</p>
      )}

      <ListPaginationFooter
        page={page}
        totalPages={totalPages}
        totalCount={totalCount}
        startIndex={startIndex}
        pageSize={pageSize}
        itemLabel={{ singular: 'test drive', plural: 'test drive-uri' }}
        onPageChange={goToPage}
      />
    </div>
  );
};
