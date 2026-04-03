import { addMinutes, format, parseISO } from 'date-fns';
import { ro } from 'date-fns/locale';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Calendar,
  Car,
  Clock,
  Download,
  Eye,
  MapPin,
  Phone,
  Plus,
  Timer,
  X,
  User,
} from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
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
import type { TestDriveWithRelations } from '@/hooks/useAllTestDrives';
import { cn } from '@/lib/utils';
import { TestDriveActionsDropdown } from './TestDriveActionsDropdown';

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
}

const ITEMS_PER_PAGE = 20;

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
}: TestDriveHistoryTableProps) => {
  const [currentPage, setCurrentPage] = useState(1);
  const listRef = useRef<HTMLDivElement>(null);

  const goToPage = (page: number) => {
    setCurrentPage(page);
    listRef.current?.closest('main')?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const totalPages = Math.max(1, Math.ceil(testDrives.length / ITEMS_PER_PAGE));
  const page = Math.min(currentPage, totalPages);
  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const startIndex = (page - 1) * ITEMS_PER_PAGE;
  const paginatedTestDrives = testDrives.slice(startIndex, startIndex + ITEMS_PER_PAGE);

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
        <p className="mt-1 text-sm text-muted-foreground">Adaugă primul test drive pentru a începe.</p>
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
      {/* Mobile Card View */}
      <div className="grid gap-3 lg:hidden">
        {paginatedTestDrives.map((td) => (
          <Card key={td.id} className={cn('p-4', selectedIds.has(td.id) && 'ring-2 ring-primary')}>
            <div className="flex items-start justify-between gap-3">
              <Checkbox
                checked={selectedIds.has(td.id)}
                onCheckedChange={() => toggleSelect(td.id)}
                onClick={(e) => e.stopPropagation()}
                className="mt-1 shrink-0"
                aria-label={`Selectează test drive pentru ${getCustomerName(td.customer)}`}
              />
              <div className="flex-1 min-w-0 space-y-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className="font-medium text-sm cursor-pointer hover:underline"
                    onClick={() => onView(td)}
                  >
                    {getCustomerName(td.customer)}
                  </span>
                  {getStatusBadge(td.status)}
                </div>

                {td.car && (
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Car className="h-3.5 w-3.5" />
                    {td.car.make} {td.car.model} ({td.car.year})
                  </div>
                )}

                <div className="flex items-center gap-3 flex-wrap text-xs text-muted-foreground">
                  {td.test_drive_date && (
                    <div className="flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" />
                      {formatDate(td.test_drive_date)} {formatTime(td.test_drive_date)}
                    </div>
                  )}
                  {td.test_drive_duration && (
                    <div className="flex items-center gap-1">
                      <Timer className="h-3.5 w-3.5" />
                      {td.test_drive_duration} min
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-3 flex-wrap text-xs text-muted-foreground">
                  {td.agent && (
                    <div className="flex items-center gap-1">
                      <User className="h-3.5 w-3.5" />
                      {getAgentName(td.agent)}
                    </div>
                  )}
                  {td.test_drive_route && (
                    <div className="flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5" />
                      <span className="truncate max-w-[150px]">{td.test_drive_route}</span>
                    </div>
                  )}
                </div>

                {/* Mobile status select */}
                <div onClick={(e) => e.stopPropagation()}>
                  <Select
                    value={td.status || 'scheduled'}
                    onValueChange={(val) => onStatusChange(td.id, val)}
                  >
                    <SelectTrigger
                      className={cn(
                        'h-7 w-[140px] text-xs font-medium',
                        statusTriggerClass(td.status)
                      )}
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {statusOptions.map((o) => (
                        <SelectItem key={o.value} value={o.value}>
                          {o.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                <TestDriveActionsDropdown
                  testDrive={td}
                  onView={onView}
                  onEdit={() => onEdit(td)}
                  onStatusChange={onStatusChange}
                  onCompleteKm={onCompleteKm}
                  onDelete={onDelete}
                />
              </div>
            </div>
          </Card>
        ))}
      </div>

      {/* Desktop Table */}
      <div className="hidden lg:block rounded-md border overflow-auto bg-white dark:bg-background">
        <Table className="table-fixed w-full">
          <colgroup>
            <col style={{ width: '4%' }} />
            <col style={{ width: '18%' }} />
            <col style={{ width: '16%' }} />
            <col style={{ width: '12%' }} />
            <col style={{ width: '8%' }} />
            <col style={{ width: '10%' }} />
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
              {someSelected ? (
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
                          {statusOptions.map((o) => (
                            <DropdownMenuItem
                              key={o.value}
                              className="text-xs"
                              onSelect={() => onBatchStatusChange(o.value)}
                            >
                              {o.label}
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
                    {onClearSelection && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 w-7 px-0"
                        onClick={onClearSelection}
                      >
                        <X className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </TableHead>
              ) : (
                <>
                  <TableHead className="text-xs uppercase tracking-wider">Client</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider">Mașină</TableHead>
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
                      {getCustomerName(td.customer)}
                    </span>
                  </div>
                  {td.customer?.phone && (
                    <div className="text-xs text-muted-foreground flex items-center gap-1">
                      <Phone className="h-3 w-3" />
                      {td.customer.phone}
                    </div>
                  )}
                </TableCell>
                <TableCell className="text-xs">
                  {td.car ? (
                    <div className="truncate">
                      {td.car.make} {td.car.model}
                      <span className="text-muted-foreground ml-1">({td.car.year})</span>
                    </div>
                  ) : (
                    <span className="text-muted-foreground">—</span>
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
                        'h-7 w-[140px] text-xs font-medium',
                        statusTriggerClass(td.status)
                      )}
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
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

      {/* Pagination */}
      {testDrives.length > 0 && (
        <div className="flex items-center justify-between gap-2 px-2">
          <p className="text-sm text-muted-foreground">
            Afișare {startIndex + 1}-{Math.min(startIndex + ITEMS_PER_PAGE, testDrives.length)} din{' '}
            {testDrives.length} test drive-uri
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
};
