import { ChevronsUpDown, Search, SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { FINANCIAL_STATUSES, type SalesFilters as Filters, SALE_STATUSES } from '@/hooks/useSales';
import { cn } from '@/lib/utils';

interface SalesFiltersProps {
  filters: Filters;
  onFiltersChange: (filters: Filters) => void;
}

export function SalesFilters({ filters, onFiltersChange }: SalesFiltersProps) {
  const [searchValue, setSearchValue] = useState(filters.search || '');
  const [statusOpen, setStatusOpen] = useState(false);
  const [financialOpen, setFinancialOpen] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchValue !== (filters.search ?? '')) {
        onFiltersChange({ ...filters, search: searchValue || undefined });
      }
    }, 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchValue, filters, onFiltersChange]);

  const toggleStatus = (value: string) => {
    const current = filters.status || [];
    const next = current.includes(value) ? current.filter((s) => s !== value) : [...current, value];
    onFiltersChange({ ...filters, status: next.length > 0 ? next : undefined });
  };

  const toggleFinancial = (value: string) => {
    const current = filters.financialStatus || [];
    const next = current.includes(value) ? current.filter((s) => s !== value) : [...current, value];
    onFiltersChange({ ...filters, financialStatus: next.length > 0 ? next : undefined });
  };

  const activeFilterCount = (filters.status?.length || 0) + (filters.financialStatus?.length || 0);

  const hasFilters = activeFilterCount > 0 || filters.search;

  const clearAll = () => {
    setSearchValue('');
    onFiltersChange({});
  };

  // Shared filter content for both desktop and mobile
  const StatusCheckboxes = () => (
    <div className="space-y-1">
      {SALE_STATUSES.map((s) => (
        <label
          key={s.value}
          className="flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-muted/50 cursor-pointer text-sm"
        >
          <Checkbox
            checked={filters.status?.includes(s.value) || false}
            onCheckedChange={() => toggleStatus(s.value)}
          />
          {s.label}
        </label>
      ))}
    </div>
  );

  const FinancialCheckboxes = () => (
    <div className="space-y-1">
      {FINANCIAL_STATUSES.map((s) => (
        <label
          key={s.value}
          className="flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-muted/50 cursor-pointer text-sm"
        >
          <Checkbox
            checked={filters.financialStatus?.includes(s.value) || false}
            onCheckedChange={() => toggleFinancial(s.value)}
          />
          {s.label}
        </label>
      ))}
    </div>
  );

  return (
    <div className="space-y-2">
      <div className="flex flex-col sm:flex-row gap-2">
        {/* Search */}
        <div className="relative flex-1">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Caută client, mașină, VIN..."
            value={searchValue}
            onChange={(e) => setSearchValue(e.target.value)}
            className="pl-9 h-9"
          />
        </div>

        {/* Desktop filters */}
        <div className="hidden sm:flex gap-2">
          {/* Status multi-select */}
          <Popover open={statusOpen} onOpenChange={setStatusOpen}>
            <PopoverTrigger asChild>
              <Button variant="outline" size="sm" className="h-9 gap-1.5">
                Status
                {filters.status?.length ? (
                  <Badge variant="secondary" className="rounded-md ml-1 px-1.5 text-xs">
                    {filters.status.length}
                  </Badge>
                ) : null}
                <ChevronsUpDown className="h-3.5 w-3.5 opacity-50" />
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-[200px] p-2" align="start">
              <StatusCheckboxes />
            </PopoverContent>
          </Popover>

          {/* Financial multi-select */}
          <Popover open={financialOpen} onOpenChange={setFinancialOpen}>
            <PopoverTrigger asChild>
              <Button variant="outline" size="sm" className="h-9 gap-1.5">
                Plată
                {filters.financialStatus?.length ? (
                  <Badge variant="secondary" className="rounded-md ml-1 px-1.5 text-xs">
                    {filters.financialStatus.length}
                  </Badge>
                ) : null}
                <ChevronsUpDown className="h-3.5 w-3.5 opacity-50" />
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-[180px] p-2" align="start">
              <FinancialCheckboxes />
            </PopoverContent>
          </Popover>

          {hasFilters && (
            <Button variant="ghost" size="sm" className="h-9" onClick={clearAll}>
              <X className="h-4 w-4 mr-1" />
              Resetează
            </Button>
          )}
        </div>

        {/* Mobile filter button */}
        <Sheet open={mobileFiltersOpen} onOpenChange={setMobileFiltersOpen}>
          <SheetTrigger asChild>
            <Button variant="outline" size="sm" className="sm:hidden h-9 gap-1.5">
              <SlidersHorizontal className="h-4 w-4" />
              Filtre
              {activeFilterCount > 0 && (
                <Badge variant="secondary" className="rounded-md ml-1 px-1.5 text-xs">
                  {activeFilterCount}
                </Badge>
              )}
            </Button>
          </SheetTrigger>
          <SheetContent side="bottom" className="h-auto max-h-[70vh]">
            <SheetHeader>
              <SheetTitle>Filtre</SheetTitle>
            </SheetHeader>
            <div className="space-y-4 pt-4">
              <div>
                <p className="text-sm font-medium mb-2">Status</p>
                <StatusCheckboxes />
              </div>
              <div>
                <p className="text-sm font-medium mb-2">Plată</p>
                <FinancialCheckboxes />
              </div>
              {hasFilters && (
                <Button variant="outline" className="w-full" onClick={clearAll}>
                  Resetează filtrele
                </Button>
              )}
            </div>
          </SheetContent>
        </Sheet>
      </div>

      {/* Active filter badges */}
      {activeFilterCount > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {filters.status?.map((s) => {
            const label = SALE_STATUSES.find((st) => st.value === s)?.label || s;
            return (
              <Badge
                key={s}
                variant="secondary"
                className={cn('rounded-md gap-1 cursor-pointer hover:bg-destructive/20')}
                onClick={() => toggleStatus(s)}
              >
                {label}
                <X className="h-3 w-3" />
              </Badge>
            );
          })}
          {filters.financialStatus?.map((s) => {
            const label = FINANCIAL_STATUSES.find((st) => st.value === s)?.label || s;
            return (
              <Badge
                key={s}
                variant="secondary"
                className={cn('rounded-md gap-1 cursor-pointer hover:bg-destructive/20')}
                onClick={() => toggleFinancial(s)}
              >
                {label}
                <X className="h-3 w-3" />
              </Badge>
            );
          })}
        </div>
      )}
    </div>
  );
}
