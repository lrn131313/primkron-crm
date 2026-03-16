import { addMinutes, format, parseISO } from 'date-fns';
import { ro } from 'date-fns/locale';
import {
  Calendar,
  Car,
  Clock,
  Eye,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Timer,
  Trash2,
  User,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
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
}

const ITEMS_PER_PAGE = 20;

const statusOptions = [
  { value: 'scheduled', label: 'Programat' },
  { value: 'in_progress', label: 'În desfășurare' },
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
    case 'in_progress':
      return (
        <Badge
          variant="outline"
          className="rounded-md bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800"
        >
          În desfășurare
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
    case 'in_progress':
      return 'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800';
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
  } catch (error) {
  console.error("Caught error:", error);
    return '—';
  }
};

const formatTime = (dateStr: string | null) => {
  if (!dateStr) return '—';
  try {
    const d = parseISO(dateStr);
    return Number.isNaN(d.getTime()) ? '—' : format(d, 'HH:mm', { locale: ro });
  } catch (error) {
  console.error("Caught error:", error);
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
}: TestDriveHistoryTableProps) => {
  const [currentPage, setCurrentPage] = useState(1);
  const listRef = useRef<HTMLDivElement>(null);

  const goToPage = (page: number) => {
    setCurrentPage(page);
    listRef.current?.closest('main')?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const totalPages = Math.ceil(testDrives.length / ITEMS_PER_PAGE);
  useEffect(() => {
    if (currentPage > Math.max(1, totalPages)) {
      setCurrentPage(1); // reset silențios, fără scroll
    }
  }, [currentPage, totalPages]);

  const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
  const paginatedTestDrives = testDrives.slice(startIndex, startIndex + ITEMS_PER_PAGE);

  const toggleSelect = (id: string) => {
    const next = new Set(selectedIds);
    next.has(id) ? next.delete(id) : next.add(id);
    onSelectionChange(next);
  };

  const allSelected = testDrives.length > 0 && testDrives.every((td) => selectedIds.has(td.id));
  const someSelected = testDrives.some((td) => selectedIds.has(td.id)) && !allSelected;

  const toggleAll = () => {
    const next = new Set(selectedIds);
    if (allSelected) {
      testDrives.forEach((td) => next.delete(td.id));
    } else {
      testDrives.forEach((td) => next.add(td.id));
    }
    onSelectionChange(next);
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
        <h3 className="mt-4 text-lg font-semibold">Niciun test drive</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Nu există test drive-uri care să corespundă filtrelor.
        </p>
        {onAdd && (
          <Button className="mt-4" onClick={onAdd}>
            <Plus className="mr-2 h-4 w-4" />
            Programează test drive
          </Button>
        )}
      </div>
    );
  }

  return (
    <div
      className="flex flex-col gap-4 flex-1 min-h-0"
      ref={listRef}
      style={{ overflowAnchor: 'none' }}
    >
      {/* Mobile Card View */}
      <div className="grid gap-3 lg:hidden">
        {paginatedTestDrives.map((td) => (
          <Card key={td.id} className={cn('p-4', selectedIds.has(td.id) && 'ring-2 ring-primary')}>
            <div className="flex items-start gap-3">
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
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  onClick={() => onEdit(td)}
                  title="Editează"
                >
                  <Pencil className="h-4 w-4" />
                </Button>
                <TestDriveActionsDropdown
                  testDrive={td}
                  onView={onView}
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
      <div className="hidden lg:block rounded-md border overflow-auto flex-1 min-h-[50vh] bg-white dark:bg-background">
        <Table className="table-fixed w-full">
          <colgroup>
            <col style={{ width: '3%' }} />
            <col style={{ width: '18%' }} />
            <col style={{ width: '16%' }} />
            <col style={{ width: '12%' }} />
            <col style={{ width: '8%' }} />
            <col style={{ width: '11%' }} />
            <col style={{ width: '11%' }} />
            <col style={{ width: '13%' }} />
            <col style={{ width: '8%' }} />
          </colgroup>
          <TableHeader className="sticky top-0 z-10 bg-muted/40 dark:bg-muted/40">
            <TableRow className="bg-muted/40 dark:bg-muted/40 [&>th]:py-1.5 [&>th]:text-[12.5px]">
              <TableHead>
                <Checkbox
                  checked={allSelected ? true : someSelected ? 'indeterminate' : false}
                  onCheckedChange={toggleAll}
                  aria-label="Selectează toate"
                />
              </TableHead>
              <TableHead>Client</TableHead>
              <TableHead>Mașină</TableHead>
              <TableHead>Data</TableHead>
              <TableHead>Durată</TableHead>
              <TableHead>Rută</TableHead>
              <TableHead>Agent</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Acțiuni</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {paginatedTestDrives.map((td) => (
              <TableRow
                key={td.id}
                className={cn(
                  'bg-white dark:bg-background hover:bg-muted/50',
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
                <TableCell>
                  <div className="font-medium text-sm truncate">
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
                <TableCell>
                  {td.car ? (
                    <div className="text-sm truncate">
                      {td.car.make} {td.car.model}
                      <span className="text-muted-foreground ml-1">({td.car.year})</span>
                    </div>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </TableCell>
                <TableCell className="text-sm">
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
                <TableCell className="text-sm">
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
                <TableCell className="text-sm truncate">{td.test_drive_route || '—'}</TableCell>
                <TableCell className="text-sm truncate">{getAgentName(td.agent)}</TableCell>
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
                      className="h-8 w-8"
                      onClick={(e) => {
                        e.stopPropagation();
                        onView(td);
                      }}
                      title="Detalii"
                    >
                      <Eye className="h-4 w-4 text-muted-foreground" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      onClick={(e) => {
                        e.stopPropagation();
                        onEdit(td);
                      }}
                      title="Editează"
                    >
                      <Pencil className="h-4 w-4 text-muted-foreground" />
                    </Button>
                    {onDelete && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive hover:text-destructive"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDelete(td);
                        }}
                        title="Șterge"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                    <TestDriveActionsDropdown
                      testDrive={td}
                      onView={onView}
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
              if (totalPages <= 5) pageNum = i + 1;
              else if (currentPage <= 3) pageNum = i + 1;
              else if (currentPage >= totalPages - 2) pageNum = totalPages - 4 + i;
              else pageNum = currentPage - 2 + i;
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
            Afișare {startIndex + 1}-{Math.min(startIndex + ITEMS_PER_PAGE, testDrives.length)} din{' '}
            {testDrives.length} test drive-uri
          </p>
        </div>
      )}
    </div>
  );
};
