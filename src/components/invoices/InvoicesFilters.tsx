import { ChevronsUpDown, Download, Search, SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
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
import {
  ANAF_STATUSES,
  areFiltreActive,
  type InvoicesFilters as FiltersType,
  INVOICE_TYPES,
} from '@/hooks/useInvoices';
import { useTeamMembers } from '@/hooks/useTeamMembers';
import { cn } from '@/lib/utils';

interface InvoicesFiltersProps {
  filters: FiltersType;
  onFiltersChange: (filters: FiltersType) => void;
  onExport?: () => void;
}

/**
 * Filter bar for the /facturi Emise tab. Mirrors CustomersFilters layout —
 * desktop horizontal toolbar + mobile "Filtre" sheet — adapted for invoice
 * fields (search, type, ANAF status, issue-date range, amount range).
 *
 * All filters are server-applied through `useInvoicesPaginated`. Search +
 * amount inputs debounce locally; date + multi-select commit immediately.
 */
export function InvoicesFilters({ filters, onFiltersChange, onExport }: InvoicesFiltersProps) {
  const [searchValue, setSearchValue] = useState(filters.search || '');
  const [amountMinValue, setAmountMinValue] = useState(filters.amountMin?.toString() || '');
  const [amountMaxValue, setAmountMaxValue] = useState(filters.amountMax?.toString() || '');
  // CustomersFilters precedent: rendering the desktop bar AND the mobile sheet
  // shares state — duplicate popovers fire together. Per-mode open flags fix it.
  const [typeOpen, setTypeOpen] = useState(false);
  const [typeOpenMobile, setTypeOpenMobile] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const [statusOpenMobile, setStatusOpenMobile] = useState(false);
  // Patronul taie lista pe agent. Pe factură „agentul" e cine a emis-o
  // (`created_by`) — nu există altă rubrică de om pe masa asta.
  const [agentOpen, setAgentOpen] = useState(false);
  const [agentOpenMobile, setAgentOpenMobile] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const { members: teamMembers } = useTeamMembers();

  const filtersRef = useRef(filters);
  filtersRef.current = filters;
  const amountMinTimeout = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const amountMaxTimeout = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // Search debounce — 300ms parity with Customer.
  useEffect(() => {
    const id = setTimeout(() => {
      if (searchValue !== (filters.search ?? '')) {
        onFiltersChange({ ...filters, search: searchValue || undefined });
      }
    }, 300);
    return () => clearTimeout(id);
  }, [searchValue, filters, onFiltersChange]);

  const commitAmountMin = (value: string) => {
    setAmountMinValue(value);
    clearTimeout(amountMinTimeout.current);
    amountMinTimeout.current = setTimeout(() => {
      const num = Number.parseFloat(value);
      onFiltersChange({
        ...filtersRef.current,
        amountMin: Number.isNaN(num) ? undefined : num,
      });
    }, 500);
  };

  const commitAmountMax = (value: string) => {
    setAmountMaxValue(value);
    clearTimeout(amountMaxTimeout.current);
    amountMaxTimeout.current = setTimeout(() => {
      const num = Number.parseFloat(value);
      onFiltersChange({
        ...filtersRef.current,
        amountMax: Number.isNaN(num) ? undefined : num,
      });
    }, 500);
  };

  const toggleType = (value: string) => {
    const current = filters.invoiceType || [];
    const next = current.includes(value as (typeof current)[number])
      ? current.filter((t) => t !== value)
      : [...current, value as (typeof current)[number]];
    onFiltersChange({ ...filters, invoiceType: next.length > 0 ? next : undefined });
  };

  const toggleStatus = (value: string) => {
    const current = filters.anafStatus || [];
    const next = current.includes(value as (typeof current)[number])
      ? current.filter((s) => s !== value)
      : [...current, value as (typeof current)[number]];
    onFiltersChange({ ...filters, anafStatus: next.length > 0 ? next : undefined });
  };

  const toggleAgent = (id: string) => {
    const current = filters.agentIds || [];
    const next = current.includes(id) ? current.filter((a) => a !== id) : [...current, id];
    onFiltersChange({ ...filters, agentIds: next.length > 0 ? next : undefined });
  };

  const resetFilters = () => {
    setSearchValue('');
    setAmountMinValue('');
    setAmountMaxValue('');
    onFiltersChange({});
  };

  const selectedTypes = filters.invoiceType || [];
  const selectedStatuses = filters.anafStatus || [];
  const selectedAgents = filters.agentIds || [];

  const getTypeLabel = () => {
    if (selectedTypes.length === 0) return 'Tip';
    if (selectedTypes.length === 1)
      return INVOICE_TYPES.find((t) => t.value === selectedTypes[0])?.label || 'Tip';
    return `${selectedTypes.length} tipuri`;
  };

  const getStatusLabel = () => {
    if (selectedStatuses.length === 0) return 'Status ANAF';
    if (selectedStatuses.length === 1)
      return ANAF_STATUSES.find((s) => s.value === selectedStatuses[0])?.label || 'Status';
    return `${selectedStatuses.length} statusuri`;
  };

  const getAgentLabel = () => {
    if (selectedAgents.length === 0) return 'Agent';
    if (selectedAgents.length === 1)
      return teamMembers.find((m) => m.id === selectedAgents[0])?.full_name || '1 agent';
    return `${selectedAgents.length} agenți`;
  };

  // Aceeași sursă ca mesajul de listă goală din pagină. Ținute separat, cele
  // două au driftat la primul filtru nou.
  const hasActiveFilters = areFiltreActive(filters);

  const activeFilterCount = [
    !!filters.search,
    selectedTypes.length > 0,
    selectedStatuses.length > 0,
    selectedAgents.length > 0,
    !!filters.dateFrom || !!filters.dateTo,
    typeof filters.amountMin === 'number' || typeof filters.amountMax === 'number',
  ].filter(Boolean).length;

  // Count of "advanced" filters surfaced inside the desktop Filtre popover —
  // mirrors Cars/CarsFilters.tsx's `advancedCount` (Perioadă + Min/Max sumă).
  const advancedFilterCount = [
    !!filters.dateFrom || !!filters.dateTo,
    typeof filters.amountMin === 'number' || typeof filters.amountMax === 'number',
  ].filter(Boolean).length;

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
    const typeOpenState = isMobile ? typeOpenMobile : typeOpen;
    const setTypeOpenState = isMobile ? setTypeOpenMobile : setTypeOpen;
    const statusOpenState = isMobile ? statusOpenMobile : statusOpen;
    const setStatusOpenState = isMobile ? setStatusOpenMobile : setStatusOpen;
    const agentOpenState = isMobile ? agentOpenMobile : agentOpen;
    const setAgentOpenState = isMobile ? setAgentOpenMobile : setAgentOpen;

    const typeEl = (
      <Popover open={typeOpenState} onOpenChange={setTypeOpenState}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            size={buttonSize}
            role="combobox"
            className={cn(triggerCls, selectedTypes.length > 0 && 'border-primary/50')}
          >
            {getTypeLabel()}
            <ChevronsUpDown className={chevronCls} />
          </Button>
        </PopoverTrigger>
        <PopoverContent className={popoverCls} align="start">
          <div className="flex flex-col">
            {INVOICE_TYPES.map((type) => (
              <label key={type.value} className={itemCls}>
                <Checkbox
                  checked={selectedTypes.includes(type.value)}
                  onCheckedChange={() => toggleType(type.value)}
                  className={checkboxCls}
                />
                {type.label}
              </label>
            ))}
            {selectedTypes.length > 0 && (
              <>
                <div className="border-t" />
                <button
                  type="button"
                  className={resetCls}
                  onClick={() => {
                    onFiltersChange({ ...filters, invoiceType: undefined });
                    setTypeOpenState(false);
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

    const statusEl = (
      <Popover open={statusOpenState} onOpenChange={setStatusOpenState}>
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
            {ANAF_STATUSES.map((status) => (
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
                    onFiltersChange({ ...filters, anafStatus: undefined });
                    setStatusOpenState(false);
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

    const agentEl = (
      <Popover open={agentOpenState} onOpenChange={setAgentOpenState}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            size={buttonSize}
            role="combobox"
            className={cn(triggerCls, selectedAgents.length > 0 && 'border-primary/50')}
          >
            {getAgentLabel()}
            <ChevronsUpDown className={chevronCls} />
          </Button>
        </PopoverTrigger>
        <PopoverContent className={popoverCls} align="start">
          <div className="flex max-h-[240px] flex-col overflow-y-auto">
            {teamMembers.length === 0 ? (
              <p className="px-2.5 py-2 text-sm text-muted-foreground">Niciun coleg în echipă.</p>
            ) : (
              teamMembers.map((member) => {
                // `htmlFor` + `id`, nu doar o etichetă care înfășoară căsuța:
                // `Checkbox` de la Radix e un buton, iar o etichetă nu se leagă
                // singură de un buton. Fără legătură, cititorul de ecran
                // citește o căsuță fără nume.
                const idCasuta = `${variant}-agent-${member.id}`;
                return (
                  <label key={member.id} htmlFor={idCasuta} className={itemCls}>
                    <Checkbox
                      id={idCasuta}
                      checked={selectedAgents.includes(member.id)}
                      onCheckedChange={() => toggleAgent(member.id)}
                      className={checkboxCls}
                    />
                    {member.full_name}
                  </label>
                );
              })
            )}
            {selectedAgents.length > 0 && (
              <>
                <div className="border-t" />
                <button
                  type="button"
                  className={resetCls}
                  onClick={() => {
                    onFiltersChange({ ...filters, agentIds: undefined });
                    setAgentOpenState(false);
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
    const clearDateRange = () =>
      onFiltersChange({ ...filters, dateFrom: undefined, dateTo: undefined });

    const amountRangeEl = (
      <div className={cn('flex items-center gap-1.5', isMobile ? '' : 'sm:w-[180px]')}>
        <Input
          type="number"
          inputMode="decimal"
          min="0"
          step="0.01"
          placeholder="Min."
          value={amountMinValue}
          onChange={(e) => commitAmountMin(e.target.value)}
          className={cn(
            'h-8 text-sm',
            (typeof filters.amountMin === 'number' || typeof filters.amountMax === 'number') &&
              'border-primary/50'
          )}
          aria-label="Sumă minimă"
        />
        <span className="text-xs text-muted-foreground">–</span>
        <Input
          type="number"
          inputMode="decimal"
          min="0"
          step="0.01"
          placeholder="Max."
          value={amountMaxValue}
          onChange={(e) => commitAmountMax(e.target.value)}
          className={cn(
            'h-8 text-sm',
            (typeof filters.amountMin === 'number' || typeof filters.amountMax === 'number') &&
              'border-primary/50'
          )}
          aria-label="Sumă maximă"
        />
      </div>
    );

    if (isMobile) {
      return (
        <>
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-muted-foreground">Tip factură</label>
            {typeEl}
          </div>
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-muted-foreground">Status ANAF</label>
            {statusEl}
          </div>
          <div className="space-y-1.5">
            <p className="text-sm font-medium text-muted-foreground">Agent</p>
            {agentEl}
          </div>
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-muted-foreground">Perioada emiterii</label>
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
              {hasDateFilter && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="w-full h-8 text-sm"
                  onClick={clearDateRange}
                >
                  <X className="h-3 w-3 mr-1" /> Șterge perioadă
                </Button>
              )}
            </div>
          </div>
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-muted-foreground">Sumă (RON)</label>
            {amountRangeEl}
          </div>
        </>
      );
    }

    // Desktop layout: inline Tip + Status ANAF (the two everyday filters),
    // plus a "Filtre" popover trigger that holds the advanced ones (Perioadă +
    // Sumă) — mirrors Cars/CarsFilters.tsx advancedFiltersPopover.
    return (
      <>
        {typeEl}
        {statusEl}
        {agentEl}
        <Popover>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              size="sm"
              className={cn('h-8 text-sm gap-1.5', advancedFilterCount > 0 && 'border-primary/50')}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Filtre
              {advancedFilterCount > 0 && (
                <Badge
                  variant="secondary"
                  className="ml-0.5 h-5 w-5 p-0 flex items-center justify-center text-xs rounded-full"
                >
                  {advancedFilterCount}
                </Badge>
              )}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-80 p-0" align="start">
            <div className="p-4 space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">
                  Perioada emiterii
                </label>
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

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">
                  Sumă factură (RON)
                </label>
                <div className="flex gap-2">
                  <Input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.01"
                    placeholder="Min"
                    value={amountMinValue}
                    onChange={(e) => commitAmountMin(e.target.value)}
                    className="h-8 text-sm"
                  />
                  <Input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.01"
                    placeholder="Max"
                    value={amountMaxValue}
                    onChange={(e) => commitAmountMax(e.target.value)}
                    className="h-8 text-sm"
                  />
                </div>
              </div>

              {advancedFilterCount > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="w-full text-sm h-8"
                  onClick={() => {
                    setAmountMinValue('');
                    setAmountMaxValue('');
                    onFiltersChange({
                      ...filters,
                      dateFrom: undefined,
                      dateTo: undefined,
                      amountMin: undefined,
                      amountMax: undefined,
                    });
                  }}
                >
                  <X className="h-3 w-3 mr-1" /> Șterge filtrele avansate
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
            placeholder="Nr. factură sau client..."
            value={searchValue}
            onChange={(e) => setSearchValue(e.target.value)}
            className="pl-9 h-8"
          />
        </div>
        <div className="flex gap-2">
          <Sheet open={mobileFiltersOpen} onOpenChange={setMobileFiltersOpen}>
            <SheetTrigger asChild>
              <Button variant="outline" className="flex-1 h-8">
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
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={resetFilters}
                    className="w-full h-8"
                  >
                    <X className="h-4 w-4 mr-1" />
                    Resetează toate filtrele
                  </Button>
                )}
              </div>
            </SheetContent>
          </Sheet>
          {onExport && (
            <Button
              variant="outline"
              size="icon"
              className="h-8 w-8 shrink-0"
              onClick={onExport}
              title="Export CSV"
              aria-label="Export CSV"
            >
              <Download className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>

      {/* Desktop */}
      <div className="hidden lg:flex lg:flex-wrap gap-2 items-center">
        <div className="relative flex-1 min-w-[180px] max-w-[260px]">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            placeholder="Nr. factură sau client..."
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

        {onExport && (
          <Button variant="outline" size="sm" onClick={onExport} className="ml-auto h-8 text-sm">
            <Download className="h-3.5 w-3.5 mr-1" />
            Export CSV
          </Button>
        )}
      </div>
    </div>
  );
}
