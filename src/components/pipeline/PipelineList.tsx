import { ChevronDown, Download, Eye, Plus, Target, Trash2, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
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
import { PIPELINE_STAGES, type PipelineDeal } from '@/hooks/usePipeline';
import { useStagnationThresholds } from '@/hooks/useStagnationThresholds';
import { getDealTitle as pipelineGetDealTitle } from '@/lib/pipelineDealLabel';
import { getDaysInStage, isStagnant } from '@/lib/stagnation';
import { cn } from '@/lib/utils';
import { PipelineActionsDropdown } from './PipelineActionsDropdown';
import { PipelineStageBadge } from './PipelineStageBadge';

interface PipelineListProps {
  deals: PipelineDeal[];
  isLoading: boolean;
  /**
   * Câte rânduri există pe SERVER. Subsolul arăta câte s-au ÎNCĂRCAT, iar omul
   * citea „astea sunt toate" — la Maşini scria „din 25" pentru un dealer cu 48.
   */
  serverTotal?: number | null;

  onView: (deal: PipelineDeal) => void;
  onEdit: (deal: PipelineDeal) => void;
  onDelete: (deal: PipelineDeal) => void;
  onStageChange?: (dealId: string, stage: string) => void;
  onAdd?: () => void;
  /** F5: invoked on row hover/focus so the detail page is hot on click. */
  onPrefetch?: (dealId: string) => void;
  selectedIds: Set<string>;
  onSelectionChange: (ids: Set<string>) => void;
  onBatchStatusChange?: (status: string) => void;
  onBatchDelete?: () => void;
  onBatchExport?: () => void;
  hasMore?: boolean;
  onLoadMore?: () => void;
  isFetchingNextPage?: boolean;
}

const stageTriggerClass = (stage: string | null) => {
  switch (stage) {
    case 'nou':
      return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-700';
    case 'contactat':
      return 'bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800';
    case 'interesat':
      return 'bg-cyan-100 text-cyan-700 border-cyan-200 dark:bg-cyan-950 dark:text-cyan-300 dark:border-cyan-800';
    case 'oferta_trimisa':
      return 'bg-yellow-100 text-yellow-700 border-yellow-200 dark:bg-yellow-950 dark:text-yellow-300 dark:border-yellow-800';
    case 'negociere':
      return 'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800';
    case 'castigat':
      return 'bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800';
    case 'pierdut':
      return 'bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-700';
  }
};

export const PipelineList = ({
  deals,
  isLoading,
  serverTotal,
  onView,
  onEdit,
  onDelete,
  onStageChange,
  onAdd,
  onPrefetch,
  selectedIds,
  onSelectionChange,
  onBatchStatusChange,
  onBatchDelete,
  onBatchExport,
  hasMore,
  onLoadMore,
  isFetchingNextPage,
}: PipelineListProps) => {
  const listRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const { thresholds: stagnationThresholds } = useStagnationThresholds();

  const {
    page,
    totalPages,
    startIndex,
    pageSize,
    totalCount,
    paginated: paginatedDeals,
    goToPage: setPage,
  } = useListPagination(deals);

  const goToPage = (next: number) => {
    setPage(next);
    listRef.current?.closest('main')?.scrollTo({ top: 0, behavior: 'smooth' });
  };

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
    paginatedDeals.length > 0 && paginatedDeals.every((deal) => selectedIds.has(deal.id));
  const someSelected = selectedIds.size > 0;

  const toggleAll = () => {
    if (allPageSelected) {
      const pageIds = new Set(paginatedDeals.map((deal) => deal.id));
      onSelectionChange(new Set([...selectedIds].filter((id) => !pageIds.has(id))));
    } else {
      onSelectionChange(new Set([...selectedIds, ...paginatedDeals.map((deal) => deal.id)]));
    }
  };

  // Era un `Intl.NumberFormat` local cu `currency: 'EUR'` fix, definit ÎN
  // interiorul componentei — de asta a scăpat și primei treceri automate.
  // Unitatea era corectă, dar ocolea comutatorul de monedă.
  const fmt = useCurrencyFormat();

  // Pipeline deal label helpers — shared with MobilePipelineView via
  // src/lib/pipelineDealLabel.ts so a deal with a null deal_name renders
  // the same fallback ("Customer - Car" / "Lead fără titlu") in every view.
  const getDealTitle = pipelineGetDealTitle;

  if (!isLoading && deals.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <div className="rounded-full bg-muted p-4">
          <Target className="h-12 w-12 text-muted-foreground" />
        </div>
        <h3 className="mt-4 text-lg font-semibold">Nu există lead-uri</h3>
        {onAdd && (
          <>
            <p className="mt-1 text-sm text-muted-foreground">
              Adaugă primul lead pentru a începe.
            </p>
            <Button className="mt-4" onClick={onAdd}>
              <Plus className="mr-2 h-4 w-4" />
              Adaugă lead
            </Button>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4" ref={listRef}>
      <div className="grid gap-3 lg:hidden">
        {paginatedDeals.map((deal) => (
          <Card
            key={deal.id}
            className={cn('p-4', selectedIds.has(deal.id) && 'ring-2 ring-primary')}
          >
            <div className="flex items-start justify-between gap-3">
              <Checkbox
                checked={selectedIds.has(deal.id)}
                onCheckedChange={() => toggleSelect(deal.id)}
                onClick={(event) => event.stopPropagation()}
                className="mt-1 shrink-0"
                aria-label={`Selectează lead-ul ${getDealTitle(deal)}`}
              />
              <div className="flex-1 min-w-0 space-y-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    className="w-full truncate text-left font-medium hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                    aria-label={`Deschide lead-ul ${getDealTitle(deal)}`}
                    onClick={(event) => {
                      event.stopPropagation();
                      onView(deal);
                    }}
                  >
                    {getDealTitle(deal)}
                  </button>
                </div>

                <div className="flex flex-col gap-1 text-sm text-muted-foreground">
                  <span>{fmt(deal.expected_price, 'EUR')}</span>
                  <span className="truncate">{deal.assigned?.full_name || '—'}</span>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {onStageChange ? (
                    <Select
                      value={deal.stage || 'nou'}
                      onValueChange={(value) => onStageChange(deal.id, value)}
                    >
                      <SelectTrigger
                        className={cn(
                          'h-7 w-[140px] text-xs md:text-xs font-medium px-2.5 py-1',
                          stageTriggerClass(deal.stage)
                        )}
                        aria-label={`Schimbă etapa pentru ${getDealTitle(deal)}`}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {PIPELINE_STAGES.map((stage) => (
                          <SelectItem key={stage.value} value={stage.value}>
                            {stage.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <PipelineStageBadge stage={deal.stage} />
                  )}
                  {deal.probability_percentage != null && (
                    <span className="text-xs text-muted-foreground">
                      {deal.probability_percentage}%
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1">
                <PipelineActionsDropdown
                  deal={deal}
                  onView={onView}
                  onEdit={onEdit}
                  onDelete={onDelete}
                  onStageChange={onStageChange}
                  triggerClassName="h-8 w-8"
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
            <col style={{ width: '30%' }} />
            <col style={{ width: '12%' }} />
            <col style={{ width: '8%' }} />
            <col style={{ width: '16%' }} />
            <col style={{ width: '6%' }} />
            <col style={{ width: '16%' }} />
            <col style={{ width: '8%' }} />
          </colgroup>
          <TableHeader className="sticky top-0 z-10">
            <TableRow className="bg-muted/40 dark:bg-muted/40 [&>th]:py-1.5 [&>th]:text-[12.5px]">
              <TableHead>
                <Checkbox
                  checked={allPageSelected ? true : someSelected ? 'indeterminate' : false}
                  onCheckedChange={toggleAll}
                  aria-label="Selectează toate lead-urile"
                />
              </TableHead>
              {someSelected || allPageSelected ? (
                <TableHead colSpan={7}>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium whitespace-nowrap">
                      {selectedIds.size} selectați
                    </span>
                    {onBatchStatusChange && (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-7 text-xs px-2 gap-1"
                            aria-label="Schimbă etapa lead-urilor selectate"
                          >
                            Etapă
                            <ChevronDown className="h-3 w-3" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="start" className="text-xs">
                          {PIPELINE_STAGES.map((stage) => (
                            <DropdownMenuItem
                              key={stage.value}
                              className="text-xs"
                              onSelect={() => onBatchStatusChange(stage.value)}
                            >
                              {stage.label}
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
                      onClick={() => onSelectionChange(new Set())}
                      aria-label="Deselectează lead-urile"
                    >
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </TableHead>
              ) : (
                <>
                  <TableHead className="text-xs uppercase tracking-wider">Deal</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider">Valoare</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider">Prob.</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider">Agent</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider">Zile</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider">Etapă</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider whitespace-nowrap">
                    Acțiuni
                  </TableHead>
                </>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {paginatedDeals.map((deal) => (
              <TableRow
                key={deal.id}
                className={cn(
                  'h-[57px] bg-white dark:bg-background hover:bg-muted/50 [&>td]:py-2 even:bg-muted/30',
                  selectedIds.has(deal.id) && 'bg-primary/5'
                )}
                onMouseEnter={onPrefetch ? () => onPrefetch(deal.id) : undefined}
                onFocus={onPrefetch ? () => onPrefetch(deal.id) : undefined}
              >
                <TableCell className="pl-4">
                  <Checkbox
                    checked={selectedIds.has(deal.id)}
                    onCheckedChange={() => toggleSelect(deal.id)}
                    aria-label={`Selectează lead-ul ${getDealTitle(deal)}`}
                  />
                </TableCell>
                <TableCell className="text-xs font-medium truncate">
                  <button
                    type="button"
                    className="cursor-pointer text-left hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                    aria-label={`Deschide lead-ul ${getDealTitle(deal)}`}
                    onClick={() => onView(deal)}
                  >
                    {getDealTitle(deal)}
                  </button>
                </TableCell>
                <TableCell className="text-foreground text-xs truncate">
                  {fmt(deal.expected_price, 'EUR')}
                </TableCell>
                <TableCell className="text-muted-foreground text-xs truncate">
                  {deal.probability_percentage != null ? `${deal.probability_percentage}%` : '—'}
                </TableCell>
                <TableCell className="text-muted-foreground text-xs truncate">
                  {deal.assigned?.full_name || '—'}
                </TableCell>
                <TableCell>
                  {(() => {
                    const days = getDaysInStage(deal.stage_changed_at || deal.created_at);
                    const stagnant = isStagnant(
                      deal.stage,
                      deal.stage_changed_at || deal.created_at,
                      stagnationThresholds
                    );
                    return (
                      <span
                        className={cn(
                          'text-xs',
                          stagnant
                            ? 'text-amber-700 dark:text-amber-300 font-semibold'
                            : 'text-muted-foreground'
                        )}
                      >
                        {days}z
                      </span>
                    );
                  })()}
                </TableCell>
                <TableCell>
                  {onStageChange ? (
                    <Select
                      value={deal.stage || 'nou'}
                      onValueChange={(value) => onStageChange(deal.id, value)}
                    >
                      <SelectTrigger
                        className={cn(
                          'h-7 w-[140px] text-xs md:text-xs font-medium px-2.5 py-1',
                          stageTriggerClass(deal.stage)
                        )}
                        aria-label={`Schimbă etapa pentru ${getDealTitle(deal)}`}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="[&_*]:!text-xs">
                        {PIPELINE_STAGES.map((stage) => (
                          <SelectItem
                            key={stage.value}
                            value={stage.value}
                            className="text-xs py-1 pl-6"
                          >
                            {stage.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <PipelineStageBadge stage={deal.stage} />
                  )}
                </TableCell>
                <TableCell>
                  <div className="flex items-center gap-0.5">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7"
                      onClick={() => onView(deal)}
                      title="Detalii"
                      aria-label="Detalii lead"
                    >
                      <Eye className="h-3.5 w-3.5 text-muted-foreground" />
                    </Button>
                    <PipelineActionsDropdown
                      deal={deal}
                      onView={onView}
                      onEdit={onEdit}
                      onDelete={onDelete}
                      onStageChange={onStageChange}
                      triggerClassName="h-7 w-7"
                    />
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {hasMore && <div ref={sentinelRef} aria-hidden="true" className="h-px" />}
      {isFetchingNextPage && (
        <p className="py-2 text-center text-sm text-muted-foreground">Se încarcă...</p>
      )}

      <ListPaginationFooter
        page={page}
        totalPages={totalPages}
        totalCount={totalCount}
        serverTotal={serverTotal}
        startIndex={startIndex}
        pageSize={pageSize}
        itemLabel={{ singular: 'lead', plural: 'lead-uri' }}
        onPageChange={goToPage}
      />
    </div>
  );
};
