import { ChevronsUpDown, Download, Search, SlidersHorizontal, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import {
  CUSTOMER_STATUSES,
  type CustomersFilters as FiltersType,
  LEAD_SOURCES,
} from '@/hooks/useCustomers';
import { useTeamMembers } from '@/hooks/useTeamMembers';
import { cn } from '@/lib/utils';
import { CUSTOMER_STATUS_DOT_COLORS as STATUS_DOT_COLORS } from './customer-status';

interface CustomersFiltersProps {
  filters: FiltersType;
  onFiltersChange: (filters: FiltersType) => void;
  onExport?: () => void;
  selectedCount?: number;
  onBatchExport?: () => void;
  onBatchStatusChange?: (status: string) => void;
  onBatchDelete?: () => void;
  onClearSelection?: () => void;
}

const customerTypeOptions = [
  { value: 'individual', label: 'Persoană Fizică' },
  { value: 'business', label: 'Persoană Juridică' },
];

export const CustomersFilters = ({
  filters,
  onFiltersChange,
  onExport,
  selectedCount = 0,
  onBatchExport,
  onBatchStatusChange,
  onBatchDelete,
  onClearSelection,
}: CustomersFiltersProps) => {
  const [searchValue, setSearchValue] = useState(filters.search || '');
  const [statusOpen, setStatusOpen] = useState(false);
  const [sourceOpen, setSourceOpen] = useState(false);
  // renderFilterControls is rendered twice (desktop toolbar + mobile sheet).
  // Without per-mode state, both Popover instances would react to the same
  // open flag and pop up simultaneously — user sees a duplicate dropdown.
  const [statusOpenMobile, setStatusOpenMobile] = useState(false);
  const [sourceOpenMobile, setSourceOpenMobile] = useState(false);
  // Patronul taie lista pe om. Pe client, singurul om pe care îl ştie masa e
  // cine l-a introdus (`added_by`) — de-aia eticheta spune „Introdus de", nu
  // „Agent": un client care sună şi cade pe cine e liber nu e „al" nimănui.
  const [agentOpen, setAgentOpen] = useState(false);
  const [agentOpenMobile, setAgentOpenMobile] = useState(false);
  const { members: teamMembers } = useTeamMembers();
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [mobileBatchOpen, setMobileBatchOpen] = useState(false);

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      if (searchValue !== (filters.search ?? '')) {
        onFiltersChange({ ...filters, search: searchValue || undefined });
      }
    }, 300);
    return () => clearTimeout(timeoutId);
  }, [searchValue, filters, onFiltersChange]);

  const handleTypeChange = (value: string) => {
    onFiltersChange({
      ...filters,
      customerType: value === 'all' ? undefined : (value as 'individual' | 'business'),
    });
  };

  const toggleStatus = (value: string) => {
    const current = filters.leadStatus || [];
    const next = current.includes(value) ? current.filter((s) => s !== value) : [...current, value];
    onFiltersChange({ ...filters, leadStatus: next.length > 0 ? next : undefined });
  };

  const toggleSource = (value: string) => {
    const current = filters.leadSource || [];
    const next = current.includes(value) ? current.filter((s) => s !== value) : [...current, value];
    onFiltersChange({ ...filters, leadSource: next.length > 0 ? next : undefined });
  };

  const toggleAgent = (id: string) => {
    const current = filters.agentIds || [];
    const next = current.includes(id) ? current.filter((a) => a !== id) : [...current, id];
    onFiltersChange({ ...filters, agentIds: next.length > 0 ? next : undefined });
  };

  const resetFilters = () => {
    setSearchValue('');
    onFiltersChange({});
  };

  const hasActiveFilters =
    filters.search ||
    filters.customerType ||
    (filters.leadStatus && filters.leadStatus.length > 0) ||
    (filters.leadSource && filters.leadSource.length > 0) ||
    (filters.agentIds && filters.agentIds.length > 0);

  const activeFilterCount = [
    filters.search,
    filters.customerType,
    filters.leadStatus && filters.leadStatus.length > 0,
    filters.leadSource && filters.leadSource.length > 0,
    filters.agentIds && filters.agentIds.length > 0,
  ].filter(Boolean).length;

  const selectedStatuses = filters.leadStatus || [];
  const selectedSources = filters.leadSource || [];
  const selectedAgents = filters.agentIds || [];

  const getAgentLabel = () => {
    if (selectedAgents.length === 0) return 'Introdus de';
    if (selectedAgents.length === 1)
      return teamMembers.find((m) => m.id === selectedAgents[0])?.full_name || '1 coleg';
    return `${selectedAgents.length} colegi`;
  };

  const getStatusLabel = () => {
    if (selectedStatuses.length === 0) return 'Status';
    if (selectedStatuses.length === 1)
      return CUSTOMER_STATUSES.find((s) => s.value === selectedStatuses[0])?.label || 'Status';
    return `${selectedStatuses.length} statusuri`;
  };

  const getSourceLabel = () => {
    if (selectedSources.length === 0) return 'Sursă';
    if (selectedSources.length === 1) return selectedSources[0];
    return `${selectedSources.length} surse`;
  };

  // Shared filter controls — rendered inline in desktop toolbar and inside mobile sheet.
  const renderFilterControls = (variant: 'desktop' | 'mobile') => {
    const isMobile = variant === 'mobile';
    const triggerCls = isMobile
      ? 'w-full justify-between font-normal h-8 text-sm'
      : 'sm:w-[130px] justify-between font-normal text-sm h-8';
    const chevronCls = isMobile
      ? 'ml-2 h-4 w-4 shrink-0 opacity-50'
      : 'ml-1.5 h-3.5 w-3.5 shrink-0 opacity-50';
    const popoverCls = isMobile ? 'w-[--radix-popover-trigger-width] p-0' : 'w-[180px] p-0';
    const itemCls = isMobile
      ? 'flex items-center gap-2 px-3 py-2 text-sm hover:bg-muted transition-colors cursor-pointer'
      : 'flex items-center gap-2 px-2.5 py-1.5 text-sm hover:bg-muted transition-colors cursor-pointer';
    const resetCls = isMobile
      ? 'flex items-center gap-2 px-3 py-2 text-sm text-muted-foreground hover:bg-muted transition-colors'
      : 'flex items-center gap-2 px-2.5 py-1.5 text-sm text-muted-foreground hover:bg-muted transition-colors';
    const checkboxCls = isMobile ? '' : 'h-3.5 w-3.5';
    const resetIconCls = isMobile ? 'h-3.5 w-3.5' : 'h-3 w-3';
    const buttonSize = isMobile ? undefined : ('sm' as const);
    const statusOpenState = isMobile ? statusOpenMobile : statusOpen;
    const setStatusOpenState = isMobile ? setStatusOpenMobile : setStatusOpen;
    const sourceOpenState = isMobile ? sourceOpenMobile : sourceOpen;
    const setSourceOpenState = isMobile ? setSourceOpenMobile : setSourceOpen;
    const agentOpenState = isMobile ? agentOpenMobile : agentOpen;
    const setAgentOpenState = isMobile ? setAgentOpenMobile : setAgentOpen;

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
            {CUSTOMER_STATUSES.map((status) => (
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
                    onFiltersChange({ ...filters, leadStatus: undefined });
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

    const typeEl = (
      <Select value={filters.customerType || 'all'} onValueChange={handleTypeChange}>
        <SelectTrigger
          className={isMobile ? 'w-full h-8 text-sm' : 'sm:w-[130px] text-sm md:text-sm h-8'}
        >
          <SelectValue placeholder="Tip Client" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all" className={isMobile ? undefined : 'text-sm'}>
            Toate
          </SelectItem>
          {customerTypeOptions.map((option) => (
            <SelectItem
              key={option.value}
              value={option.value}
              className={isMobile ? undefined : 'text-sm'}
            >
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );

    const sourceEl = (
      <Popover open={sourceOpenState} onOpenChange={setSourceOpenState}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            size={buttonSize}
            role="combobox"
            className={cn(triggerCls, selectedSources.length > 0 && 'border-primary/50')}
          >
            {getSourceLabel()}
            <ChevronsUpDown className={chevronCls} />
          </Button>
        </PopoverTrigger>
        <PopoverContent className={popoverCls} align="start">
          <div className="flex flex-col max-h-[280px] overflow-auto">
            {LEAD_SOURCES.map((source) => (
              <label key={source} className={itemCls}>
                <Checkbox
                  checked={selectedSources.includes(source)}
                  onCheckedChange={() => toggleSource(source)}
                  className={checkboxCls}
                />
                {source}
              </label>
            ))}
          </div>
          {selectedSources.length > 0 && (
            <>
              <div className="border-t" />
              <button
                type="button"
                className={cn(resetCls, 'w-full')}
                onClick={() => {
                  onFiltersChange({ ...filters, leadSource: undefined });
                  setSourceOpenState(false);
                }}
              >
                <X className={resetIconCls} /> Resetează
              </button>
            </>
          )}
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
          <div className="flex flex-col max-h-[280px] overflow-auto">
            {teamMembers.length === 0 ? (
              <p className="px-2.5 py-2 text-sm text-muted-foreground">Niciun coleg în echipă.</p>
            ) : (
              teamMembers.map((member) => {
                const idCasuta = `${variant}-client-agent-${member.id}`;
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
          </div>
          {selectedAgents.length > 0 && (
            <>
              <div className="border-t" />
              <button
                type="button"
                className={cn(resetCls, 'w-full')}
                onClick={() => {
                  onFiltersChange({ ...filters, agentIds: undefined });
                  setAgentOpenState(false);
                }}
              >
                <X className={resetIconCls} /> Resetează
              </button>
            </>
          )}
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
            <label className="text-sm font-medium text-muted-foreground">Tip client</label>
            {typeEl}
          </div>
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-muted-foreground">Sursă</label>
            {sourceEl}
          </div>
          <div className="space-y-1.5">
            <p className="text-sm font-medium text-muted-foreground">Introdus de</p>
            {agentEl}
          </div>
        </>
      );
    }

    return (
      <>
        {statusEl}
        {typeEl}
        {sourceEl}
        {agentEl}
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
            placeholder="Nume, email, telefon, CNP/CUI..."
            value={searchValue}
            onChange={(e) => setSearchValue(e.target.value)}
            className="pl-9 h-8"
          />
        </div>
        {/* Row: Filtre + Export icon */}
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

          {selectedCount === 0 && onExport && (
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

        {/* Mobile batch actions — FAB + bottom sheet */}
        {selectedCount > 0 && (
          <>
            {!mobileBatchOpen &&
              createPortal(
                <div
                  className="fixed right-4 z-50 md:hidden"
                  style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 1.5rem)' }}
                >
                  <button
                    type="button"
                    className="h-14 w-14 rounded-full bg-primary text-primary-foreground shadow-lg flex items-center justify-center text-lg font-bold hover:bg-primary/90 transition-colors"
                    aria-label={`Acțiuni pentru ${selectedCount} clienți selectați`}
                    onClick={() => setMobileBatchOpen(true)}
                  >
                    {selectedCount}
                  </button>
                </div>,
                document.body
              )}
            <Sheet open={mobileBatchOpen} onOpenChange={setMobileBatchOpen}>
              <SheetContent
                side="bottom"
                className="rounded-t-xl px-0 pb-[env(safe-area-inset-bottom,0px)]"
                aria-describedby={undefined}
              >
                {/* Drag handle */}
                <div className="mx-auto mt-2 mb-1 h-1.5 w-12 rounded-full bg-muted" />
                {/* Header */}
                <SheetHeader className="px-4 py-3 border-b space-y-0">
                  <SheetTitle className="text-sm font-semibold text-left">
                    {selectedCount} {selectedCount === 1 ? 'client selectat' : 'clienți selectați'}
                  </SheetTitle>
                </SheetHeader>
                {/* Status options */}
                {onBatchStatusChange && (
                  <div className="px-2 pt-2 pb-1">
                    <p className="px-2 py-1 text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
                      Schimbă status
                    </p>
                    {CUSTOMER_STATUSES.map((s) => (
                      <button
                        key={s.value}
                        type="button"
                        aria-label={`Schimbă status în ${s.label}`}
                        className="flex items-center gap-3 w-full px-3 py-2.5 text-sm rounded-md hover:bg-muted transition-colors text-left"
                        onClick={() => {
                          onBatchStatusChange(s.value);
                          setMobileBatchOpen(false);
                        }}
                      >
                        <span
                          className={cn(
                            'h-2 w-2 rounded-full shrink-0',
                            STATUS_DOT_COLORS[s.value] ?? 'bg-muted-foreground'
                          )}
                        />
                        {s.label}
                      </button>
                    ))}
                  </div>
                )}
                {/* Export + Delete */}
                <div className="border-t mx-4" />
                <div className="p-2 grid grid-cols-2 gap-2">
                  {onBatchExport && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-9 text-sm"
                      onClick={() => {
                        onBatchExport();
                        setMobileBatchOpen(false);
                      }}
                    >
                      <Download className="h-3.5 w-3.5 mr-1.5" />
                      Export CSV
                    </Button>
                  )}
                  {onBatchDelete && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-9 text-sm text-destructive hover:text-destructive"
                      onClick={() => {
                        onBatchDelete();
                        setMobileBatchOpen(false);
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5 mr-1.5" />
                      Șterge
                    </Button>
                  )}
                </div>
                {/* Deselect */}
                {onClearSelection && (
                  <div className="px-2 pb-4">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="w-full h-9 text-sm text-muted-foreground"
                      onClick={() => {
                        onClearSelection();
                        setMobileBatchOpen(false);
                      }}
                    >
                      <X className="h-3.5 w-3.5 mr-1.5" />
                      Deselectează tot
                    </Button>
                  </div>
                )}
              </SheetContent>
            </Sheet>
          </>
        )}
      </div>

      {/* Desktop */}
      <div className="hidden lg:flex lg:flex-wrap gap-2 items-center">
        <div className="relative flex-1 min-w-[160px] max-w-[250px]">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            placeholder="Nume, email, telefon, CNP/CUI..."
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

        {/* Export */}
        {onExport && (
          <Button
            variant="outline"
            size="sm"
            onClick={onExport}
            className="ml-auto shrink-0 h-8 text-sm"
          >
            <Download className="h-3.5 w-3.5 mr-1" />
            Export CSV
          </Button>
        )}
      </div>
    </div>
  );
};
