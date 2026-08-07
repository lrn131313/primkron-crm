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
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { type AlertsFiltersType, areFiltreAlerteActive } from '@/hooks/useAlertsPaginated';
import { useTeamMembers } from '@/hooks/useTeamMembers';

interface AlertsFiltersProps {
  filters: AlertsFiltersType;
  onFiltersChange: (filters: AlertsFiltersType) => void;
}

export const AlertsFilters = ({ filters, onFiltersChange }: AlertsFiltersProps) => {
  const [searchValue, setSearchValue] = useState(filters.search || '');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const { members: teamMembers } = useTeamMembers();

  // Debounce search — 300ms, identical to CustomersFilters
  useEffect(() => {
    const timeoutId = setTimeout(() => {
      if (searchValue !== (filters.search ?? '')) {
        onFiltersChange({ ...filters, search: searchValue || undefined });
      }
    }, 300);
    return () => clearTimeout(timeoutId);
  }, [searchValue]);

  const hasActiveFilters = areFiltreAlerteActive(filters);

  const activeFilterCount = [
    !!filters.documentType,
    !!filters.carStatus,
    (filters.agentIds?.length ?? 0) > 0,
  ].filter(Boolean).length;

  // Alerte e o vedere peste `cars`, deci omul e cine a introdus maşina.
  // Eticheta o spune cinstit: „Introdusă de", nu „Agent".
  const handleAgentChange = (value: string) => {
    onFiltersChange({ ...filters, agentIds: value === 'all' ? undefined : [value] });
  };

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
              <div className="space-y-1.5">
                <label className="text-sm font-medium text-muted-foreground">Tip document</label>
                <Select value={filters.documentType ?? 'all'} onValueChange={handleDocTypeChange}>
                  <SelectTrigger className="w-full h-8 text-sm">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all" className="text-sm">
                      ITP / RCA
                    </SelectItem>
                    <SelectItem value="ITP" className="text-sm">
                      ITP
                    </SelectItem>
                    <SelectItem value="RCA" className="text-sm">
                      RCA
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-medium text-muted-foreground">Status mașină</label>
                <Select value={filters.carStatus ?? 'all'} onValueChange={handleCarStatusChange}>
                  <SelectTrigger className="w-full h-8 text-sm">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all" className="text-sm">
                      Toate
                    </SelectItem>
                    <SelectItem value="in_stock" className="text-sm">
                      În stoc
                    </SelectItem>
                    <SelectItem value="sold" className="text-sm">
                      Vândută
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <p className="text-sm font-medium text-muted-foreground">Introdusă de</p>
                <Select value={filters.agentIds?.[0] ?? 'all'} onValueChange={handleAgentChange}>
                  <SelectTrigger className="w-full h-8 text-sm">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all" className="text-sm">
                      Oricine
                    </SelectItem>
                    {teamMembers.map((m) => (
                      <SelectItem key={m.id} value={m.id} className="text-sm">
                        {m.full_name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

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
        <div className="relative flex-1 min-w-[200px] max-w-[250px]">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            placeholder="Caută mașină, VIN, nr. stoc, client..."
            value={searchValue}
            onChange={(e) => setSearchValue(e.target.value)}
            className="pl-8 h-8 text-sm"
          />
        </div>

        <Select value={filters.documentType ?? 'all'} onValueChange={handleDocTypeChange}>
          <SelectTrigger className="w-[140px] text-sm h-8">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all" className="text-sm">
              ITP / RCA
            </SelectItem>
            <SelectItem value="ITP" className="text-sm">
              ITP
            </SelectItem>
            <SelectItem value="RCA" className="text-sm">
              RCA
            </SelectItem>
          </SelectContent>
        </Select>

        <Select value={filters.carStatus ?? 'all'} onValueChange={handleCarStatusChange}>
          <SelectTrigger className="w-[140px] text-sm h-8">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all" className="text-sm">
              Toate
            </SelectItem>
            <SelectItem value="in_stock" className="text-sm">
              În stoc
            </SelectItem>
            <SelectItem value="sold" className="text-sm">
              Vândută
            </SelectItem>
          </SelectContent>
        </Select>

        <Select value={filters.agentIds?.[0] ?? 'all'} onValueChange={handleAgentChange}>
          <SelectTrigger className="w-[160px] text-sm h-8">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all" className="text-sm">
              Introdusă de oricine
            </SelectItem>
            {teamMembers.map((m) => (
              <SelectItem key={m.id} value={m.id} className="text-sm">
                {m.full_name}
              </SelectItem>
            ))}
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
