import { CalendarDays, ChevronsUpDown, Search, SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { DatePicker } from '@/components/ui/date-picker';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { RECEIVED_STATUS_LABELS, type ReceivedInvoice } from '@/hooks/useReceivedInvoices';
import { cn } from '@/lib/utils';

export type ReceivedInvoiceStatus = ReceivedInvoice['status'];

export interface ReceivedInvoicesFilterShape {
  /** Substring match on sender_cui, supplier_name, or matched_customer.name. */
  search?: string;
  statuses?: ReceivedInvoiceStatus[];
  /** ISO date (yyyy-mm-dd) inclusive lower bound on anaf_created_at. */
  dateFrom?: string;
  /** ISO date (yyyy-mm-dd) inclusive upper bound on anaf_created_at. */
  dateTo?: string;
}

const STATUS_OPTIONS: { value: ReceivedInvoiceStatus; label: string }[] = (
  ['new', 'downloaded', 'processed', 'ignored', 'error'] as ReceivedInvoiceStatus[]
).map((value) => ({ value, label: RECEIVED_STATUS_LABELS[value] || value }));

interface ReceivedInvoicesFiltersProps {
  filters: ReceivedInvoicesFilterShape;
  onFiltersChange: (filters: ReceivedInvoicesFilterShape) => void;
}

/**
 * Filter bar for the /facturi Primite tab. Same layout as InvoicesFilters
 * (desktop horizontal toolbar + mobile sheet) but slimmer: search +
 * status multi-select + date range on anaf_created_at. All filtering
 * happens client-side in the parent tab via useMemo since
 * useReceivedInvoices returns the full dealership inbox already.
 */
export function ReceivedInvoicesFilters({
  filters,
  onFiltersChange,
}: ReceivedInvoicesFiltersProps) {
  const [searchValue, setSearchValue] = useState(filters.search || '');
  const [statusOpen, setStatusOpen] = useState(false);
  const [statusOpenMobile, setStatusOpenMobile] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  useEffect(() => {
    const id = setTimeout(() => {
      if (searchValue !== (filters.search ?? '')) {
        onFiltersChange({ ...filters, search: searchValue || undefined });
      }
    }, 300);
    return () => clearTimeout(id);
  }, [searchValue, filters, onFiltersChange]);

  const selectedStatuses = filters.statuses || [];

  const toggleStatus = (value: ReceivedInvoiceStatus) => {
    const next = selectedStatuses.includes(value)
      ? selectedStatuses.filter((s) => s !== value)
      : [...selectedStatuses, value];
    onFiltersChange({ ...filters, statuses: next.length > 0 ? next : undefined });
  };

  const resetFilters = () => {
    setSearchValue('');
    onFiltersChange({});
  };

  const hasActiveFilters =
    !!filters.search || selectedStatuses.length > 0 || !!filters.dateFrom || !!filters.dateTo;

  const activeFilterCount = [
    !!filters.search,
    selectedStatuses.length > 0,
    !!filters.dateFrom || !!filters.dateTo,
  ].filter(Boolean).length;

  const getStatusLabel = () => {
    if (selectedStatuses.length === 0) return 'Status';
    if (selectedStatuses.length === 1)
      return STATUS_OPTIONS.find((s) => s.value === selectedStatuses[0])?.label || 'Status';
    return `${selectedStatuses.length} statusuri`;
  };

  const renderFilterControls = (variant: 'desktop' | 'mobile') => {
    const isMobile = variant === 'mobile';
    const triggerCls = isMobile
      ? 'w-full justify-between font-normal h-8 text-sm'
      : 'sm:w-[140px] justify-between font-normal text-sm h-8';
    const chevronCls = isMobile
      ? 'ml-2 h-4 w-4 shrink-0 opacity-50'
      : 'ml-1.5 h-3.5 w-3.5 shrink-0 opacity-50';
    const popoverCls = isMobile ? 'w-[--radix-popover-trigger-width] p-0' : 'w-[200px] p-0';
    const itemCls = isMobile
      ? 'flex items-center gap-2 px-3 py-2 text-sm hover:bg-muted transition-colors cursor-pointer'
      : 'flex items-center gap-2 px-2.5 py-1.5 text-sm hover:bg-muted transition-colors cursor-pointer';
    const resetCls = isMobile
      ? 'flex items-center gap-2 px-3 py-2 text-sm text-muted-foreground hover:bg-muted transition-colors'
      : 'flex items-center gap-2 px-2.5 py-1.5 text-sm text-muted-foreground hover:bg-muted transition-colors';
    const checkboxCls = isMobile ? '' : 'h-3.5 w-3.5';
    const resetIconCls = isMobile ? 'h-3.5 w-3.5' : 'h-3 w-3';
    const buttonSize = isMobile ? undefined : ('sm' as const);
    const openState = isMobile ? statusOpenMobile : statusOpen;
    const setOpenState = isMobile ? setStatusOpenMobile : setStatusOpen;

    const statusEl = (
      <Popover open={openState} onOpenChange={setOpenState}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            size={buttonSize}
            role="combobox"
            className={cn(triggerCls, selectedStatuses.length > 0 && 'border-primary/50')}
          >
            {getStatusLabel()}
            <ChevronsUpDown className={chevronCls} />
          </Button>
        </PopoverTrigger>
        <PopoverContent className={popoverCls} align="start">
          <div className="flex flex-col">
            {STATUS_OPTIONS.map((status) => (
              <label key={status.value} className={itemCls}>
                <Checkbox
                  checked={selectedStatuses.includes(status.value)}
                  onCheckedChange={() => toggleStatus(status.value)}
                  className={checkboxCls}
                />
                {status.label}
              </label>
            ))}
            {selectedStatuses.length > 0 && (
              <>
                <div className="border-t" />
                <button
                  type="button"
                  className={resetCls}
                  onClick={() => {
                    onFiltersChange({ ...filters, statuses: undefined });
                    setOpenState(false);
                  }}
                >
                  <X className={resetIconCls} /> Resetează
                </button>
              </>
            )}
          </div>
        </PopoverContent>
      </Popover>
    );

    const hasDateFilter = !!filters.dateFrom || !!filters.dateTo;
    const dateLabel = (() => {
      if (filters.dateFrom && filters.dateTo) return `${filters.dateFrom} – ${filters.dateTo}`;
      if (filters.dateFrom) return `de la ${filters.dateFrom}`;
      if (filters.dateTo) return `până la ${filters.dateTo}`;
      return '';
    })();
    const clearDateRange = () =>
      onFiltersChange({ ...filters, dateFrom: undefined, dateTo: undefined });

    const dateRangeEl = (
      <Popover>
        <PopoverTrigger asChild>
          <Button
            variant={hasDateFilter ? 'secondary' : 'outline'}
            size="sm"
            className={cn(
              'h-8 gap-1.5 text-sm',
              isMobile ? 'w-full justify-start font-normal' : ''
            )}
          >
            <CalendarDays className="h-3.5 w-3.5" />
            {dateLabel || 'Perioadă'}
            {hasDateFilter && (
              <button
                type="button"
                className="ml-1 cursor-pointer"
                aria-label="Șterge perioada"
                onClick={(e) => {
                  e.stopPropagation();
                  clearDateRange();
                }}
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-3" align="start">
          <div className="space-y-2">
            <div className="space-y-1">
              <label className="text-sm font-medium text-muted-foreground">De la</label>
              <DatePicker
                value={filters.dateFrom || ''}
                onChange={(v) => onFiltersChange({ ...filters, dateFrom: v || undefined })}
                placeholder="De la"
                className="w-[180px] h-8 text-sm"
              />
            </div>
            <div className="space-y-1">
              <label className="text-sm font-medium text-muted-foreground">Până la</label>
              <DatePicker
                value={filters.dateTo || ''}
                onChange={(v) => onFiltersChange({ ...filters, dateTo: v || undefined })}
                placeholder="Până la"
                className="w-[180px] h-8 text-sm"
              />
            </div>
            {hasDateFilter && (
              <Button variant="ghost" size="sm" className="w-full text-sm" onClick={clearDateRange}>
                <X className="h-3 w-3 mr-1" /> Șterge perioadă
              </Button>
            )}
          </div>
        </PopoverContent>
      </Popover>
    );

    if (isMobile) {
      return (
        <>
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-muted-foreground">Status</label>
            {statusEl}
          </div>
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-muted-foreground">Perioada ANAF</label>
            {dateRangeEl}
          </div>
        </>
      );
    }

    // Desktop layout: inline Status, advanced Perioadă moved into a "Filtre"
    // popover trigger to mirror InvoicesFilters / Cars convention.
    const advancedCount = filters.dateFrom || filters.dateTo ? 1 : 0;
    return (
      <>
        {statusEl}
        <Popover>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              size="sm"
              className={cn('h-8 text-sm gap-1.5', advancedCount > 0 && 'border-primary/50')}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Filtre
              {advancedCount > 0 && (
                <Badge
                  variant="secondary"
                  className="ml-0.5 h-5 w-5 p-0 flex items-center justify-center text-xs rounded-full"
                >
                  {advancedCount}
                </Badge>
              )}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-72 p-0" align="start">
            <div className="p-4 space-y-3">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">Perioada ANAF</label>
                <div className="space-y-2">
                  <div className="space-y-1">
                    <label className="text-xs text-muted-foreground">De la</label>
                    <DatePicker
                      value={filters.dateFrom || ''}
                      onChange={(v) => onFiltersChange({ ...filters, dateFrom: v || undefined })}
                      placeholder="Alege data"
                      className="h-8 text-sm w-full"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs text-muted-foreground">Până la</label>
                    <DatePicker
                      value={filters.dateTo || ''}
                      onChange={(v) => onFiltersChange({ ...filters, dateTo: v || undefined })}
                      placeholder="Alege data"
                      className="h-8 text-sm w-full"
                    />
                  </div>
                </div>
              </div>
              {advancedCount > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="w-full text-sm h-8"
                  onClick={() =>
                    onFiltersChange({
                      ...filters,
                      dateFrom: undefined,
                      dateTo: undefined,
                    })
                  }
                >
                  <X className="h-3 w-3 mr-1" /> Șterge perioada
                </Button>
              )}
            </div>
          </PopoverContent>
        </Popover>
      </>
    );
  };

  return (
    <div className="space-y-2">
      {/* Mobile/Tablet */}
      <div className="lg:hidden space-y-2">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="CUI sau nume furnizor..."
            value={searchValue}
            onChange={(e) => setSearchValue(e.target.value)}
            className="pl-9 h-8"
          />
        </div>
        <Sheet open={mobileFiltersOpen} onOpenChange={setMobileFiltersOpen}>
          <SheetTrigger asChild>
            <Button variant="outline" className="w-full h-8">
              <SlidersHorizontal className="h-4 w-4 mr-2" />
              Filtre
              {activeFilterCount > 0 && (
                <Badge
                  variant="secondary"
                  className="ml-1.5 h-5 w-5 p-0 flex items-center justify-center text-sm rounded-full"
                >
                  {activeFilterCount}
                </Badge>
              )}
            </Button>
          </SheetTrigger>
          <SheetContent
            side="right"
            className="w-[320px] sm:w-[380px] p-0 [&>button:last-child]:hidden"
          >
            <SheetHeader className="flex flex-row items-center justify-between px-4 pt-4 pb-2 border-b space-y-0">
              <SheetTitle className="text-sm font-semibold">Filtre</SheetTitle>
              <SheetClose asChild>
                <Button variant="ghost" size="icon" className="h-7 w-7 rounded-full">
                  <X className="h-4 w-4" />
                  <span className="sr-only">Închide</span>
                </Button>
              </SheetClose>
            </SheetHeader>
            <div className="px-4 py-4 space-y-4">
              {renderFilterControls('mobile')}
              {hasActiveFilters && (
                <Button variant="secondary" size="sm" onClick={resetFilters} className="w-full h-8">
                  <X className="h-4 w-4 mr-1" />
                  Resetează toate filtrele
                </Button>
              )}
            </div>
          </SheetContent>
        </Sheet>
      </div>

      {/* Desktop */}
      <div className="hidden lg:flex lg:flex-wrap gap-2 items-center">
        <div className="relative flex-1 min-w-[180px] max-w-[260px]">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            placeholder="CUI sau nume furnizor..."
            value={searchValue}
            onChange={(e) => setSearchValue(e.target.value)}
            className="pl-8 h-8 text-sm"
          />
        </div>

        {renderFilterControls('desktop')}

        {hasActiveFilters && (
          <Button variant="ghost" size="sm" onClick={resetFilters} className="text-sm h-8">
            <X className="h-3 w-3 mr-1" />
            Resetează
          </Button>
        )}
      </div>
    </div>
  );
}

/**
 * Pure helper — apply ReceivedInvoicesFilterShape to a list of
 * received invoices client-side. Mirrors what a server-side WHERE
 * clause would do; kept here so the tab can wrap it in useMemo and
 * we have a single source of truth for filter semantics.
 */
export function applyReceivedInvoicesFilters(
  invoices: ReceivedInvoice[],
  filters: ReceivedInvoicesFilterShape
): ReceivedInvoice[] {
  if (!filters.search && !filters.statuses && !filters.dateFrom && !filters.dateTo) {
    return invoices;
  }
  const needle = filters.search?.trim().toLowerCase();
  return invoices.filter((inv) => {
    if (filters.statuses && filters.statuses.length > 0) {
      if (!filters.statuses.includes(inv.status)) return false;
    }
    if (filters.dateFrom && inv.anaf_created_at) {
      // Compare by ISO yyyy-mm-dd prefix to avoid timezone drift.
      if (inv.anaf_created_at.slice(0, 10) < filters.dateFrom) return false;
    }
    if (filters.dateTo && inv.anaf_created_at) {
      if (inv.anaf_created_at.slice(0, 10) > filters.dateTo) return false;
    }
    if (filters.dateFrom && !inv.anaf_created_at) return false;
    if (filters.dateTo && !inv.anaf_created_at) return false;
    if (needle) {
      const haystack = [
        inv.sender_cui,
        inv.supplier_name,
        inv.matched_customer?.name,
        inv.invoice_number,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(needle)) return false;
    }
    return true;
  });
}
