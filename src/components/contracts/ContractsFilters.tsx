import { ChevronsUpDown, Download, Search, SlidersHorizontal, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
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
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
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

const STATUS_OPTIONS = CONTRACT_STATUSES.map((s) => ({ value: s.value, label: s.label }));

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
  const validMembers = (teamMembers || []).filter(
    (m) => m.id && typeof m.id === 'string' && m.id.trim() !== ''
  );

  // Keep ref to latest filters to avoid stale closure in debounce
  const filtersRef = useRef(filters);
  useEffect(() => {
    filtersRef.current = filters;
  }, [filters]);

  // Reset mobile batch menu when selection clears
  useEffect(() => {
    if (selectedCount === 0) setMobileBatchOpen(false);
  }, [selectedCount]);

  // Sync external search changes down to local state
  useEffect(() => {
    if (filters.search !== searchValue) {
      setSearchValue(filters.search || '');
    }
  }, [filters.search, searchValue]);

  // Debounce search
  useEffect(() => {
    const timeoutId = setTimeout(() => {
      if (searchValue !== filtersRef.current.search) {
        onFiltersChange({ ...filtersRef.current, search: searchValue || undefined });
      }
    }, 300);
    return () => clearTimeout(timeoutId);
  }, [searchValue, onFiltersChange]);

  const toggleType = (value: string) => {
    const current = filters.documentTypes || [];
    const next = current.includes(value as ContractType)
      ? current.filter((t) => t !== value)
      : [...current, value as ContractType];
    onFiltersChange({ ...filters, documentTypes: next.length > 0 ? next : undefined });
  };

  const toggleStatus = (value: string) => {
    const current = filters.statuses || [];
    const next = current.includes(value as ContractStatus)
      ? current.filter((s) => s !== value)
      : [...current, value as ContractStatus];
    onFiltersChange({ ...filters, statuses: next.length > 0 ? next : undefined });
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

  const selectedTypes = filters.documentTypes || [];
  const selectedStatuses = filters.statuses || [];
  const selectedAgents = filters.agentIds || [];

  const hasActiveFilters =
    selectedTypes.length > 0 || selectedStatuses.length > 0 || selectedAgents.length > 0;

  const activeFilterCount = [
    selectedTypes.length > 0,
    selectedStatuses.length > 0,
    selectedAgents.length > 0,
  ].filter(Boolean).length;

  const getTypeLabel = () => {
    if (selectedTypes.length === 0) return 'Tip Document';
    if (selectedTypes.length === 1)
      return CONTRACT_TYPES.find((t) => t.value === selectedTypes[0])?.label || 'Toate documentele';
    return `${selectedTypes.length} tipuri`;
  };

  const getStatusLabel = () => {
    if (selectedStatuses.length === 0) return 'Status';
    if (selectedStatuses.length === 1)
      return CONTRACT_STATUSES.find((s) => s.value === selectedStatuses[0])?.label || 'Status';
    return `${selectedStatuses.length} statusuri`;
  };

  const getAgentLabel = () => {
    if (selectedAgents.length === 0) return 'Agent';
    if (selectedAgents.length === 1)
      return validMembers.find((m) => m.id === selectedAgents[0])?.full_name || 'Agent';
    return `${selectedAgents.length} agenți`;
  };

  // Desktop filter controls
  const desktopFilterControls = () => (
    <>
      {/* Status — multi-select */}
      <Popover open={statusOpen} onOpenChange={setStatusOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            role="combobox"
            size="sm"
            className={cn(
              'sm:w-[150px] justify-between font-normal text-xs h-8',
              selectedStatuses.length > 0 && 'border-primary/50'
            )}
          >
            {getStatusLabel()}
            <ChevronsUpDown className="h-3.5 w-3.5 ml-1.5 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[180px] p-0" align="start">
          <div className="flex flex-col">
            {CONTRACT_STATUSES.map((status) => (
              <label
                key={status.value}
                className="flex items-center gap-2 px-2.5 py-1.5 text-xs hover:bg-muted transition-colors text-left cursor-pointer"
              >
                <Checkbox
                  checked={selectedStatuses.includes(status.value)}
                  onCheckedChange={() => toggleStatus(status.value)}
                  className="h-3.5 w-3.5"
                />
                <span className="flex-1">{status.label}</span>
              </label>
            ))}
            {selectedStatuses.length > 0 && (
              <>
                <div className="border-t" />
                <button
                  type="button"
                  className="flex items-center gap-2 px-2.5 py-1.5 text-xs text-muted-foreground hover:bg-muted transition-colors"
                  onClick={() => {
                    onFiltersChange({ ...filters, statuses: undefined });
                    setStatusOpen(false);
                  }}
                >
                  <X className="h-3 w-3" /> Resetează
                </button>
              </>
            )}
          </div>
        </PopoverContent>
      </Popover>

      {/* Document Type — multi-select */}
      <Popover open={typeOpen} onOpenChange={setTypeOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            role="combobox"
            size="sm"
            className={cn(
              'sm:w-[260px] justify-between font-normal text-xs h-8',
              selectedTypes.length > 0 && 'border-primary/50'
            )}
          >
            {getTypeLabel()}
            <ChevronsUpDown className="h-3.5 w-3.5 ml-1.5 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[300px] p-0" align="start">
          <div className="flex flex-col max-h-[320px] overflow-auto">
            {CONTRACT_TYPES.map((type) => (
              <label
                key={type.value}
                className="flex items-center gap-2 px-2.5 py-1.5 text-xs hover:bg-muted transition-colors text-left cursor-pointer"
              >
                <Checkbox
                  checked={selectedTypes.includes(type.value)}
                  onCheckedChange={() => toggleType(type.value)}
                  className="h-3.5 w-3.5"
                />
                <span className="flex-1">{type.label}</span>
              </label>
            ))}
            {selectedTypes.length > 0 && (
              <>
                <div className="border-t" />
                <button
                  type="button"
                  className="flex items-center gap-2 px-2.5 py-1.5 text-xs text-muted-foreground hover:bg-muted transition-colors"
                  onClick={() => {
                    onFiltersChange({ ...filters, documentTypes: undefined });
                    setTypeOpen(false);
                  }}
                >
                  <X className="h-3 w-3" /> Resetează
                </button>
              </>
            )}
          </div>
        </PopoverContent>
      </Popover>

      {/* Agent — multi-select */}
      <Popover open={agentOpen} onOpenChange={setAgentOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            role="combobox"
            size="sm"
            className={cn(
              'sm:w-[170px] justify-between font-normal text-xs h-8',
              selectedAgents.length > 0 && 'border-primary/50'
            )}
          >
            {getAgentLabel()}
            <ChevronsUpDown className="h-3.5 w-3.5 ml-1.5 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[220px] p-0" align="start">
          <div className="flex flex-col max-h-[280px] overflow-auto">
            {validMembers.map((member) => (
              <label
                key={member.id}
                className="flex items-center gap-2 px-2.5 py-1.5 text-xs hover:bg-muted transition-colors text-left cursor-pointer"
              >
                <Checkbox
                  checked={selectedAgents.includes(member.id)}
                  onCheckedChange={() => toggleAgent(member.id)}
                  className="h-3.5 w-3.5"
                />
                <span className="flex-1">{member.full_name || 'Fără nume'}</span>
              </label>
            ))}
            {selectedAgents.length > 0 && (
              <>
                <div className="border-t" />
                <button
                  type="button"
                  className="flex items-center gap-2 px-2.5 py-1.5 text-xs text-muted-foreground hover:bg-muted transition-colors"
                  onClick={() => {
                    onFiltersChange({ ...filters, agentIds: undefined });
                    setAgentOpen(false);
                  }}
                >
                  <X className="h-3 w-3" /> Resetează
                </button>
              </>
            )}
          </div>
        </PopoverContent>
      </Popover>
    </>
  );

  // Mobile filter controls (with labels)
  const mobileFilterControls = () => (
    <>
      {/* Status */}
      <div className="space-y-1.5">
        <label className="text-xs font-medium text-muted-foreground">Status</label>
        <Popover open={mobileStatusOpen} onOpenChange={setMobileStatusOpen}>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              role="combobox"
              className={cn(
                'w-full justify-between font-normal',
                selectedStatuses.length > 0 && 'border-primary/50'
              )}
            >
              {getStatusLabel()}
              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
            <div className="flex flex-col">
              {CONTRACT_STATUSES.map((status) => (
                <button
                  key={status.value}
                  type="button"
                  className="flex items-center gap-2 px-3 py-2 text-sm hover:bg-muted transition-colors text-left"
                  onClick={() => toggleStatus(status.value)}
                >
                  <Checkbox
                    checked={selectedStatuses.includes(status.value)}
                    className="pointer-events-none"
                  />
                  {status.label}
                </button>
              ))}
              {selectedStatuses.length > 0 && (
                <>
                  <div className="border-t" />
                  <button
                    type="button"
                    className="flex items-center gap-2 px-3 py-2 text-sm text-muted-foreground hover:bg-muted transition-colors"
                    onClick={() => {
                      onFiltersChange({ ...filters, statuses: undefined });
                      setMobileStatusOpen(false);
                    }}
                  >
                    <X className="h-3.5 w-3.5" /> Resetează
                  </button>
                </>
              )}
            </div>
          </PopoverContent>
        </Popover>
      </div>

      {/* Document Type */}
      <div className="space-y-1.5">
        <label className="text-xs font-medium text-muted-foreground">Tip document</label>
        <Popover open={mobileTypeOpen} onOpenChange={setMobileTypeOpen}>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              role="combobox"
              className={cn(
                'w-full justify-between font-normal',
                selectedTypes.length > 0 && 'border-primary/50'
              )}
            >
              {getTypeLabel()}
              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
            <div className="flex flex-col max-h-[320px] overflow-auto">
              {CONTRACT_TYPES.map((type) => (
                <button
                  key={type.value}
                  type="button"
                  className="flex items-center gap-2 px-3 py-2 text-sm hover:bg-muted transition-colors text-left"
                  onClick={() => toggleType(type.value)}
                >
                  <Checkbox
                    checked={selectedTypes.includes(type.value)}
                    className="pointer-events-none"
                  />
                  {type.label}
                </button>
              ))}
              {selectedTypes.length > 0 && (
                <>
                  <div className="border-t" />
                  <button
                    type="button"
                    className="flex items-center gap-2 px-3 py-2 text-sm text-muted-foreground hover:bg-muted transition-colors"
                    onClick={() => {
                      onFiltersChange({ ...filters, documentTypes: undefined });
                      setMobileTypeOpen(false);
                    }}
                  >
                    <X className="h-3.5 w-3.5" /> Resetează
                  </button>
                </>
              )}
            </div>
          </PopoverContent>
        </Popover>
      </div>

      {/* Agent */}
      <div className="space-y-1.5">
        <label className="text-xs font-medium text-muted-foreground">Agent</label>
        <Popover open={mobileAgentOpen} onOpenChange={setMobileAgentOpen}>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              role="combobox"
              className={cn(
                'w-full justify-between font-normal',
                selectedAgents.length > 0 && 'border-primary/50'
              )}
            >
              {getAgentLabel()}
              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
            <div className="flex flex-col max-h-[280px] overflow-auto">
              {validMembers.map((member) => (
                <label
                  key={member.id}
                  className="flex items-center gap-2 px-3 py-2 text-sm hover:bg-muted transition-colors text-left cursor-pointer"
                >
                  <Checkbox
                    checked={selectedAgents.includes(member.id)}
                    onCheckedChange={() => toggleAgent(member.id)}
                  />
                  <span className="flex-1">{member.full_name || 'Fără nume'}</span>
                </label>
              ))}
              {selectedAgents.length > 0 && (
                <>
                  <div className="border-t" />
                  <button
                    type="button"
                    className="flex items-center gap-2 px-3 py-2 text-sm text-muted-foreground hover:bg-muted transition-colors"
                    onClick={() => {
                      onFiltersChange({ ...filters, agentIds: undefined });
                      setMobileAgentOpen(false);
                    }}
                  >
                    <X className="h-3.5 w-3.5" /> Resetează
                  </button>
                </>
              )}
            </div>
          </PopoverContent>
        </Popover>
      </div>
    </>
  );

  return (
    <div className="space-y-2">
      {/* Mobile/Tablet: Search full width, then Filtre + Export */}
      <div className="lg:hidden space-y-2">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Caută după număr, client, mașină..."
            value={searchValue}
            onChange={(e) => setSearchValue(e.target.value)}
            className="pl-9"
          />
        </div>
        <div className="space-y-2">
          <Sheet open={mobileFiltersOpen} onOpenChange={setMobileFiltersOpen} modal={false}>
            <SheetTrigger asChild>
              <Button variant="outline" className="w-full">
                <SlidersHorizontal className="h-4 w-4 mr-2" />
                Filtre
                {activeFilterCount > 0 && (
                  <Badge
                    variant="secondary"
                    className="ml-1.5 h-5 w-5 p-0 flex items-center justify-center text-xs rounded-full"
                  >
                    {activeFilterCount}
                  </Badge>
                )}
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-[320px] sm:w-[380px]">
              <SheetHeader>
                <SheetTitle>Filtre</SheetTitle>
              </SheetHeader>
              <div className="mt-6 space-y-4">
                {mobileFilterControls()}
                {hasActiveFilters && (
                  <Button variant="secondary" size="sm" onClick={resetFilters} className="w-full">
                    <X className="h-4 w-4 mr-1" />
                    Resetează toate filtrele
                  </Button>
                )}
              </div>
            </SheetContent>
          </Sheet>

          {selectedCount === 0 && onExport && (
            <Button variant="outline" className="w-full" size="sm" onClick={onExport}>
              <Download className="h-4 w-4 mr-1.5" />
              Export CSV
            </Button>
          )}
        </div>

        {/* Mobile batch actions — FAB bottom-right */}
        {selectedCount > 0 && (
          <div
            className="fixed right-4 z-30 flex flex-col items-end gap-2"
            style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 1.5rem)' }}
          >
            {mobileBatchOpen && (
              <div className="bg-background border rounded-lg shadow-lg p-1.5 flex flex-col gap-0.5 min-w-[170px] max-h-[60vh] overflow-auto overscroll-contain animate-in fade-in-0 zoom-in-95 slide-in-from-bottom-2">
                {onBatchStatusChange && (
                  <>
                    <p className="px-3 pt-1.5 pb-1 text-xs font-medium text-muted-foreground">
                      Schimbă status
                    </p>
                    {STATUS_OPTIONS.map((s) => (
                      <button
                        key={s.value}
                        type="button"
                        className="flex items-center gap-2 px-3 py-1.5 text-sm hover:bg-muted rounded-md transition-colors text-left"
                        onClick={() => {
                          onBatchStatusChange(s.value);
                          setMobileBatchOpen(false);
                        }}
                      >
                        {s.label}
                      </button>
                    ))}
                    <div className="border-t my-1" />
                  </>
                )}
                {onBatchExport && (
                  <button
                    type="button"
                    className="flex items-center gap-2 px-3 py-1.5 text-sm hover:bg-muted rounded-md transition-colors text-left"
                    onClick={() => {
                      onBatchExport();
                      setMobileBatchOpen(false);
                    }}
                  >
                    <Download className="h-3.5 w-3.5" /> Export
                  </button>
                )}
                {onBatchDelete && (
                  <button
                    type="button"
                    className="flex items-center gap-2 px-3 py-1.5 text-sm hover:bg-muted rounded-md transition-colors text-left text-destructive"
                    onClick={() => {
                      onBatchDelete();
                      setMobileBatchOpen(false);
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Șterge
                  </button>
                )}
                <div className="border-t my-1" />
                {onClearSelection && (
                  <button
                    type="button"
                    className="flex items-center gap-2 px-3 py-1.5 text-sm hover:bg-muted rounded-md transition-colors text-left text-muted-foreground"
                    onClick={() => {
                      onClearSelection();
                      setMobileBatchOpen(false);
                    }}
                  >
                    <X className="h-3.5 w-3.5" /> Deselectează
                  </button>
                )}
              </div>
            )}
            <button
              type="button"
              className="h-14 w-14 rounded-full bg-primary text-primary-foreground shadow-lg flex items-center justify-center text-lg font-bold hover:bg-primary/90 transition-colors"
              onClick={() => setMobileBatchOpen(!mobileBatchOpen)}
            >
              {selectedCount}
            </button>
          </div>
        )}
      </div>

      {/* Desktop: Search + filters inline */}
      <div className="hidden lg:flex lg:flex-wrap gap-2 items-center">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            placeholder="Caută după număr, client, mașină..."
            value={searchValue}
            onChange={(e) => setSearchValue(e.target.value)}
            className="pl-8 h-8 text-xs"
          />
        </div>

        {desktopFilterControls()}

        {hasActiveFilters && (
          <Button variant="ghost" size="sm" onClick={resetFilters}>
            <X className="h-4 w-4 mr-1" />
            Resetează
          </Button>
        )}

        {/* Export / Batch actions — pushed to the right */}
        {selectedCount > 0 ? (
          <div className="ml-auto flex items-center gap-2 shrink-0">
            <Badge variant="secondary" className="shrink-0 h-9 px-3 flex items-center text-xs">
              {selectedCount} selectați
            </Badge>
            {onBatchStatusChange && (
              <Select onValueChange={onBatchStatusChange}>
                <SelectTrigger className="h-8 w-[155px] text-xs">
                  <SelectValue placeholder="Schimbă status" />
                </SelectTrigger>
                <SelectContent>
                  {STATUS_OPTIONS.map((s) => (
                    <SelectItem key={s.value} value={s.value} className="text-xs">
                      {s.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            {onBatchDelete && (
              <Button variant="destructive" size="sm" onClick={onBatchDelete}>
                <Trash2 className="h-3.5 w-3.5 mr-1.5" />
                Șterge
              </Button>
            )}
            {onClearSelection && (
              <Button variant="ghost" size="sm" className="px-2" onClick={onClearSelection}>
                <X className="h-4 w-4" />
              </Button>
            )}
            {onBatchExport && (
              <Button variant="outline" size="sm" onClick={onBatchExport}>
                <Download className="h-4 w-4 mr-1.5" />
                Export selectați
              </Button>
            )}
          </div>
        ) : (
          onExport && (
            <Button variant="outline" size="sm" onClick={onExport} className="ml-auto shrink-0">
              <Download className="h-4 w-4 mr-1.5" />
              Export CSV
            </Button>
          )
        )}
      </div>
    </div>
  );
};
