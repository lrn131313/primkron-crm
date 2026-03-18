import {
  CarFront,
  CheckSquare,
  Eye,
  FileText,
  MoreVertical,
  Pencil,
  Plus,
  RefreshCw,
  Target,
  Trash2,
  User,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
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
import { DEAL_PRIORITIES, PIPELINE_STAGES, type PipelineDeal } from '@/hooks/usePipeline';
import { cn } from '@/lib/utils';
import { PipelineStageBadge } from './PipelineStageBadge';

const stageTriggerClass = (stage: string | null) => {
  switch (stage) {
    case 'nou':
      return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-950 dark:text-slate-300 dark:border-slate-800';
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
      return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-950 dark:text-slate-300 dark:border-slate-800';
  }
};

interface PipelineListProps {
  deals: PipelineDeal[];
  onView: (deal: PipelineDeal) => void;
  onEdit: (deal: PipelineDeal) => void;
  onDelete: (deal: PipelineDeal) => void;
  onStageChange?: (dealId: string, stage: string) => void;
  onAdd?: () => void;
  selectedIds: Set<string>;
  onSelectionChange: (ids: Set<string>) => void;
}

const ITEMS_PER_PAGE = 15;

const PRIORITY_DOT_COLORS: Record<string, string> = {
  high: 'bg-red-500',
  medium: 'bg-yellow-500',
  low: 'bg-gray-400',
};

const PRIORITY_TEXT_COLORS: Record<string, string> = {
  high: 'text-red-600',
  medium: 'text-yellow-600',
  low: 'text-gray-500',
};

export const PipelineList = ({
  deals,
  onView,
  onEdit,
  onDelete,
  onStageChange,
  onAdd,
  selectedIds,
  onSelectionChange,
}: PipelineListProps) => {
  const navigate = useNavigate();
  const [currentPage, setCurrentPage] = useState(1);
  const listRef = useRef<HTMLDivElement>(null);

  const goToPage = (page: number) => {
    setCurrentPage(page);
    listRef.current?.closest('main')?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Reset to valid page when data changes
  const totalPages = Math.ceil(deals.length / ITEMS_PER_PAGE);
  useEffect(() => {
    if (currentPage > Math.max(1, totalPages)) {
      setCurrentPage(1);
    }
  }, [totalPages, currentPage]);
  const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
  const paginatedDeals = deals.slice(startIndex, startIndex + ITEMS_PER_PAGE);

  const toggleSelect = (id: string) => {
    const next = new Set(selectedIds);
    next.has(id) ? next.delete(id) : next.add(id);
    onSelectionChange(next);
  };
  const allSelected = deals.length > 0 && selectedIds.size === deals.length;
  const someSelected = selectedIds.size > 0 && selectedIds.size < deals.length;

  const toggleAll = () => {
    if (allSelected) {
      onSelectionChange(new Set());
    } else {
      onSelectionChange(new Set(deals.map((d) => d.id)));
    }
  };

  const formatCurrency = (value: number | null | undefined) => {
    if (value === null || value === undefined) return '—';
    return new Intl.NumberFormat('ro-RO', {
      style: 'currency',
      currency: 'EUR',
      minimumFractionDigits: 0,
    }).format(value);
  };

  const getCustomerName = (deal: PipelineDeal) => {
    if (!deal.customer) return '—';
    if (deal.customer.customer_type === 'business') {
      return deal.customer.company_name || '—';
    }
    return `${deal.customer.first_name || ''} ${deal.customer.last_name || ''}`.trim() || '—';
  };

  const getCarInfo = (deal: PipelineDeal) => {
    if (!deal.car) return '—';
    return `${deal.car.make || ''} ${deal.car.model || ''} ${deal.car.year || ''}`.trim() || '—';
  };

  const getPriorityInfo = (priority: string | null) => {
    if (!priority) return null;
    return DEAL_PRIORITIES.find((p) => p.value === priority) || null;
  };

  const getDaysInStage = (stageChangedAt: string | null): number | null => {
    if (!stageChangedAt) return null;
    try {
      const changed = new Date(stageChangedAt);
      if (Number.isNaN(changed.getTime())) return null;
      const now = new Date();
      return Math.max(0, Math.floor((now.getTime() - changed.getTime()) / (1000 * 60 * 60 * 24)));
    } catch {
      return null;
    }
  };

  // Early return empty state (matches Customers pattern)
  if (deals.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <div className="rounded-full bg-muted p-4">
          <Target className="h-12 w-12 text-muted-foreground" />
        </div>
        <h3 className="mt-4 text-lg font-semibold">Nu există deal-uri</h3>
        <p className="mt-1 text-sm text-muted-foreground">Adaugă primul deal pentru a începe.</p>
        {onAdd && (
          <Button className="mt-4" onClick={onAdd}>
            <Plus className="mr-2 h-4 w-4" />
            Adaugă deal
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 flex-1 min-h-0" ref={listRef}>
      {/* Mobile & Tablet: Card view */}
      <div className="grid gap-3 lg:hidden">
        {paginatedDeals.map((deal) => {
          const priorityInfo = getPriorityInfo(deal.priority);
          const daysInStage = getDaysInStage(deal.stage_changed_at);
          return (
            <Card
              key={deal.id}
              className={cn('p-4', selectedIds.has(deal.id) && 'ring-2 ring-primary')}
            >
              <div className="flex items-start justify-between gap-3">
                <Checkbox
                  checked={selectedIds.has(deal.id)}
                  onCheckedChange={() => toggleSelect(deal.id)}
                  onClick={(e) => e.stopPropagation()}
                  className="mt-1 shrink-0"
                />
                <div className="flex-1 min-w-0 space-y-2">
                  <div
                    className="font-medium truncate cursor-pointer hover:underline text-primary"
                    onClick={() => navigate(`/pipeline/deals/${deal.id}`)}
                  >
                    {deal.deal_name}
                  </div>
                  <div className="text-sm text-muted-foreground truncate">
                    {getCustomerName(deal)}
                  </div>
                  {deal.car && (
                    <div className="text-sm text-muted-foreground truncate">{getCarInfo(deal)}</div>
                  )}
                  <div className="flex items-center gap-2 flex-wrap">
                    {onStageChange ? (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="flex items-center gap-1.5"
                      >
                        <Select
                          value={deal.stage || 'nou'}
                          onValueChange={(val) => onStageChange(deal.id, val)}
                        >
                          <SelectTrigger
                            className={cn(
                              'h-7 w-[140px] text-xs font-medium',
                              stageTriggerClass(deal.stage)
                            )}
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {PIPELINE_STAGES.map((s) => (
                              <SelectItem key={s.value} value={s.value}>
                                {s.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        {daysInStage !== null && (
                          <span className="text-xs text-muted-foreground">
                            ({daysInStage} zile)
                          </span>
                        )}
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <PipelineStageBadge stage={deal.stage} />
                        {daysInStage !== null && (
                          <span className="text-xs text-muted-foreground">
                            ({daysInStage} zile)
                          </span>
                        )}
                      </div>
                    )}
                    {priorityInfo && (
                      <div className="flex items-center gap-1">
                        <div
                          className={cn(
                            'w-2 h-2 rounded-full',
                            PRIORITY_DOT_COLORS[priorityInfo.value]
                          )}
                        />
                      </div>
                    )}
                    <span className="font-medium text-sm">
                      {formatCurrency(deal.expected_price)}
                    </span>
                    {deal.probability_percentage != null && (
                      <span className="text-xs text-muted-foreground">
                        ({deal.probability_percentage}%)
                      </span>
                    )}
                  </div>
                  {deal.assigned && (
                    <div className="flex items-center gap-2">
                      <Avatar className="h-5 w-5">
                        <AvatarImage src={deal.assigned?.avatar_url || undefined} />
                        <AvatarFallback className="text-[8px]">
                          {deal.assigned?.full_name
                            ?.split(' ')
                            .filter(Boolean)
                            .map((n) => n.charAt(0))
                            .join('')
                            .toUpperCase()
                            .slice(0, 2) || '?'}
                        </AvatarFallback>
                      </Avatar>
                      <span className="text-xs text-muted-foreground">
                        {deal.assigned?.full_name}
                      </span>
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    onClick={(e) => {
                      e.stopPropagation();
                      onEdit(deal);
                    }}
                    title="Editează"
                    aria-label="Editează deal-ul"
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                      <Button variant="ghost" size="icon" className="h-8 w-8">
                        <MoreVertical className="h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-52">
                      <DropdownMenuItem
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(`/documente/generator?dealId=${deal.id}`);
                        }}
                      >
                        <FileText className="h-4 w-4 mr-2" />
                        Generare Ofertă
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(`/tasks/new?dealId=${deal.id}`);
                        }}
                      >
                        <CheckSquare className="h-4 w-4 mr-2" />
                        Adaugă Task
                      </DropdownMenuItem>
                      {deal.customer_id && (
                        <DropdownMenuItem
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate(
                              '/test-drives/new?customerId=' +
                                deal.customer_id +
                                (deal.car_id ? '&carId=' + deal.car_id : '')
                            );
                          }}
                        >
                          <CarFront className="h-4 w-4 mr-2" />
                          Programează test drive
                        </DropdownMenuItem>
                      )}
                      {deal.customer_id && (
                        <DropdownMenuItem
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate('/customers/' + deal.customer_id);
                          }}
                        >
                          <User className="h-4 w-4 mr-2" />
                          Vezi client
                        </DropdownMenuItem>
                      )}

                      <DropdownMenuSeparator />

                      <DropdownMenuItem
                        onClick={(e) => {
                          e.stopPropagation();
                          onView(deal);
                        }}
                      >
                        <Eye className="h-4 w-4 mr-2" />
                        Detalii
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={(e) => {
                          e.stopPropagation();
                          onEdit(deal);
                        }}
                      >
                        <Pencil className="h-4 w-4 mr-2" />
                        Editează
                      </DropdownMenuItem>

                      {onStageChange && (
                        <DropdownMenuSub>
                          <DropdownMenuSubTrigger onClick={(e) => e.stopPropagation()}>
                            <RefreshCw className="h-4 w-4 mr-2" />
                            Schimbă status
                          </DropdownMenuSubTrigger>
                          <DropdownMenuPortal>
                            <DropdownMenuSubContent>
                              {PIPELINE_STAGES.filter((s) => s.value !== deal.stage).map((s) => (
                                <DropdownMenuItem
                                  key={s.value}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onStageChange(deal.id, s.value);
                                  }}
                                >
                                  {s.label}
                                </DropdownMenuItem>
                              ))}
                            </DropdownMenuSubContent>
                          </DropdownMenuPortal>
                        </DropdownMenuSub>
                      )}

                      <DropdownMenuItem
                        className="text-destructive focus:text-destructive"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDelete(deal);
                        }}
                      >
                        <Trash2 className="h-4 w-4 mr-2" />
                        Șterge
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Desktop: Table view */}
      <div className="hidden lg:block rounded-md border overflow-auto flex-1 min-h-[50vh] bg-white dark:bg-background">
        <Table className="table-fixed w-full">
          <colgroup>
            <col style={{ width: '3%' }} />
            <col style={{ width: '15%' }} />
            <col style={{ width: '12%' }} />
            <col style={{ width: '12%' }} />
            <col style={{ width: '10%' }} />
            <col style={{ width: '10%' }} />
            <col style={{ width: '7%' }} />
            <col style={{ width: '11%' }} />
            <col style={{ width: '12%' }} />
            <col style={{ width: '8%' }} />
          </colgroup>
          <TableHeader className="sticky top-0 z-10 bg-muted/40 dark:bg-muted/40">
            <TableRow className="bg-muted/40 dark:bg-muted/40 [&>th]:py-1.5 [&>th]:text-[12.5px]">
              <TableHead>
                <Checkbox
                  checked={allSelected ? true : someSelected ? 'indeterminate' : false}
                  onCheckedChange={toggleAll}
                />
              </TableHead>
              <TableHead>Deal</TableHead>
              <TableHead>Client</TableHead>
              <TableHead>Mașină</TableHead>
              <TableHead>Prioritate</TableHead>
              <TableHead>Valoare</TableHead>
              <TableHead>Prob.</TableHead>
              <TableHead>Agent</TableHead>
              <TableHead>Etapă</TableHead>
              <TableHead className="w-[8%] whitespace-nowrap text-left">Acțiuni</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {paginatedDeals.map((deal) => {
              const priorityInfo = getPriorityInfo(deal.priority);
              const _daysInStage = getDaysInStage(deal.stage_changed_at);
              return (
                <TableRow
                  key={deal.id}
                  className={cn(
                    'bg-white dark:bg-background hover:bg-muted/50',
                    selectedIds.has(deal.id) && 'bg-primary/5'
                  )}
                >
                  <TableCell className="pl-4" onClick={(e) => e.stopPropagation()}>
                    <Checkbox
                      checked={selectedIds.has(deal.id)}
                      onCheckedChange={() => toggleSelect(deal.id)}
                    />
                  </TableCell>
                  <TableCell className="font-medium truncate">
                    <span
                      className="cursor-pointer hover:underline text-primary"
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate(`/pipeline/deals/${deal.id}`);
                      }}
                    >
                      {deal.deal_name}
                    </span>
                  </TableCell>
                  <TableCell
                    className="text-muted-foreground text-sm truncate"
                    title={getCustomerName(deal)}
                  >
                    {getCustomerName(deal)}
                  </TableCell>
                  <TableCell
                    className="text-muted-foreground text-sm truncate"
                    title={getCarInfo(deal)}
                  >
                    {getCarInfo(deal)}
                  </TableCell>
                  <TableCell>
                    {priorityInfo ? (
                      <div className="flex items-center gap-1.5">
                        <div
                          className={cn(
                            'w-2 h-2 rounded-full',
                            PRIORITY_DOT_COLORS[priorityInfo.value]
                          )}
                        />
                        <span className={cn('text-sm', PRIORITY_TEXT_COLORS[priorityInfo.value])}>
                          {priorityInfo.label}
                        </span>
                      </div>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell className="font-medium">
                    {formatCurrency(deal.expected_price)}
                  </TableCell>
                  <TableCell>
                    {deal.probability_percentage != null ? `${deal.probability_percentage}%` : '—'}
                  </TableCell>
                  <TableCell
                    className="text-muted-foreground text-sm truncate"
                    title={deal.assigned?.full_name || '—'}
                  >
                    {deal.assigned?.full_name || '—'}
                  </TableCell>
                  <TableCell onClick={(e) => e.stopPropagation()}>
                    <div className="space-y-0.5">
                      {onStageChange ? (
                        <Select
                          value={deal.stage || 'nou'}
                          onValueChange={(val) => onStageChange(deal.id, val)}
                        >
                          <SelectTrigger
                            className={cn(
                              'h-7 w-[140px] text-xs font-medium',
                              stageTriggerClass(deal.stage)
                            )}
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {PIPELINE_STAGES.map((s) => (
                              <SelectItem key={s.value} value={s.value}>
                                {s.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      ) : (
                        <PipelineStageBadge stage={deal.stage} />
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="text-left">
                    <div className="flex items-center gap-0.5 justify-start">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        onClick={(e) => {
                          e.stopPropagation();
                          onView(deal);
                        }}
                        title="Detalii"
                        aria-label="Vizualizează"
                      >
                        <Eye className="h-4 w-4 text-muted-foreground" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        onClick={(e) => {
                          e.stopPropagation();
                          onEdit(deal);
                        }}
                        title="Editează"
                        aria-label="Editează"
                      >
                        <Pencil className="h-4 w-4 text-muted-foreground" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive hover:text-destructive"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDelete(deal);
                        }}
                        title="Șterge"
                        aria-label="Șterge"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                          <Button variant="ghost" size="icon" className="h-8 w-8">
                            <MoreVertical className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-52">
                          <DropdownMenuItem
                            onClick={(e) => {
                              e.stopPropagation();
                              navigate(`/documente/generator?dealId=${deal.id}`);
                            }}
                          >
                            <FileText className="h-4 w-4 mr-2" />
                            Generare Ofertă
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={(e) => {
                              e.stopPropagation();
                              navigate(`/tasks/new?dealId=${deal.id}`);
                            }}
                          >
                            <CheckSquare className="h-4 w-4 mr-2" />
                            Adaugă Task
                          </DropdownMenuItem>
                          {deal.customer_id && (
                            <DropdownMenuItem
                              onClick={(e) => {
                                e.stopPropagation();
                                navigate(
                                  '/test-drives/new?customerId=' +
                                    deal.customer_id +
                                    (deal.car_id ? '&carId=' + deal.car_id : '')
                                );
                              }}
                            >
                              <CarFront className="h-4 w-4 mr-2" />
                              Programează test drive
                            </DropdownMenuItem>
                          )}
                          {deal.customer_id && (
                            <DropdownMenuItem
                              onClick={(e) => {
                                e.stopPropagation();
                                navigate('/customers/' + deal.customer_id);
                              }}
                            >
                              <User className="h-4 w-4 mr-2" />
                              Vezi client
                            </DropdownMenuItem>
                          )}

                          <DropdownMenuSeparator />

                          <DropdownMenuItem
                            onClick={(e) => {
                              e.stopPropagation();
                              onView(deal);
                            }}
                          >
                            <Eye className="h-4 w-4 mr-2" />
                            Detalii
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={(e) => {
                              e.stopPropagation();
                              onEdit(deal);
                            }}
                          >
                            <Pencil className="h-4 w-4 mr-2" />
                            Editează
                          </DropdownMenuItem>

                          {onStageChange && (
                            <DropdownMenuSub>
                              <DropdownMenuSubTrigger onClick={(e) => e.stopPropagation()}>
                                <RefreshCw className="h-4 w-4 mr-2" />
                                Schimbă status
                              </DropdownMenuSubTrigger>
                              <DropdownMenuPortal>
                                <DropdownMenuSubContent>
                                  {PIPELINE_STAGES.filter((s) => s.value !== deal.stage).map(
                                    (s) => (
                                      <DropdownMenuItem
                                        key={s.value}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          onStageChange(deal.id, s.value);
                                        }}
                                      >
                                        {s.label}
                                      </DropdownMenuItem>
                                    )
                                  )}
                                </DropdownMenuSubContent>
                              </DropdownMenuPortal>
                            </DropdownMenuSub>
                          )}

                          <DropdownMenuItem
                            className="text-destructive focus:text-destructive"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDelete(deal);
                            }}
                          >
                            <Trash2 className="h-4 w-4 mr-2" />
                            Șterge
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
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
            Afișare {startIndex + 1}-{Math.min(startIndex + ITEMS_PER_PAGE, deals.length)} din{' '}
            {deals.length} deal-uri
          </p>
        </div>
      )}
    </div>
  );
};
