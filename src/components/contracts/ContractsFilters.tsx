import {
  CalendarDays,
  ChevronsUpDown,
  Download,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { DatePicker } from '@/components/ui/date-picker';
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
  CONTRACT_STATUSES,
  CONTRACT_TYPES,
  type ContractFilters,
  type ContractStatus,
  type ContractType,
} from '@/hooks/useContracts';
import { useTeamMembers } from '@/hooks/useTeamMembers';
import { cn } from '@/lib/utils';

interface ContractsFiltersProps {
  filters: ContractFilters;
  onFiltersChange: (filters: ContractFilters) => void;
  onExport?: () => void;
  selectedCount?: number;
  onBatchExport?: () => void;
  onBatchStatusChange?: (status: string) => void;
  onBatchDelete?: () => void;
  onClearSelection?: () => void;
}

interface MultiSelectPopoverProps {
  label: string;
  items: { value: string; label: string }[];
  selected: string[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onToggle: (value: string) => void;
  onReset: () => void;
  width?: string;
  mobileWidth?: string;
}

const MultiSelectPopover = ({
  label,
  items,
  selected,
  open,
  onOpenChange,
  onToggle,
  onReset,
  width = 'sm:w-[150px]',
  mobileWidth,
}: MultiSelectPopoverProps) => (
  <Popover open={open} onOpenChange={onOpenChange}>
    <PopoverTrigger asChild>
      <Button
        variant="outline"
        role="combobox"
        size="sm"
        className={cn(
          mobileWidth || width,
          'justify-between font-normal text-sm h-8',
          selected.length > 0 && 'border-primary/50'
        )}
      >
        {/* Un singur tip selectat → eticheta lui întreagă („Anexa 2 — Acord
            prelucrare date (GDPR)") e mai lungă decât butonul. Se taie cu „…",
            nu se lasă să curgă peste marginea butonului. `min-w-0` e
            obligatoriu: fără el, copilul unui flex nu se micșorează sub
            lățimea textului, și `truncate` n-are ce tăia. */}
        <span className="truncate min-w-0">{label}</span>
        <ChevronsUpDown
          className={cn('shrink-0 opacity-50', mobileWidth ? 'ml-2 h-4 w-4' : 'h-3.5 w-3.5 ml-1.5')}
        />
      </Button>
    </PopoverTrigger>
    <PopoverContent
      className={cn(
        mobileWidth
          ? 'w-[--radix-popover-trigger-width]'
          : // Lista se lățește cât are nevoie, pornind de la lățimea
            // butonului. Fixată la 180px, „Anexa 2 — Acord prelucrare date
            // (GDPR)" se rupea pe trei rânduri și lista devenea greu de citit.
            // Plafonul ține popover-ul în ecran pe laptopuri înguste.
            'w-auto min-w-[--radix-popover-trigger-width] max-w-[min(24rem,calc(100vw-2rem))]',
        'p-0'
      )}
      align="start"
    >
      <div className="flex flex-col max-h-[280px] overflow-auto">
        {items.map((item) => (
          <label
            key={item.value}
            className={cn(
              'flex items-center gap-2 hover:bg-muted transition-colors cursor-pointer',
              mobileWidth ? 'px-3 py-2 text-sm' : 'px-2.5 py-1.5 text-sm'
            )}
          >
            <Checkbox
              checked={selected.includes(item.value)}
              onCheckedChange={() => onToggle(item.value)}
              className={cn('shrink-0', !mobileWidth && 'h-3.5 w-3.5')}
            />
            {/* Pe desktop lista se lățește după text, deci nu rupem rândul.
                Pe mobil lățimea e impusă de buton, deci textul TREBUIE să se
                poată rupe — altfel iese din ecran. */}
            <span className={cn(!mobileWidth && 'whitespace-nowrap')}>{item.label}</span>
          </label>
        ))}
      </div>
      {selected.length > 0 && (
        <>
          <div className="border-t" />
          <button
            type="button"
            className={cn(
              'flex items-center gap-2 text-muted-foreground hover:bg-muted transition-colors w-full',
              mobileWidth ? 'px-3 py-2 text-sm' : 'px-2.5 py-1.5 text-sm'
            )}
            onClick={() => {
              onReset();
              onOpenChange(false);
            }}
          >
            <X className={mobileWidth ? 'h-3.5 w-3.5' : 'h-3 w-3'} /> Resetează
          </button>
        </>
      )}
    </PopoverContent>
  </Popover>
);

export const ContractsFilters = ({
  filters,
  onFiltersChange,
  onExport,
  selectedCount = 0,
  onBatchExport,
  onBatchStatusChange,
  onBatchDelete,
  onClearSelection,
}: ContractsFiltersProps) => {
  const [searchValue, setSearchValue] = useState(filters.search || '');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [mobileBatchOpen, setMobileBatchOpen] = useState(false);
  const [typeOpen, setTypeOpen] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const [agentOpen, setAgentOpen] = useState(false);
  const [mobileTypeOpen, setMobileTypeOpen] = useState(false);
  const [mobileStatusOpen, setMobileStatusOpen] = useState(false);
  const [mobileAgentOpen, setMobileAgentOpen] = useState(false);
  const { members: teamMembers } = useTeamMembers();

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      if (searchValue !== (filters.search ?? '')) {
        onFiltersChange({ ...filters, search: searchValue || undefined });
      }
    }, 300);
    return () => clearTimeout(timeoutId);
  }, [searchValue, filters, onFiltersChange]);

  const validMembers = (teamMembers || []).filter(
    (member) => member.id && typeof member.id === 'string' && member.id.trim() !== ''
  );

  const selectedTypes = filters.documentTypes || [];
  const selectedStatuses = filters.statuses || [];
  const selectedAgents = filters.agentIds || [];

  const hasDateFilter = !!filters.dateFrom || !!filters.dateTo;
  const dateLabel = hasDateFilter
    ? `${filters.dateFrom || '...'} → ${filters.dateTo || '...'}`
    : null;

  const clearDateRange = () => {
    onFiltersChange({ ...filters, dateFrom: undefined, dateTo: undefined });
  };

  const hasActiveFilters =
    !!filters.search ||
    hasDateFilter ||
    selectedTypes.length > 0 ||
    selectedStatuses.length > 0 ||
    selectedAgents.length > 0;

  const activeFilterCount = [
    selectedTypes.length > 0,
    selectedStatuses.length > 0,
    selectedAgents.length > 0,
    filters.dateFrom || filters.dateTo,
  ].filter(Boolean).length;

  const resetFilters = () => {
    setSearchValue('');
    onFiltersChange({});
  };

  const toggleType = (value: string) => {
    const current = selectedTypes;
    const next = current.includes(value as ContractType)
      ? current.filter((t) => t !== value)
      : [...current, value];
    onFiltersChange({
      ...filters,
      documentTypes: next.length > 0 ? (next as ContractType[]) : undefined,
    });
  };

  const toggleStatus = (value: string) => {
    const current = selectedStatuses;
    const next = current.includes(value as ContractStatus)
      ? current.filter((s) => s !== value)
      : [...current, value];
    onFiltersChange({
      ...filters,
      statuses: next.length > 0 ? (next as ContractStatus[]) : undefined,
    });
  };

  const toggleAgent = (id: string) => {
    const current = selectedAgents;
    const next = current.includes(id) ? current.filter((a) => a !== id) : [...current, id];
    onFiltersChange({ ...filters, agentIds: next.length > 0 ? next : undefined });
  };

  const getTypeLabel = () => {
    if (selectedTypes.length === 0) return 'Tip Document';
    if (selectedTypes.length === 1) {
      return CONTRACT_TYPES.find((t) => t.value === selectedTypes[0])?.label || 'Tip Document';
    }
    return `${selectedTypes.length} tipuri`;
  };

  const getStatusLabel = () => {
    if (selectedStatuses.length === 0) return 'Status';
    if (selectedStatuses.length === 1) {
      return CONTRACT_STATUSES.find((s) => s.value === selectedStatuses[0])?.label || 'Status';
    }
    return `${selectedStatuses.length} statusuri`;
  };

  const getAgentLabel = () => {
    if (selectedAgents.length === 0) return 'Agent';
    if (selectedAgents.length === 1) {
      return validMembers.find((m) => m.id === selectedAgents[0])?.full_name || 'Agent';
    }
    return `${selectedAgents.length} agenți`;
  };

  const desktopFilterControls = () => (
    <>
      <MultiSelectPopover
        open={statusOpen}
        onOpenChange={setStatusOpen}
        label={getStatusLabel()}
        items={CONTRACT_STATUSES.map((status) => ({ value: status.value, label: status.label }))}
        selected={selectedStatuses}
        onToggle={toggleStatus}
        onReset={() => onFiltersChange({ ...filters, statuses: undefined })}
        width="sm:w-[140px]"
      />

      <MultiSelectPopover
        open={typeOpen}
        onOpenChange={setTypeOpen}
        label={getTypeLabel()}
        items={CONTRACT_TYPES.map((type) => ({ value: type.value, label: type.label }))}
        selected={selectedTypes}
        onToggle={toggleType}
        onReset={() => onFiltersChange({ ...filters, documentTypes: undefined })}
        width="sm:w-[220px]"
      />

      <MultiSelectPopover
        open={agentOpen}
        onOpenChange={setAgentOpen}
        label={getAgentLabel()}
        items={validMembers.map((member) => ({ value: member.id, label: member.full_name }))}
        selected={selectedAgents}
        onToggle={toggleAgent}
        onReset={() => onFiltersChange({ ...filters, agentIds: undefined })}
        width="sm:w-[150px]"
      />

      {/* D-U4: Perioadă popover button — Test Drive / Tasks parity. */}
      <Popover>
        <PopoverTrigger asChild>
          <Button
            variant={hasDateFilter ? 'secondary' : 'outline'}
            size="sm"
            className="h-8 gap-1.5 text-sm"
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
        <PopoverContent className="w-72 p-3" align="start">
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
              <Button variant="ghost" size="sm" className="w-full text-sm" onClick={clearDateRange}>
                <X className="h-3 w-3 mr-1" /> Șterge perioadă
              </Button>
            )}
          </div>
        </PopoverContent>
      </Popover>
    </>
  );

  const mobileFilterControls = () => (
    <>
      <div className="space-y-1.5">
        <label className="text-sm font-medium text-muted-foreground">Status</label>
        <MultiSelectPopover
          open={mobileStatusOpen}
          onOpenChange={setMobileStatusOpen}
          label={getStatusLabel()}
          items={CONTRACT_STATUSES.map((status) => ({ value: status.value, label: status.label }))}
          selected={selectedStatuses}
          onToggle={toggleStatus}
          onReset={() => onFiltersChange({ ...filters, statuses: undefined })}
          mobileWidth="w-full"
        />
      </div>

      <div className="space-y-1.5">
        <label className="text-sm font-medium text-muted-foreground">Tip document</label>
        <MultiSelectPopover
          open={mobileTypeOpen}
          onOpenChange={setMobileTypeOpen}
          label={getTypeLabel()}
          items={CONTRACT_TYPES.map((type) => ({ value: type.value, label: type.label }))}
          selected={selectedTypes}
          onToggle={toggleType}
          onReset={() => onFiltersChange({ ...filters, documentTypes: undefined })}
          mobileWidth="w-full"
        />
      </div>

      <div className="space-y-1.5">
        <label className="text-sm font-medium text-muted-foreground">Agent</label>
        <MultiSelectPopover
          open={mobileAgentOpen}
          onOpenChange={setMobileAgentOpen}
          label={getAgentLabel()}
          items={validMembers.map((member) => ({ value: member.id, label: member.full_name }))}
          selected={selectedAgents}
          onToggle={toggleAgent}
          onReset={() => onFiltersChange({ ...filters, agentIds: undefined })}
          mobileWidth="w-full"
        />
      </div>

      <div className="space-y-1.5">
        <label className="text-sm font-medium text-muted-foreground">Perioadă</label>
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
    </>
  );

  return (
    <div className="space-y-2">
      <div className="lg:hidden space-y-2">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Caută după număr, client, mașină..."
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
                {mobileFilterControls()}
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
                    aria-label={`Acțiuni pentru ${selectedCount} documente selectate`}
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
                <div className="mx-auto mt-2 mb-1 h-1.5 w-12 rounded-full bg-muted" />
                <SheetHeader className="px-4 py-3 border-b space-y-0">
                  <SheetTitle className="text-sm font-semibold text-left">
                    {selectedCount}{' '}
                    {selectedCount === 1 ? 'document selectat' : 'documente selectate'}
                  </SheetTitle>
                </SheetHeader>
                {onBatchStatusChange && (
                  <div className="px-2 pt-2 pb-1">
                    <p className="px-2 py-1 text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
                      Schimbă status
                    </p>
                    {CONTRACT_STATUSES.map((status) => (
                      <button
                        key={status.value}
                        type="button"
                        className="flex items-center gap-3 w-full px-3 py-2.5 text-sm rounded-md hover:bg-muted transition-colors text-left"
                        onClick={() => {
                          onBatchStatusChange(status.value);
                          setMobileBatchOpen(false);
                        }}
                      >
                        {status.label}
                      </button>
                    ))}
                  </div>
                )}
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

      <div className="hidden lg:flex lg:flex-wrap gap-2 items-center">
        <div className="relative flex-1 min-w-[160px] max-w-[250px]">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            placeholder="Caută după număr, client, mașină..."
            value={searchValue}
            onChange={(e) => setSearchValue(e.target.value)}
            className="pl-8 h-8 text-sm"
          />
        </div>

        {desktopFilterControls()}

        {hasActiveFilters && (
          <Button variant="ghost" size="sm" onClick={resetFilters} className="text-sm h-8">
            <X className="h-3 w-3 mr-1" />
            Resetează
          </Button>
        )}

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
