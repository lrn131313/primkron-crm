import React from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  Mail,
  Phone,
  Plus,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { LogCommunicationDialog } from '@/components/customers/CustomerCommunicationTab';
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import type { Customer } from '@/hooks/useCustomers';
import { cn } from '@/lib/utils';
import { CustomerActionsDropdown } from './CustomerActionsDropdown';
import { CustomerTypeBadge } from './CustomerTypeBadge';
import { CustomerStatusBadge } from './LeadStatusBadge';

const CUSTOMER_STATUS_OPTIONS = [
  { value: 'nou', label: 'Nou' },
  { value: 'activ', label: 'Activ' },
  { value: 'client', label: 'Client' },
  { value: 'inactiv', label: 'Inactiv' },
  { value: 'de_recontactat', label: 'De recontactat' },
  { value: 'refuzat', label: 'Refuzat' },
];

const customerStatusTriggerClass = (status: string | null) => {
  switch (status) {
    case 'nou':
      return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-700';
    case 'activ':
      return 'bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800';
    case 'client':
      return 'bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800';
    case 'inactiv':
      return 'bg-gray-100 text-gray-700 border-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-700';
    case 'de_recontactat':
      return 'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800';
    case 'refuzat':
      return 'bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-700';
  }
};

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
}: CustomersListProps) => {
  const [currentPage, setCurrentPage] = useState(1);
  const [logCustomerId, setLogCustomerId] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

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
      <div className="grid gap-3 lg:hidden">
        {paginatedCustomers.map((customer) => (
          <Card
            key={customer.id}
            className={cn('p-4', selectedIds.has(customer.id) && 'ring-2 ring-primary')}
          >
            <div className="flex items-start justify-between gap-3">
              <Checkbox
                checked={selectedIds.has(customer.id)}
                onCheckedChange={() => toggleSelect(customer.id)}
                onClick={(e) => e.stopPropagation()}
                className="mt-1 shrink-0"
              />
              <div className="flex-1 min-w-0 space-y-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    className="font-medium truncate hover:underline text-left w-full"
                    onClick={(e) => {
                      e.stopPropagation();
                      onView(customer);
                    }}
                  >
                    {getDisplayName(customer)}
                  </button>
                  <CustomerTypeBadge type={customer.customer_type} />
                </div>
                <div className="flex flex-col gap-1 text-sm text-muted-foreground">
                  {customer.email && (
                    <span className="flex items-center gap-1 truncate">
                      <Mail className="h-3 w-3 shrink-0" />
                      {customer.email}
                    </span>
                  )}
                  {customer.phone && (
                    <span className="flex items-center gap-1">
                      <Phone className="h-3 w-3 shrink-0" />
                      {customer.phone}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  {onStatusChange ? (
                    <div onClick={(e) => e.stopPropagation()}>
                      <Select
                        value={customer.lead_status || 'nou'}
                        onValueChange={(val) => onStatusChange(customer, val)}
                      >
                        <SelectTrigger
                          className={cn(
                            'h-7 w-[140px] text-xs md:text-xs font-medium px-2.5 py-1',
                            customerStatusTriggerClass(customer.lead_status)
                          )}
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {CUSTOMER_STATUS_OPTIONS.map((o) => (
                            <SelectItem key={o.value} value={o.value}>
                              {o.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  ) : (
                    <CustomerStatusBadge status={customer.lead_status} />
                  )}
                </div>
              </div>
              <div className="flex items-center gap-1">
                <CustomerActionsDropdown
                  customer={customer}
                  onView={onView}
                  onEdit={onEdit}
                  onDelete={onDelete}
                  onCreateDocument={onCreateDocument}
                  onReserveCar={onReserveCar}
                  onCancelReservation={
                    reservedCarsByCustomer?.has(customer.id) ? onCancelReservation : undefined
                  }
                  reservedCar={reservedCarsByCustomer?.get(customer.id) || null}
                  onCreateTask={onCreateTask}
                  onStatusChange={onStatusChange}
                  onLogCommunication={() => setLogCustomerId(customer.id)}
                  onViewDocuments={onView}
                />
              </div>
            </div>
          </Card>
        ))}
      </div>

      {/* Desktop: Table view */}
      <div className="hidden lg:block rounded-md border overflow-auto bg-white dark:bg-background">
        <Table className="table-fixed w-full">
          <colgroup>
            <col style={{ width: '4%' }} />
            <col style={{ width: '18%' }} />
            <col style={{ width: '6%' }} />
            <col style={{ width: '10%' }} />
            <col style={{ width: '12%' }} />
            <col style={{ width: '16%' }} />
            <col style={{ width: '10%' }} />
            <col style={{ width: '16%' }} />
            <col style={{ width: '8%' }} />
          </colgroup>
          <TableHeader className="sticky top-0 z-10">
            <TableRow className="bg-muted/40 dark:bg-muted/40 [&>th]:py-1.5 [&>th]:text-[12.5px]">
              <TableHead>
                <Checkbox
                  checked={allPageSelected ? true : someSelected ? 'indeterminate' : false}
                  onCheckedChange={toggleAll}
                  aria-label="Selectează toți clienții"
                />
              </TableHead>
              {someSelected || allPageSelected ? (
                <>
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
                            {CUSTOMER_STATUS_OPTIONS.map((o) => (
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
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 w-7 px-0"
                        onClick={() => onSelectionChange(new Set())}
                      >
                        <X className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </TableHead>
                </>
              ) : (
                <>
                  <TableHead className="text-xs uppercase tracking-wider">
                    Nume / Denumire
                  </TableHead>
                  <TableHead className="text-xs uppercase tracking-wider">Tip</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider">CUI/CNP</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider">Telefon</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider">Email</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider">Județ</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider">Status</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider whitespace-nowrap">
                    Acțiuni
                  </TableHead>
                </>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {paginatedCustomers.map((customer) => (
              <TableRow
                key={customer.id}
                className={cn(
                  'h-[57px] bg-white dark:bg-background hover:bg-muted/50 [&>td]:py-2 even:bg-muted/30',
                  selectedIds.has(customer.id) && 'bg-primary/5'
                )}
              >
                <TableCell className="pl-4">
                  <Checkbox
                    checked={selectedIds.has(customer.id)}
                    onCheckedChange={() => toggleSelect(customer.id)}
                  />
                </TableCell>
                <TableCell className="text-xs font-medium truncate">
                  <span className="cursor-pointer hover:underline" onClick={() => onView(customer)}>
                    {getDisplayName(customer)}
                  </span>
                </TableCell>
                <TableCell>
                  <CustomerTypeBadge type={customer.customer_type} />
                </TableCell>
                <TableCell className="text-muted-foreground text-xs truncate">
                  {customer.customer_type === 'business' ? (
                    customer.cui || '—'
                  ) : (
                    <span
                      className="text-primary/70 hover:text-primary hover:underline cursor-pointer transition-colors"
                      onClick={() => onView(customer)}
                    >
                      vezi detalii
                    </span>
                  )}
                </TableCell>
                <TableCell className="text-muted-foreground text-xs truncate">
                  {customer.phone || '—'}
                </TableCell>
                <TableCell className="text-muted-foreground text-xs truncate">
                  {customer.email || '—'}
                </TableCell>
                <TableCell className="text-muted-foreground text-xs truncate">
                  {getLocation(customer)}
                </TableCell>
                <TableCell>
                  {onStatusChange ? (
                    <Select
                      value={customer.lead_status || 'nou'}
                      onValueChange={(val) => onStatusChange(customer, val)}
                    >
                      <SelectTrigger
                        className={cn(
                          'h-7 w-[140px] text-xs md:text-xs font-medium px-2.5 py-1',
                          customerStatusTriggerClass(customer.lead_status)
                        )}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="[&_*]:!text-xs">
                        {CUSTOMER_STATUS_OPTIONS.map((o) => (
                          <SelectItem key={o.value} value={o.value} className="text-xs py-1 pl-6">
                            {o.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <CustomerStatusBadge status={customer.lead_status} />
                  )}
                </TableCell>
                <TableCell>
                  <div className="flex items-center gap-0.5">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7"
                      onClick={() => onView(customer)}
                      title="Detalii"
                      aria-label="Detalii client"
                    >
                      <Eye className="h-3.5 w-3.5 text-muted-foreground" />
                    </Button>
                    <CustomerActionsDropdown
                      customer={customer}
                      onView={onView}
                      onEdit={onEdit}
                      onDelete={onDelete}
                      onCreateDocument={onCreateDocument}
                      onReserveCar={onReserveCar}
                      onCancelReservation={
                        reservedCarsByCustomer?.has(customer.id) ? onCancelReservation : undefined
                      }
                      reservedCar={reservedCarsByCustomer?.get(customer.id) || null}
                      onCreateTask={onCreateTask}
                      onStatusChange={onStatusChange}
                      onLogCommunication={() => setLogCustomerId(customer.id)}
                      onViewDocuments={onView}
                    />
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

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
