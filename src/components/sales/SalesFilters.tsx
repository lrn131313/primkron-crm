import { ChevronsUpDown, Search, SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { FINANCIAL_STATUSES, type SalesFilters as Filters, SALE_STATUSES } from '@/hooks/useSales';
import { useTeamMembers } from '@/hooks/useTeamMembers';
import { cn } from '@/lib/utils';

interface SalesFiltersProps {
  filters: Filters;
  onFiltersChange: (filters: Filters) => void;
}

export function SalesFilters({ filters, onFiltersChange }: SalesFiltersProps) {
  const [searchValue, setSearchValue] = useState(filters.search || '');
  const [statusOpen, setStatusOpen] = useState(false);
  const [financialOpen, setFinancialOpen] = useState(false);
  const [agentOpen, setAgentOpen] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [mobileStatusOpen, setMobileStatusOpen] = useState(false);
  const [mobileFinancialOpen, setMobileFinancialOpen] = useState(false);
  const [mobileAgentOpen, setMobileAgentOpen] = useState(false);
  const { members } = useTeamMembers();

  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchValue !== (filters.search ?? '')) {
        onFiltersChange({ ...filters, search: searchValue || undefined });
      }
    }, 300);
    return () => clearTimeout(timer);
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
    (filters.status && filters.status.length > 0) ||
    (filters.financialStatus && filters.financialStatus.length > 0) ||
    (filters.agentIds && filters.agentIds.length > 0);

  const activeFilterCount = [
    filters.status && filters.status.length > 0,
    filters.financialStatus && filters.financialStatus.length > 0,
    filters.agentIds && filters.agentIds.length > 0,
  ].filter(Boolean).length;

  const selectedStatuses = filters.status || [];
  const selectedFinancial = filters.financialStatus || [];
  const selectedAgents = filters.agentIds || [];

  const getStatusLabel = () => {
    if (selectedStatuses.length === 0) return 'Status';
    if (selectedStatuses.length === 1)
      return SALE_STATUSES.find((s) => s.value === selectedStatuses[0])?.label || 'Status';
    return `${selectedStatuses.length} statusuri`;
  };

  const getFinancialLabel = () => {
    if (selectedFinancial.length === 0) return 'Plată';
    if (selectedFinancial.length === 1)
      return FINANCIAL_STATUSES.find((s) => s.value === selectedFinancial[0])?.label || 'Plată';
    return `${selectedFinancial.length} plăți`;
  };

  const getAgentLabel = () => {
    if (selectedAgents.length === 0) return 'Agent';
    if (selectedAgents.length === 1)
      return members.find((m) => m.id === selectedAgents[0])?.full_name || 'Agent';
    return `${selectedAgents.length} agenți`;
  };

  const desktopFilterControls = () => (
    <>
      <Popover open={statusOpen} onOpenChange={setStatusOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            size="sm"
            role="combobox"
            className={cn(
              'sm:w-[150px] justify-between font-normal text-xs h-8',
              selectedStatuses.length > 0 && 'border-primary/50'
            )}
          >
            {getStatusLabel()}
            <ChevronsUpDown className="ml-1.5 h-3.5 w-3.5 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[180px] p-0" align="start">
          <div className="flex flex-col">
            {SALE_STATUSES.map((status) => (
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

      <Popover open={financialOpen} onOpenChange={setFinancialOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            size="sm"
            role="combobox"
            className={cn(
              'sm:w-[140px] justify-between font-normal text-xs h-8',
              selectedFinancial.length > 0 && 'border-primary/50'
            )}
          >
            {getFinancialLabel()}
            <ChevronsUpDown className="ml-1.5 h-3.5 w-3.5 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[180px] p-0" align="start">
          <div className="flex flex-col">
            {FINANCIAL_STATUSES.map((status) => (
              <button
                key={status.value}
                type="button"
                className="flex items-center gap-2 px-2.5 py-1.5 text-xs hover:bg-muted transition-colors text-left"
                onClick={() => toggleFinancial(status.value)}
              >
                <Checkbox
                  checked={selectedFinancial.includes(status.value)}
                  className="pointer-events-none h-3.5 w-3.5"
                />
                {status.label}
              </button>
            ))}
            {selectedFinancial.length > 0 && (
              <>
                <div className="border-t" />
                <button
                  type="button"
                  className="flex items-center gap-2 px-2.5 py-1.5 text-xs text-muted-foreground hover:bg-muted transition-colors"
                  onClick={() => {
                    onFiltersChange({ ...filters, financialStatus: undefined });
                    setFinancialOpen(false);
                  }}
                >
                  <X className="h-3 w-3" /> Resetează
                </button>
              </>
            )}
          </div>
        </PopoverContent>
      </Popover>

      <Popover open={agentOpen} onOpenChange={setAgentOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            size="sm"
            role="combobox"
            className={cn(
              'sm:w-[150px] justify-between font-normal text-xs h-8',
              selectedAgents.length > 0 && 'border-primary/50'
            )}
          >
            {getAgentLabel()}
            <ChevronsUpDown className="ml-1.5 h-3.5 w-3.5 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[180px] p-0" align="start">
          <div className="flex flex-col">
            {members.map((member) => (
              <button
                key={member.id}
                type="button"
                className="flex items-center gap-2 px-2.5 py-1.5 text-xs hover:bg-muted transition-colors text-left"
                onClick={() => toggleAgent(member.id)}
              >
                <Checkbox
                  checked={selectedAgents.includes(member.id)}
                  className="pointer-events-none h-3.5 w-3.5"
                />
                <span className="truncate">{member.full_name}</span>
              </button>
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

  const mobileFilterControls = () => (
    <>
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
              {SALE_STATUSES.map((status) => (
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
            </div>
          </PopoverContent>
        </Popover>
      </div>
      <div className="space-y-1.5">
        <label className="text-xs font-medium text-muted-foreground">Plată</label>
        <Popover open={mobileFinancialOpen} onOpenChange={setMobileFinancialOpen}>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              role="combobox"
              className={cn(
                'w-full justify-between font-normal',
                selectedFinancial.length > 0 && 'border-primary/50'
              )}
            >
              {getFinancialLabel()}
              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
            <div className="flex flex-col">
              {FINANCIAL_STATUSES.map((status) => (
                <button
                  key={status.value}
                  type="button"
                  className="flex items-center gap-2 px-3 py-2 text-sm hover:bg-muted transition-colors text-left"
                  onClick={() => toggleFinancial(status.value)}
                >
                  <Checkbox
                    checked={selectedFinancial.includes(status.value)}
                    className="pointer-events-none"
                  />
                  {status.label}
                </button>
              ))}
            </div>
          </PopoverContent>
        </Popover>
      </div>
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
            <div className="flex flex-col">
              {members.map((member) => (
                <button
                  key={member.id}
                  type="button"
                  className="flex items-center gap-2 px-3 py-2 text-sm hover:bg-muted transition-colors text-left"
                  onClick={() => toggleAgent(member.id)}
                >
                  <Checkbox
                    checked={selectedAgents.includes(member.id)}
                    className="pointer-events-none"
                  />
                  <span className="truncate">{member.full_name}</span>
                </button>
              ))}
            </div>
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
            placeholder="Caută client, mașină, VIN..."
            value={searchValue}
            onChange={(e) => setSearchValue(e.target.value)}
            className="pl-9"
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
      </div>

      {/* Desktop */}
      <div className="hidden lg:flex lg:flex-wrap gap-2 items-center">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            placeholder="Caută client, mașină, VIN..."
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
      </div>
    </div>
  );
}
