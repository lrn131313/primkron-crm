import { format, isPast, isThisWeek, isToday, isTomorrow, parseISO } from 'date-fns';
import { ro } from 'date-fns/locale';
import { Calendar, Car, Clock, MapPin, Phone, Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { TestDriveWithRelations } from '@/hooks/useAllTestDrives';
import { cn } from '@/lib/utils';
import { TestDriveActionsDropdown } from './TestDriveActionsDropdown';

const STATUS_OPTIONS = [
  { value: 'scheduled', label: 'Programat' },
  { value: 'in_progress', label: 'În desfășurare' },
  { value: 'completed', label: 'Finalizat' },
  { value: 'cancelled', label: 'Anulat' },
  { value: 'no_show', label: 'Neprezentat' },
];

/** Check if a scheduled test drive is in the past */
const isExpiredTestDrive = (status: string | null, testDriveDate: string | null): boolean => {
  if (status !== 'scheduled' && status !== null) return false;
  if (!testDriveDate) return false;
  try {
    const d = parseISO(testDriveDate);
    return !Number.isNaN(d.getTime()) && isPast(d);
  } catch {
    return false;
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

interface TestDrivesListProps {
  testDrives: TestDriveWithRelations[];
  isLoading: boolean;
  onMarkComplete: (testDrive: TestDriveWithRelations) => void;
  onCancel: (testDrive: TestDriveWithRelations) => void;
  onView: (testDrive: TestDriveWithRelations) => void;
  onDelete?: (testDrive: TestDriveWithRelations) => void;
  onStatusChange?: (id: string, status: string) => void;
  onAdd?: () => void;
  selectedIds: Set<string>;
  onSelectionChange: (ids: Set<string>) => void;
}

const ITEMS_PER_PAGE = 20;

interface GroupedTestDrives {
  label: string;
  testDrives: TestDriveWithRelations[];
}

const getCustomerName = (customer: TestDriveWithRelations['customer']) => {
  if (!customer) return 'Client necunoscut';
  if (customer.customer_type === 'business') {
    return customer.company_name || customer.email;
  }
  return `${customer.first_name || ''} ${customer.last_name || ''}`.trim() || customer.email;
};

const getStatusBadge = (status: string | null, testDriveDate: string | null) => {
  if (status === 'cancelled') {
    return (
      <Badge
        variant="outline"
        className="rounded-md bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800"
      >
        Anulat
      </Badge>
    );
  }
  if (status === 'in_progress') {
    return (
      <Badge
        variant="outline"
        className="rounded-md bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800"
      >
        În desfășurare
      </Badge>
    );
  }
  if (status === 'completed') {
    return (
      <Badge
        variant="outline"
        className="rounded-md bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800"
      >
        Finalizat
      </Badge>
    );
  }
  if (status === 'no_show') {
    return (
      <Badge
        variant="outline"
        className="rounded-md bg-gray-100 text-gray-700 border-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-700"
      >
        Neprezentat
      </Badge>
    );
  }
  if (testDriveDate) {
    try {
      const d = parseISO(testDriveDate);
      if (!Number.isNaN(d.getTime()) && isPast(d)) {
        return (
          <Badge
            variant="outline"
            className="rounded-md bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-700"
          >
            Trecut
          </Badge>
        );
      }
    } catch {
      /* ignore */
    }
  }
  return (
    <Badge
      variant="outline"
      className="rounded-md bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800"
    >
      Programat
    </Badge>
  );
};

const groupTestDrives = (testDrives: TestDriveWithRelations[]): GroupedTestDrives[] => {
  const groups: Record<string, TestDriveWithRelations[]> = {
    today: [],
    tomorrow: [],
    thisWeek: [],
    past: [],
    other: [],
  };

  testDrives.forEach((td) => {
    if (!td.test_drive_date) {
      groups.other.push(td);
      return;
    }

    let date: Date;
    try {
      date = parseISO(td.test_drive_date);
      if (Number.isNaN(date.getTime())) {
        groups.other.push(td);
        return;
      }
    } catch {
      groups.other.push(td);
      return;
    }

    if (isToday(date)) {
      groups.today.push(td);
    } else if (isTomorrow(date)) {
      groups.tomorrow.push(td);
    } else if (isThisWeek(date) && !isPast(date)) {
      groups.thisWeek.push(td);
    } else if (isPast(date)) {
      groups.past.push(td);
    } else {
      groups.other.push(td);
    }
  });

  // Sort each group by date
  Object.values(groups).forEach((group) => {
    group.sort((a, b) => {
      if (!a.test_drive_date) return 1;
      if (!b.test_drive_date) return -1;
      return new Date(a.test_drive_date).getTime() - new Date(b.test_drive_date).getTime();
    });
  });

  // Reverse past to show most recent first
  groups.past.reverse();

  const result: GroupedTestDrives[] = [];

  if (groups.today.length > 0) {
    result.push({
      label: `Azi - ${groups.today.length} test drive${groups.today.length > 1 ? '-uri' : ''}`,
      testDrives: groups.today,
    });
  }
  if (groups.tomorrow.length > 0) {
    result.push({
      label: `Mâine - ${groups.tomorrow.length} test drive${groups.tomorrow.length > 1 ? '-uri' : ''}`,
      testDrives: groups.tomorrow,
    });
  }
  if (groups.thisWeek.length > 0) {
    result.push({
      label: `Săptămâna aceasta - ${groups.thisWeek.length} test drive${groups.thisWeek.length > 1 ? '-uri' : ''}`,
      testDrives: groups.thisWeek,
    });
  }
  if (groups.other.length > 0) {
    result.push({
      label: `Viitoare - ${groups.other.length} test drive${groups.other.length > 1 ? '-uri' : ''}`,
      testDrives: groups.other,
    });
  }
  if (groups.past.length > 0) {
    result.push({
      label: `Trecut - ${groups.past.length} test drive${groups.past.length > 1 ? '-uri' : ''}`,
      testDrives: groups.past,
    });
  }

  return result;
};

export const TestDrivesList = ({
  testDrives,
  isLoading,
  onMarkComplete,
  onCancel,
  onView,
  onDelete,
  onStatusChange,
  onAdd,
  selectedIds,
  onSelectionChange,
}: TestDrivesListProps) => {
  const [currentPage, setCurrentPage] = useState(1);
  const listRef = useRef<HTMLDivElement>(null);

  const goToPage = (page: number) => {
    setCurrentPage(page);
    listRef.current?.closest('main')?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Reset to valid page when data changes
  const totalPages = Math.ceil(testDrives.length / ITEMS_PER_PAGE);
  useEffect(() => {
    if (currentPage > Math.max(1, totalPages)) {
      setCurrentPage(1);
    }
  }, [totalPages, currentPage]);
  const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
  const paginatedTestDrives = testDrives.slice(startIndex, startIndex + ITEMS_PER_PAGE);

  const allIds = testDrives.map((td) => td.id);

  const toggleSelect = (id: string) => {
    const next = new Set(selectedIds);
    next.has(id) ? next.delete(id) : next.add(id);
    onSelectionChange(next);
  };

  const toggleAll = () => {
    if (selectedIds.size === allIds.length) {
      onSelectionChange(new Set());
    } else {
      onSelectionChange(new Set(allIds));
    }
  };

  if (!isLoading && testDrives.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <div className="rounded-full bg-muted p-4">
          <Calendar className="h-12 w-12 text-muted-foreground" />
        </div>
        <h3 className="mt-4 text-lg font-semibold">Niciun test drive</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Nu există test drive-uri programate care să corespundă filtrelor.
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

  const groupedTestDrives = groupTestDrives(paginatedTestDrives);

  return (
    <div className="flex flex-col gap-4 flex-1 min-h-0" ref={listRef}>
      <div className="space-y-6">
        <div className="flex items-center gap-2 mb-2">
          <Checkbox
            checked={allIds.length > 0 && selectedIds.size === allIds.length}
            onCheckedChange={toggleAll}
          />
          <span className="text-sm text-muted-foreground">Selectează toate</span>
        </div>

        {groupedTestDrives.map((group) => (
          <div key={group.label} className="space-y-3">
            {/* Group header */}
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-muted-foreground" />
              <h3 className="font-medium text-muted-foreground">{group.label}</h3>
            </div>

            {/* Test drive cards */}
            <div className="space-y-2">
              {group.testDrives.map((td) => (
                <Card
                  key={td.id}
                  className={cn(
                    'hover:bg-muted/50 transition-colors',
                    selectedIds.has(td.id) && 'ring-2 ring-primary'
                  )}
                >
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between gap-4">
                      <Checkbox
                        checked={selectedIds.has(td.id)}
                        onCheckedChange={() => toggleSelect(td.id)}
                        className="mt-1 shrink-0"
                      />
                      {/* Main info */}
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-center gap-3 flex-wrap">
                          {/* Time */}
                          {td.test_drive_date &&
                            (() => {
                              try {
                                const d = parseISO(td.test_drive_date);
                                if (Number.isNaN(d.getTime())) return null;
                                return (
                                  <div className="flex items-center gap-1 text-sm font-medium">
                                    <Clock className="h-4 w-4 text-primary" />
                                    {format(d, 'HH:mm', { locale: ro })}
                                  </div>
                                );
                              } catch {
                                return null;
                              }
                            })()}

                          {/* Customer name */}
                          <span
                            className="font-medium truncate cursor-pointer hover:underline"
                            onClick={(e) => {
                              e.stopPropagation();
                              onView(td);
                            }}
                          >
                            {getCustomerName(td.customer)}
                          </span>

                          {/* Inline status edit */}
                          {onStatusChange ? (
                            <div onClick={(e) => e.stopPropagation()}>
                              {isExpiredTestDrive(td.status, td.test_drive_date) ? (
                                <Badge
                                  variant="outline"
                                  className="rounded-md bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-700"
                                >
                                  Expirat
                                </Badge>
                              ) : (
                                <Select
                                  value={td.status || 'scheduled'}
                                  onValueChange={(val) => onStatusChange(td.id, val)}
                                >
                                  <SelectTrigger
                                    className={cn(
                                      'h-7 w-[140px] text-xs font-medium rounded-md',
                                      statusTriggerClass(td.status)
                                    )}
                                  >
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {STATUS_OPTIONS.map((o) => (
                                      <SelectItem key={o.value} value={o.value}>
                                        {o.label}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              )}
                            </div>
                          ) : (
                            getStatusBadge(td.status, td.test_drive_date)
                          )}
                        </div>

                        {/* Car info */}
                        {td.car && (
                          <div className="flex items-center gap-1 text-sm text-muted-foreground">
                            <Car className="h-3.5 w-3.5" />
                            {td.car.make} {td.car.model} ({td.car.year}) - {td.car.stock_number}
                          </div>
                        )}

                        {/* Route */}
                        {td.test_drive_route && (
                          <div className="flex items-center gap-1 text-sm text-muted-foreground">
                            <MapPin className="h-3.5 w-3.5" />
                            {td.test_drive_route}
                          </div>
                        )}

                        {/* Date for non-today */}
                        {td.test_drive_date &&
                          (() => {
                            try {
                              const d = parseISO(td.test_drive_date);
                              if (Number.isNaN(d.getTime()) || isToday(d)) return null;
                              return (
                                <div className="text-xs text-muted-foreground">
                                  {format(d, 'EEEE, d MMMM yyyy', { locale: ro })}
                                </div>
                              );
                            } catch {
                              return null;
                            }
                          })()}
                      </div>

                      {/* Actions */}
                      <div className="flex items-center gap-1">
                        {td.customer?.phone && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            onClick={() => window.open(`tel:${td.customer?.phone}`, '_self')}
                          >
                            <Phone className="h-4 w-4" />
                          </Button>
                        )}
                        <TestDriveActionsDropdown
                          testDrive={td}
                          onView={onView}
                          onDelete={onDelete}
                        />
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        ))}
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
            Afișare {startIndex + 1}-{Math.min(startIndex + ITEMS_PER_PAGE, testDrives.length)} din{' '}
            {testDrives.length} test drive-uri
          </p>
        </div>
      )}
    </div>
  );
};
