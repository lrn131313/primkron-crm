import { Search, SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import type { AlertsFiltersType } from '@/hooks/useAlertsPaginated';

interface AlertsFiltersProps {
  filters: AlertsFiltersType;
  onFiltersChange: (filters: AlertsFiltersType) => void;
}

export const AlertsFilters = ({ filters, onFiltersChange }: AlertsFiltersProps) => {
  const [searchValue, setSearchValue] = useState(filters.search || '');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  // Debounce search — 300ms, identical to CustomersFilters
  useEffect(() => {
    const timeoutId = setTimeout(() => {
      if (searchValue !== (filters.search ?? '')) {
        onFiltersChange({ ...filters, search: searchValue || undefined });
      }
    }, 300);
    return () => clearTimeout(timeoutId);
  }, [searchValue]);

  const hasActiveFilters =
    !!filters.search || !!filters.documentType || !!filters.carStatus || !!filters.severity;

  const activeFilterCount = [
    !!filters.documentType,
    !!filters.carStatus,
    !!filters.severity,
  ].filter(Boolean).length;

  const resetFilters = () => {
    setSearchValue('');
    onFiltersChange({});
  };

  const handleDocTypeChange = (value: string) => {
    onFiltersChange({
      ...filters,
      documentType: value === 'all' ? undefined : (value as 'ITP' | 'RCA'),
    });
  };

  const handleCarStatusChange = (value: string) => {
    onFiltersChange({
      ...filters,
      carStatus: value === 'all' ? undefined : (value as 'in_stock' | 'sold'),
    });
  };

  return (
    <div className="space-y-2">
      {/* Mobile/Tablet */}
      <div className="lg:hidden space-y-2">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Caută mașină, VIN, nr. stoc, client..."
            value={searchValue}
            onChange={(e) => setSearchValue(e.target.value)}
            className="pl-9 h-8"
          />
        </div>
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
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-muted-foreground">Tip document</p>
                <Select
                  value={filters.documentType ?? 'all'}
                  onValueChange={handleDocTypeChange}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">ITP / RCA</SelectItem>
                    <SelectItem value="ITP">ITP</SelectItem>
                    <SelectItem value="RCA">RCA</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-medium text-muted-foreground">Status mașină</p>
                <Select
                  value={filters.carStatus ?? 'all'}
                  onValueChange={handleCarStatusChange}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Toate</SelectItem>
                    <SelectItem value="in_stock">În stoc</SelectItem>
                    <SelectItem value="sold">Vândută</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {hasActiveFilters && (
                <Button variant="secondary" size="sm" onClick={resetFilters} className="w-full">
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
        <div className="relative flex-1 min-w-[200px] max-w-[250px]">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            placeholder="Caută mașină, VIN, nr. stoc, client..."
            value={searchValue}
            onChange={(e) => setSearchValue(e.target.value)}
            className="pl-8 h-8 text-sm"
          />
        </div>

        <Select
          value={filters.documentType ?? 'all'}
          onValueChange={handleDocTypeChange}
        >
          <SelectTrigger className="w-[140px] text-sm h-8">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all" className="text-sm">ITP / RCA</SelectItem>
            <SelectItem value="ITP" className="text-sm">ITP</SelectItem>
            <SelectItem value="RCA" className="text-sm">RCA</SelectItem>
          </SelectContent>
        </Select>

        <Select
          value={filters.carStatus ?? 'all'}
          onValueChange={handleCarStatusChange}
        >
          <SelectTrigger className="w-[140px] text-sm h-8">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all" className="text-sm">Toate</SelectItem>
            <SelectItem value="in_stock" className="text-sm">În stoc</SelectItem>
            <SelectItem value="sold" className="text-sm">Vândută</SelectItem>
          </SelectContent>
        </Select>

        {hasActiveFilters && (
          <Button variant="ghost" size="sm" onClick={resetFilters} className="text-sm h-8">
            <X className="h-3 w-3 mr-1" />
            Resetează
          </Button>
        )}
      </div>
    </div>
  );
};
