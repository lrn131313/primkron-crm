import {
  ChevronsUpDown,
  Download,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import {
  SERVICE_PRIORITIES,
  SERVICE_STATUSES,
  type ServiceFilters as ServiceFiltersType,
} from '@/hooks/useServiceOrders';
import { cn } from '@/lib/utils';

interface ServiceFiltersProps {
  filters: ServiceFiltersType;
  onFiltersChange: (filters: ServiceFiltersType) => void;
  onExport?: () => void;
  selectedCount?: number;
  onBatchExport?: () => void;
  onBatchStatusChange?: (status: string) => void;
  onBatchDelete?: () => void;
  onClearSelection?: () => void;
}

export function ServiceFilters({
  filters,
  onFiltersChange,
  onExport,
  selectedCount = 0,
  onBatchExport,
  onBatchStatusChange,
  onBatchDelete,
  onClearSelection,
}: ServiceFiltersProps) {
  const [searchValue, setSearchValue] = useState(filters.search || '');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [mobileBatchOpen, setMobileBatchOpen] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const [priorityOpen, setPriorityOpen] = useState(false);

  // Reset mobile batch menu when selection clears
  useEffect(() => {
    if (selectedCount === 0) setMobileBatchOpen(false);
  }, [selectedCount]);

  // Keep ref of latest filters to avoid stale closure in debounce
  const latestFilters = useRef(filters);
  useEffect(() => {
    latestFilters.current = filters;
  }, [filters]);

  // Sync searchValue when filters.search changes externally (e.g. reset from parent)
  useEffect(() => {
    setSearchValue(filters.search || '');
  }, [filters.search]);

  // Debounced search (300ms) — uses ref to avoid overwriting other filter changes
  useEffect(() => {
    const timeoutId = setTimeout(() => {
      if (searchValue !== (latestFilters.current.search || '')) {
        onFiltersChange({ ...latestFilters.current, search: searchValue || undefined });
      }
    }, 300);
    return () => clearTimeout(timeoutId);
  }, [searchValue, onFiltersChange]);

  const selectedStatuses = filters.status || [];
  const selectedPriorities = filters.priority || [];

  const toggleStatus = (value: string) => {
    const next = selectedStatuses.includes(value)
      ? selectedStatuses.filter((s) => s !== value)
      : [...selectedStatuses, value];
    onFiltersChange({ ...filters, status: next.length > 0 ? next : undefined });
  };

  const togglePriority = (value: string) => {
    const next = selectedPriorities.includes(value)
      ? selectedPriorities.filter((p) => p !== value)
      : [...selectedPriorities, value];
    onFiltersChange({ ...filters, priority: next.length > 0 ? next : undefined });
  };

  const resetFilters = () => {
    setSearchValue('');
    onFiltersChange({});
  };

  const hasActiveFilters = !!(
    (filters.status && filters.status.length > 0) ||
    (filters.priority && filters.priority.length > 0) ||
    filters.search
  );

  const activeFilterCount = [
    filters.status && filters.status.length > 0,
    filters.priority && filters.priority.length > 0,
  ].filter(Boolean).length;

  const getStatusLabel = () => {
    if (selectedStatuses.length === 0) return 'Status';
    if (selectedStatuses.length === 1)
      return SERVICE_STATUSES.find((s) => s.value === selectedStatuses[0])?.label || 'Status';
    return `${selectedStatuses.length} statusuri`;
  };

  const getPriorityLabel = () => {
    if (selectedPriorities.length === 0) return 'Prioritate';
    if (selectedPriorities.length === 1)
      return (
        SERVICE_PRIORITIES.find((p) => p.value === selectedPriorities[0])?.label || 'Prioritate'
      );
    return `${selectedPriorities.length} priorități`;
  };

  // Mobile filter controls (inside Sheet)
  const mobileFilterControls = () => (
    <>
      {/* Status */}
      <div className="space-y-1.5">
        <label className="text-xs font-medium text-muted-foreground">Status</label>
        <div className="flex flex-col">
          {SERVICE_STATUSES.map((s) => (
            <button
              key={s.value}
              type="button"
              className="flex items-center gap-2 px-3 py-2 text-sm hover:bg-muted rounded-md transition-colors text-left"
              onClick={() => toggleStatus(s.value)}
            >
              <Checkbox
                checked={selectedStatuses.includes(s.value)}
                className="pointer-events-none"
              />
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {/* Priority */}
      <div className="space-y-1.5">
        <label className="text-xs font-medium text-muted-foreground">Prioritate</label>
        <div className="flex flex-col">
          {SERVICE_PRIORITIES.map((p) => (
            <button
              key={p.value}
              type="button"
              className="flex items-center gap-2 px-3 py-2 text-sm hover:bg-muted rounded-md transition-colors text-left"
              onClick={() => togglePriority(p.value)}
            >
              <Checkbox
                checked={selectedPriorities.includes(p.value)}
                className="pointer-events-none"
              />
              {p.label}
            </button>
          ))}
        </div>
      </div>
    </>
  );

  return (
    <>
      {/* Mobile/Tablet */}
      <div className="lg:hidden space-y-2">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Caută după nr. recepție, client, mașină..."
            value={searchValue}
            onChange={(e) => setSearchValue(e.target.value)}
            className="pl-9"
            aria-label="Căutare"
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

        {/* Mobile batch actions -- FAB bottom-right */}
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
                    {SERVICE_STATUSES.map((s) => (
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
              aria-label={`Acțiuni pentru ${selectedCount} elemente selectate`}
              className="h-14 w-14 rounded-full bg-primary text-primary-foreground shadow-lg flex items-center justify-center text-lg font-bold hover:bg-primary/90 transition-colors"
              onClick={() => setMobileBatchOpen(!mobileBatchOpen)}
            >
              {selectedCount}
            </button>
          </div>
        )}
      </div>

      {/* Desktop */}
      <div className="hidden lg:flex lg:flex-wrap gap-2 items-center">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            placeholder="Caută după nr. recepție, client, mașină..."
            value={searchValue}
            onChange={(e) => setSearchValue(e.target.value)}
            className="pl-8 h-8 text-xs"
            aria-label="Căutare"
          />
        </div>

        {/* Status filter — multi-select Popover */}
        <Popover open={statusOpen} onOpenChange={setStatusOpen}>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              role="combobox"
              size="sm"
              className={cn(
                'sm:w-[160px] justify-between font-normal text-xs h-8',
                selectedStatuses.length > 0 && 'border-primary/50'
              )}
            >
              {getStatusLabel()}
              <ChevronsUpDown className="h-3.5 w-3.5 ml-1.5 shrink-0 opacity-50" />
            </Button>
          </PopoverTrigger>
          <PopoverContent
            className="w-[180px] p-0"
            align="start"
            onCloseAutoFocus={(e) => e.preventDefault()}
          >
            <div className="flex flex-col">
              {SERVICE_STATUSES.map((s) => (
                <button
                  key={s.value}
                  type="button"
                  className="flex items-center gap-2 px-2.5 py-1.5 text-xs hover:bg-muted transition-colors text-left"
                  onClick={() => toggleStatus(s.value)}
                >
                  <Checkbox
                    checked={selectedStatuses.includes(s.value)}
                    className="pointer-events-none h-3.5 w-3.5"
                  />
                  {s.label}
                </button>
              ))}
              {selectedStatuses.length > 0 && (
                <>
                  <div className="border-t" />
                  <button
                    type="button"
                    className="flex items-center gap-2 px-2.5 py-1.5 text-xs text-muted-foreground hover:bg-muted transition-colors"
                    onClick={() => {
                      onFiltersChange({ ...filters, status: undefined });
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

        {/* Priority filter — multi-select Popover */}
        <Popover open={priorityOpen} onOpenChange={setPriorityOpen}>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              role="combobox"
              size="sm"
              className={cn(
                'sm:w-[160px] justify-between font-normal text-xs h-8',
                selectedPriorities.length > 0 && 'border-primary/50'
              )}
            >
              {getPriorityLabel()}
              <ChevronsUpDown className="h-3.5 w-3.5 ml-1.5 shrink-0 opacity-50" />
            </Button>
          </PopoverTrigger>
          <PopoverContent
            className="w-[180px] p-0"
            align="start"
            onCloseAutoFocus={(e) => e.preventDefault()}
          >
            <div className="flex flex-col">
              {SERVICE_PRIORITIES.map((p) => (
                <button
                  key={p.value}
                  type="button"
                  className="flex items-center gap-2 px-2.5 py-1.5 text-xs hover:bg-muted transition-colors text-left"
                  onClick={() => togglePriority(p.value)}
                >
                  <Checkbox
                    checked={selectedPriorities.includes(p.value)}
                    className="pointer-events-none h-3.5 w-3.5"
                  />
                  {p.label}
                </button>
              ))}
              {selectedPriorities.length > 0 && (
                <>
                  <div className="border-t" />
                  <button
                    type="button"
                    className="flex items-center gap-2 px-2.5 py-1.5 text-xs text-muted-foreground hover:bg-muted transition-colors"
                    onClick={() => {
                      onFiltersChange({ ...filters, priority: undefined });
                      setPriorityOpen(false);
                    }}
                  >
                    <X className="h-3 w-3" /> Resetează
                  </button>
                </>
              )}
            </div>
          </PopoverContent>
        </Popover>

        {/* Reset */}
        {hasActiveFilters && (
          <Button variant="ghost" size="sm" onClick={resetFilters}>
            <X className="h-4 w-4 mr-1" />
            Resetează
          </Button>
        )}

        {/* Export / Batch actions -- pushed to the right */}
        {selectedCount > 0 ? (
          <div className="ml-auto flex items-center gap-2 shrink-0">
            <Badge variant="secondary" className="shrink-0 h-9 px-3 flex items-center text-xs">
              {selectedCount} selectați
            </Badge>
            {onBatchStatusChange && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm" className="h-8 w-[155px] text-xs">
                    <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
                    Schimbă status
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-[155px]">
                  {SERVICE_STATUSES.map((s) => (
                    <DropdownMenuItem key={s.value} onClick={() => onBatchStatusChange(s.value)}>
                      {s.label}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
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
    </>
  );
}
