import { ChevronsUpDown, Download, Search, SlidersHorizontal, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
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
  CUSTOMER_STATUSES,
  type CustomersFilters as FiltersType,
  LEAD_SOURCES,
} from '@/hooks/useCustomers';
import { cn } from '@/lib/utils';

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
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [mobileBatchOpen, setMobileBatchOpen] = useState(false);
  const [mobileStatusOpen, setMobileStatusOpen] = useState(false);
  const [mobileSourceOpen, setMobileSourceOpen] = useState(false);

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

  const resetFilters = () => {
    setSearchValue('');
    onFiltersChange({});
  };

  const hasActiveFilters =
    filters.search ||
    filters.customerType ||
    (filters.leadStatus && filters.leadStatus.length > 0) ||
    (filters.leadSource && filters.leadSource.length > 0);

  const activeFilterCount = [
    filters.search,
    filters.customerType,
    filters.leadStatus && filters.leadStatus.length > 0,
    filters.leadSource && filters.leadSource.length > 0,
  ].filter(Boolean).length;

  const selectedStatuses = filters.leadStatus || [];
  const selectedSources = filters.leadSource || [];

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

  // Desktop filter controls
  const desktopFilterControls = () => (
    <>
      {/* Status */}
      <Popover open={statusOpen} onOpenChange={setStatusOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            size="sm"
            role="combobox"
            className={cn(
              'sm:w-[130px] justify-between font-normal text-xs h-8',
              selectedStatuses.length > 0 && 'border-primary/50'
            )}
          >
            {getStatusLabel()}
            <ChevronsUpDown className="ml-1.5 h-3.5 w-3.5 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[180px] p-0" align="start">
          <div className="flex flex-col">
            {CUSTOMER_STATUSES.map((status) => (
              <button
                key={status.value}
                type="button"
                className="flex items-center gap-2 px-2.5 py-1.5 text-xs hover:bg-muted transition-colors text-left"
                onClick={() => toggleStatus(status.value)}
              >
                <Checkbox
                  checked={selectedStatuses.includes(status.value)}
                  className="pointer-events-none h-3.5 w-3.5"
                />
                {status.label}
              </button>
            ))}
            {selectedStatuses.length > 0 && (
              <>
                <div className="border-t" />
                <button
                  type="button"
                  className="flex items-center gap-2 px-2.5 py-1.5 text-xs text-muted-foreground hover:bg-muted transition-colors"
                  onClick={() => {
                    onFiltersChange({ ...filters, leadStatus: undefined });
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

      {/* Customer Type */}
      <Select value={filters.customerType || 'all'} onValueChange={handleTypeChange}>
        <SelectTrigger className="sm:w-[130px] text-xs md:text-xs h-8">
          <SelectValue placeholder="Tip Client" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all" className="text-xs">
            Toate
          </SelectItem>
          {customerTypeOptions.map((option) => (
            <SelectItem key={option.value} value={option.value} className="text-xs">
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {/* Source */}
      <Popover open={sourceOpen} onOpenChange={setSourceOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            size="sm"
            role="combobox"
            className={cn(
              'sm:w-[130px] justify-between font-normal text-xs h-8',
              selectedSources.length > 0 && 'border-primary/50'
            )}
          >
            {getSourceLabel()}
            <ChevronsUpDown className="ml-1.5 h-3.5 w-3.5 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[180px] p-0" align="start">
          <div className="flex flex-col max-h-[280px] overflow-auto">
            {LEAD_SOURCES.map((source) => (
              <button
                key={source}
                type="button"
                className="flex items-center gap-2 px-2.5 py-1.5 text-xs hover:bg-muted transition-colors text-left"
                onClick={() => toggleSource(source)}
              >
                <Checkbox
                  checked={selectedSources.includes(source)}
                  className="pointer-events-none h-3.5 w-3.5"
                />
                {source}
              </button>
            ))}
          </div>
          {selectedSources.length > 0 && (
            <>
              <div className="border-t" />
              <button
                type="button"
                className="flex items-center gap-2 px-2.5 py-1.5 text-xs text-muted-foreground hover:bg-muted transition-colors w-full"
                onClick={() => {
                  onFiltersChange({ ...filters, leadSource: undefined });
                  setSourceOpen(false);
                }}
              >
                <X className="h-3 w-3" /> Resetează
              </button>
            </>
          )}
        </PopoverContent>
      </Popover>
    </>
  );

  // Mobile filter controls (inside Sheet)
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
              {CUSTOMER_STATUSES.map((status) => (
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
                      onFiltersChange({ ...filters, leadStatus: undefined });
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

      {/* Customer Type */}
      <div className="space-y-1.5">
        <label className="text-xs font-medium text-muted-foreground">Tip client</label>
        <Select value={filters.customerType || 'all'} onValueChange={handleTypeChange}>
          <SelectTrigger className="w-full">
            <SelectValue placeholder="Tip Client" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Toate</SelectItem>
            {customerTypeOptions.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Source */}
      <div className="space-y-1.5">
        <label className="text-xs font-medium text-muted-foreground">Sursă</label>
        <Popover open={mobileSourceOpen} onOpenChange={setMobileSourceOpen}>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              role="combobox"
              className={cn(
                'w-full justify-between font-normal',
                selectedSources.length > 0 && 'border-primary/50'
              )}
            >
              {getSourceLabel()}
              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
            <div className="flex flex-col max-h-[280px] overflow-auto">
              {LEAD_SOURCES.map((source) => (
                <button
                  key={source}
                  type="button"
                  className="flex items-center gap-2 px-3 py-2 text-sm hover:bg-muted transition-colors text-left"
                  onClick={() => toggleSource(source)}
                >
                  <Checkbox
                    checked={selectedSources.includes(source)}
                    className="pointer-events-none"
                  />
                  {source}
                </button>
              ))}
            </div>
            {selectedSources.length > 0 && (
              <>
                <div className="border-t" />
                <button
                  type="button"
                  className="flex items-center gap-2 px-3 py-2 text-sm text-muted-foreground hover:bg-muted transition-colors w-full"
                  onClick={() => {
                    onFiltersChange({ ...filters, leadSource: undefined });
                    setMobileSourceOpen(false);
                  }}
                >
                  <X className="h-3.5 w-3.5" /> Resetează
                </button>
              </>
            )}
          </PopoverContent>
        </Popover>
      </div>
    </>
  );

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
                    {CUSTOMER_STATUSES.map((s) => (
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
              aria-label={`Acțiuni pentru ${selectedCount} clienți selectați`}
              onClick={() => setMobileBatchOpen(!mobileBatchOpen)}
            >
              {selectedCount}
            </button>
          </div>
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
            className="pl-8 h-8 text-xs"
          />
        </div>

        {desktopFilterControls()}

        {hasActiveFilters && (
          <Button variant="ghost" size="sm" onClick={resetFilters} className="text-xs h-8">
            <X className="h-3 w-3 mr-1" />
            Resetează
          </Button>
        )}

        {/* Export / Batch actions — pushed to the right */}
        {selectedCount > 0 ? (
          <div className="ml-auto flex items-center gap-2 shrink-0">
            <Badge variant="secondary" className="shrink-0 h-8 px-2.5 flex items-center text-xs">
              {selectedCount} selectați
            </Badge>
            {onBatchStatusChange && (
              <Select onValueChange={onBatchStatusChange}>
                <SelectTrigger className="h-8 w-[140px] text-xs md:text-xs">
                  <SelectValue placeholder="Schimbă status" />
                </SelectTrigger>
                <SelectContent>
                  {CUSTOMER_STATUSES.map((s) => (
                    <SelectItem key={s.value} value={s.value} className="text-xs">
                      {s.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            {onBatchDelete && (
              <Button
                variant="destructive"
                size="sm"
                className="h-8 text-xs"
                onClick={onBatchDelete}
              >
                <Trash2 className="h-3 w-3 mr-1" />
                Șterge
              </Button>
            )}
            {onClearSelection && (
              <Button variant="ghost" size="sm" className="h-8 w-8 px-0" onClick={onClearSelection}>
                <X className="h-3.5 w-3.5" />
              </Button>
            )}
            {onBatchExport && (
              <Button variant="outline" size="sm" className="h-8 text-xs" onClick={onBatchExport}>
                <Download className="h-3.5 w-3.5 mr-1" />
                Export selectați
              </Button>
            )}
          </div>
        ) : (
          onExport && (
            <Button
              variant="outline"
              size="sm"
              onClick={onExport}
              className="ml-auto shrink-0 h-8 text-xs"
            >
              <Download className="h-3.5 w-3.5 mr-1" />
              Export CSV
            </Button>
          )
        )}
      </div>
    </div>
  );
};
