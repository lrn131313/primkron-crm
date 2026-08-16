import { ChevronsUpDown, Download, Search, SlidersHorizontal, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { CAR_MAKES } from '@/components/ui/car-make-combobox';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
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
import type { CarAlertFilter, CarsFilters as FiltersType, GrupaVechime } from '@/hooks/useCars';
import { useTeamMembers } from '@/hooks/useTeamMembers';
import { cn } from '@/lib/utils';

/**
 * Aceleaşi patru valori, o singură definiţie: cea din `useCars`, fiindcă acolo
 * se traduc în limba serverului. Două liste identice în două fişiere e felul
 * în care apar, peste şase luni, două liste DIFERITE.
 */
export type AlertFilterType = CarAlertFilter;

export const ALERT_FILTER_OPTIONS: { value: AlertFilterType; label: string }[] = [
  { value: 'itp_expired', label: 'ITP expirat' },
  { value: 'itp_30', label: 'ITP expiră în 30 zile' },
  { value: 'rca_expired', label: 'RCA expirată' },
  { value: 'rca_30', label: 'RCA expiră în 30 zile' },
];

interface CarsFiltersProps {
  filters: FiltersType;
  onFiltersChange: (filters: FiltersType) => void;
  onExport?: () => void;
  selectedCount?: number;
  onBatchExport?: () => void;
  onBatchStatusChange?: (status: string) => void;
  onBatchDelete?: () => void;
  onClearSelection?: () => void;
  alertFilters?: AlertFilterType[];
  onAlertFiltersChange?: (alerts: AlertFilterType[]) => void;
}

const statusOptions = [
  { value: 'available', label: 'Disponibil' },
  { value: 'reserved', label: 'Rezervat' },
  { value: 'in_compliance', label: 'Conformizare' },
  { value: 'in_transit', label: 'Pe drum' },
  { value: 'sold_pending', label: 'Vânzare în curs' },
  { value: 'sold', label: 'Vândut' },
];

/**
 * Grupele de vechime. Valorile trebuie să fie exact cele întoarse de
 * `public.vechime_grupa(cars)` — o literă greşită n-ar da nicio eroare, lista
 * ar ieşi doar goală.
 *
 * ⚠️ Ultima scria „120+ zile" pentru o grupă care începe de fapt la 121, iar
 * graficul de pe tabloul de bord îi zicea, corect, „121+ zile". Aceeaşi grupă,
 * două nume, pe două ecrane.
 */
const ageRangeOptions: { value: GrupaVechime; label: string }[] = [
  { value: '0-30', label: '0-30 zile' },
  { value: '31-60', label: '31-60 zile' },
  { value: '61-90', label: '61-90 zile' },
  { value: '91-120', label: '91-120 zile' },
  { value: '121+', label: '121+ zile' },
];

const conditionOptions = [
  { value: 'new', label: 'Nou' },
  { value: 'used', label: 'Second-hand' },
];

const currentYear = new Date().getFullYear();

export const CarsFilters = ({
  filters,
  onFiltersChange,
  onExport,
  selectedCount = 0,
  onBatchExport,
  onBatchStatusChange,
  onBatchDelete,
  onClearSelection,
  alertFilters = [],
  onAlertFiltersChange,
}: CarsFiltersProps) => {
  const [searchValue, setSearchValue] = useState(filters.search || '');
  const [priceMinValue, setPriceMinValue] = useState(filters.priceMin?.toString() || '');
  const [priceMaxValue, setPriceMaxValue] = useState(filters.priceMax?.toString() || '');
  const [yearFromValue, setYearFromValue] = useState(filters.yearFrom?.toString() || '');
  const [yearToValue, setYearToValue] = useState(filters.yearTo?.toString() || '');
  const [statusOpen, setStatusOpen] = useState(false);
  const [makeOpen, setMakeOpen] = useState(false);
  const [ageOpen, setAgeOpen] = useState(false);
  // Patronul taie stocul pe om. Pe maşină, singurul om pe care îl ştie masa e
  // cine a introdus-o (`added_by`) — de-aia eticheta spune „Introdusă de", nu
  // „Agent": o maşină din curte e a dealershipului, nu a cuiva anume.
  const [agentOpen, setAgentOpen] = useState(false);
  const { members: teamMembers } = useTeamMembers();
  const [alertOpen, setAlertOpen] = useState(false);
  const [makeSearch, setMakeSearch] = useState('');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [mobileBatchOpen, setMobileBatchOpen] = useState(false);

  const priceMinTimeoutRef = useRef<ReturnType<typeof setTimeout>>();
  const priceMaxTimeoutRef = useRef<ReturnType<typeof setTimeout>>();
  const yearFromTimeoutRef = useRef<ReturnType<typeof setTimeout>>();
  const yearToTimeoutRef = useRef<ReturnType<typeof setTimeout>>();
  const filtersRef = useRef(filters);

  useEffect(() => {
    filtersRef.current = filters;
  }, [filters]);

  useEffect(() => {
    return () => {
      clearTimeout(priceMinTimeoutRef.current);
      clearTimeout(priceMaxTimeoutRef.current);
      clearTimeout(yearFromTimeoutRef.current);
      clearTimeout(yearToTimeoutRef.current);
    };
  }, []);

  // Bug 2: Sync searchValue when filters change externally
  useEffect(() => {
    setSearchValue(filters.search || '');
  }, [filters.search]);

  // Bug 2: Search debounce using filtersRef to avoid stale closure
  useEffect(() => {
    const timeoutId = setTimeout(() => {
      const current = searchValue || undefined;
      if (current !== filtersRef.current.search) {
        onFiltersChange({ ...filtersRef.current, search: current });
      }
    }, 300);
    return () => clearTimeout(timeoutId);
  }, [searchValue]);

  // Bug 4: Sync price values when filters change externally
  useEffect(() => {
    setPriceMinValue(filters.priceMin?.toString() || '');
  }, [filters.priceMin]);

  useEffect(() => {
    setPriceMaxValue(filters.priceMax?.toString() || '');
  }, [filters.priceMax]);

  useEffect(() => {
    setYearFromValue(filters.yearFrom?.toString() || '');
  }, [filters.yearFrom]);

  useEffect(() => {
    setYearToValue(filters.yearTo?.toString() || '');
  }, [filters.yearTo]);

  const toggleStatus = (value: string) => {
    const current = filters.status || [];
    const next = current.includes(value) ? current.filter((s) => s !== value) : [...current, value];
    onFiltersChange({ ...filters, status: next.length > 0 ? next : undefined });
  };

  const toggleMake = (value: string) => {
    const current = filters.make || [];
    const next = current.includes(value) ? current.filter((m) => m !== value) : [...current, value];
    onFiltersChange({ ...filters, make: next.length > 0 ? next : undefined });
  };

  const handleConditionChange = (value: string) => {
    onFiltersChange({ ...filters, condition: value === 'all' ? undefined : value });
  };

  // Bug 1: Year inputs with debounce (like price)
  const handleYearFromChange = (value: string) => {
    setYearFromValue(value);
    clearTimeout(yearFromTimeoutRef.current);
    yearFromTimeoutRef.current = setTimeout(() => {
      const num = parseInt(value, 10);
      onFiltersChange({ ...filtersRef.current, yearFrom: Number.isNaN(num) ? undefined : num });
    }, 500);
  };

  const handleYearToChange = (value: string) => {
    setYearToValue(value);
    clearTimeout(yearToTimeoutRef.current);
    yearToTimeoutRef.current = setTimeout(() => {
      const num = parseInt(value, 10);
      onFiltersChange({ ...filtersRef.current, yearTo: Number.isNaN(num) ? undefined : num });
    }, 500);
  };

  const toggleAgeRange = (value: GrupaVechime) => {
    const current = filters.ageRange || [];
    const next = current.includes(value) ? current.filter((a) => a !== value) : [...current, value];
    onFiltersChange({ ...filters, ageRange: next.length > 0 ? next : undefined });
  };

  const toggleAlert = (value: AlertFilterType) => {
    if (!onAlertFiltersChange) return;
    const next = alertFilters.includes(value)
      ? alertFilters.filter((a) => a !== value)
      : [...alertFilters, value];
    onAlertFiltersChange(next);
  };

  const getAlertLabel = () => {
    if (alertFilters.length === 0) return 'ITP/RCA';
    if (alertFilters.length === 1)
      return ALERT_FILTER_OPTIONS.find((a) => a.value === alertFilters[0])?.label || 'ITP/RCA';
    return `${alertFilters.length} selectate`;
  };

  const handlePriceMinChange = (value: string) => {
    setPriceMinValue(value);
    clearTimeout(priceMinTimeoutRef.current);
    priceMinTimeoutRef.current = setTimeout(() => {
      const num = parseInt(value, 10);
      onFiltersChange({ ...filtersRef.current, priceMin: Number.isNaN(num) ? undefined : num });
    }, 500);
  };

  const handlePriceMaxChange = (value: string) => {
    setPriceMaxValue(value);
    clearTimeout(priceMaxTimeoutRef.current);
    priceMaxTimeoutRef.current = setTimeout(() => {
      const num = parseInt(value, 10);
      onFiltersChange({ ...filtersRef.current, priceMax: Number.isNaN(num) ? undefined : num });
    }, 500);
  };

  const resetFilters = () => {
    clearTimeout(priceMinTimeoutRef.current);
    clearTimeout(priceMaxTimeoutRef.current);
    clearTimeout(yearFromTimeoutRef.current);
    clearTimeout(yearToTimeoutRef.current);
    setSearchValue('');
    setPriceMinValue('');
    setPriceMaxValue('');
    setYearFromValue('');
    setYearToValue('');
    onFiltersChange({});
    onAlertFiltersChange?.([]);
  };

  // Bug 3: Use != null instead of truthy checks for numeric filters
  const hasActiveFilters =
    (filters.status && filters.status.length > 0) ||
    filters.condition ||
    (filters.make && filters.make.length > 0) ||
    filters.yearFrom != null ||
    filters.yearTo != null ||
    filters.priceMin != null ||
    filters.priceMax != null ||
    (filters.ageRange && filters.ageRange.length > 0) ||
    (filters.agentIds && filters.agentIds.length > 0) ||
    alertFilters.length > 0;

  const activeFilterCount = [
    filters.status && filters.status.length > 0,
    filters.condition,
    filters.make && filters.make.length > 0,
    filters.yearFrom != null || filters.yearTo != null,
    filters.priceMin != null || filters.priceMax != null,
    filters.ageRange && filters.ageRange.length > 0,
    filters.agentIds && filters.agentIds.length > 0,
    alertFilters.length > 0,
  ].filter(Boolean).length;

  const selectedStatuses = filters.status || [];
  const selectedMakes = filters.make || [];
  const selectedAgents = filters.agentIds || [];

  const toggleAgent = (id: string) => {
    const next = selectedAgents.includes(id)
      ? selectedAgents.filter((a) => a !== id)
      : [...selectedAgents, id];
    onFiltersChange({ ...filters, agentIds: next.length > 0 ? next : undefined });
  };

  const getAgentLabel = () => {
    if (selectedAgents.length === 0) return 'Introdusă de';
    if (selectedAgents.length === 1)
      return teamMembers.find((m) => m.id === selectedAgents[0])?.full_name || '1 coleg';
    return `${selectedAgents.length} colegi`;
  };

  const normalize = (s: string) =>
    s
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  const filteredMakes = makeSearch
    ? CAR_MAKES.filter((make) => normalize(make).includes(normalize(makeSearch)))
    : CAR_MAKES;

  const getStatusLabel = () => {
    if (selectedStatuses.length === 0) return 'Status';
    if (selectedStatuses.length === 1)
      return statusOptions.find((s) => s.value === selectedStatuses[0])?.label || 'Status';
    return `${selectedStatuses.length} statusuri`;
  };

  const getMakeLabel = () => {
    if (selectedMakes.length === 0) return 'Marca';
    if (selectedMakes.length === 1) return selectedMakes[0];
    return `${selectedMakes.length} mărci`;
  };

  const selectedAgeRanges = filters.ageRange || [];
  const getAgeLabel = () => {
    if (selectedAgeRanges.length === 0) return 'În stoc de';
    if (selectedAgeRanges.length === 1)
      return ageRangeOptions.find((a) => a.value === selectedAgeRanges[0])?.label || 'În stoc de';
    return `${selectedAgeRanges.length} perioade`;
  };

  // Advanced filter count (year, price, age, alerts only)
  const advancedCount = [
    filters.yearFrom != null || filters.yearTo != null,
    filters.priceMin != null || filters.priceMax != null,
    filters.condition,
    alertFilters.length > 0,
  ].filter(Boolean).length;

  const resetAdvancedFilters = () => {
    clearTimeout(priceMinTimeoutRef.current);
    clearTimeout(priceMaxTimeoutRef.current);
    clearTimeout(yearFromTimeoutRef.current);
    clearTimeout(yearToTimeoutRef.current);
    setPriceMinValue('');
    setPriceMaxValue('');
    setYearFromValue('');
    setYearToValue('');
    onFiltersChange({
      ...filters,
      yearFrom: undefined,
      yearTo: undefined,
      priceMin: undefined,
      priceMax: undefined,
      condition: undefined,
    });
    onAlertFiltersChange?.([]);
  };

  // Desktop primary filter controls (Status, Marca, În stoc de)
  const primaryFilterControls = () => (
    <>
      {/* Status */}
      <Popover open={statusOpen} onOpenChange={setStatusOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            role="combobox"
            className={cn(
              'sm:w-[140px] justify-between font-normal text-sm h-8',
              selectedStatuses.length > 0 && 'border-primary/50'
            )}
            size="sm"
          >
            {getStatusLabel()}
            <ChevronsUpDown className="h-3.5 w-3.5 ml-1.5 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[180px] p-0" align="start">
          <div className="flex flex-col">
            {statusOptions.map((option) => (
              <div
                key={option.value}
                role="option"
                tabIndex={0}
                className="flex items-center gap-2 px-2.5 py-1.5 text-sm hover:bg-muted transition-colors text-left cursor-pointer"
                onClick={() => toggleStatus(option.value)}
                onKeyDown={(e) =>
                  e.key === 'Enter' || e.key === ' ' ? toggleStatus(option.value) : undefined
                }
              >
                <Checkbox
                  checked={selectedStatuses.includes(option.value)}
                  className="pointer-events-none h-3.5 w-3.5"
                />
                {option.label}
              </div>
            ))}
            {selectedStatuses.length > 0 && (
              <>
                <div className="border-t" />
                <button
                  type="button"
                  className="flex items-center gap-2 px-2.5 py-1.5 text-sm text-muted-foreground hover:bg-muted transition-colors"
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

      {/* Make */}
      <Popover
        open={makeOpen}
        onOpenChange={(open) => {
          setMakeOpen(open);
          if (!open) setMakeSearch('');
        }}
      >
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            role="combobox"
            size="sm"
            className={cn(
              'sm:w-[160px] justify-between font-normal text-sm h-8',
              selectedMakes.length > 0 && 'border-primary/50'
            )}
          >
            {getMakeLabel()}
            <ChevronsUpDown className="h-3.5 w-3.5 ml-1.5 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[220px] p-0" align="start">
          <Command shouldFilter={false}>
            <CommandInput
              placeholder="Caută marca..."
              value={makeSearch}
              onValueChange={setMakeSearch}
            />
            <CommandList>
              <CommandEmpty>Nu s-a găsit nicio marcă.</CommandEmpty>
              <CommandGroup>
                {filteredMakes.map((make) => (
                  <CommandItem key={make} value={make} onSelect={() => toggleMake(make)}>
                    <Checkbox
                      checked={selectedMakes.includes(make)}
                      className="mr-2 pointer-events-none h-3.5 w-3.5"
                    />
                    {make}
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
          {selectedMakes.length > 0 && (
            <>
              <div className="border-t" />
              <button
                type="button"
                className="flex items-center gap-2 px-2.5 py-1.5 text-sm text-muted-foreground hover:bg-muted transition-colors w-full"
                onClick={() => {
                  onFiltersChange({ ...filters, make: undefined });
                  setMakeOpen(false);
                  setMakeSearch('');
                }}
              >
                <X className="h-3 w-3" /> Resetează
              </button>
            </>
          )}
        </PopoverContent>
      </Popover>

      {/* Introdusă de (added_by) */}
      <Popover open={agentOpen} onOpenChange={setAgentOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            role="combobox"
            size="sm"
            className={cn(
              'sm:w-[150px] justify-between font-normal text-sm h-8',
              selectedAgents.length > 0 && 'border-primary/50'
            )}
          >
            {getAgentLabel()}
            <ChevronsUpDown className="h-3.5 w-3.5 ml-1.5 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[190px] p-0" align="start">
          <div className="flex max-h-[240px] flex-col overflow-auto">
            {teamMembers.length === 0 ? (
              <p className="px-2.5 py-2 text-sm text-muted-foreground">Niciun coleg în echipă.</p>
            ) : (
              teamMembers.map((member) => {
                const idCasuta = `masini-agent-${member.id}`;
                return (
                  <label
                    key={member.id}
                    htmlFor={idCasuta}
                    className="flex cursor-pointer items-center gap-2 px-2.5 py-1.5 text-sm transition-colors hover:bg-muted"
                  >
                    <Checkbox
                      id={idCasuta}
                      checked={selectedAgents.includes(member.id)}
                      onCheckedChange={() => toggleAgent(member.id)}
                      className="h-3.5 w-3.5"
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
                  className="flex items-center gap-2 px-2.5 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-muted"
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

      {/* Age Range (În stoc de) */}
      <Popover open={ageOpen} onOpenChange={setAgeOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            role="combobox"
            size="sm"
            className={cn(
              'sm:w-[140px] justify-between font-normal text-sm h-8',
              selectedAgeRanges.length > 0 && 'border-primary/50'
            )}
          >
            {getAgeLabel()}
            <ChevronsUpDown className="h-3.5 w-3.5 ml-1.5 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[180px] p-0" align="start">
          <div className="flex flex-col">
            {ageRangeOptions.map((option) => (
              <div
                key={option.value}
                role="option"
                tabIndex={0}
                className="flex items-center gap-2 px-2.5 py-1.5 text-sm hover:bg-muted transition-colors text-left cursor-pointer"
                onClick={() => toggleAgeRange(option.value)}
                onKeyDown={(e) =>
                  e.key === 'Enter' || e.key === ' ' ? toggleAgeRange(option.value) : undefined
                }
              >
                <Checkbox
                  checked={selectedAgeRanges.includes(option.value)}
                  className="pointer-events-none h-3.5 w-3.5"
                />
                {option.label}
              </div>
            ))}
            {selectedAgeRanges.length > 0 && (
              <>
                <div className="border-t" />
                <button
                  type="button"
                  className="flex items-center gap-2 px-2.5 py-1.5 text-sm text-muted-foreground hover:bg-muted transition-colors"
                  onClick={() => {
                    onFiltersChange({ ...filters, ageRange: undefined });
                    setAgeOpen(false);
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

  // Desktop advanced filters Popover (Year, Price, Age, ITP/RCA)
  const advancedFiltersPopover = () => (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className={cn('h-8 text-sm gap-1.5', advancedCount > 0 && 'border-primary/50')}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          Filtre
          {advancedCount > 0 && (
            <Badge
              variant="secondary"
              className="ml-0.5 h-5 w-5 p-0 flex items-center justify-center text-xs rounded-full"
            >
              {advancedCount}
            </Badge>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80 p-0" align="start">
        <div className="p-4 space-y-4">
          {/* Year Range */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">An fabricație</label>
            <div className="flex gap-2">
              <Input
                type="number"
                placeholder="De la"
                value={yearFromValue}
                onChange={(e) => handleYearFromChange(e.target.value)}
                min={1990}
                max={currentYear}
                className="h-8 text-sm"
              />
              <Input
                type="number"
                placeholder="Până la"
                value={yearToValue}
                onChange={(e) => handleYearToChange(e.target.value)}
                min={1990}
                max={currentYear}
                className="h-8 text-sm"
              />
            </div>
          </div>

          {/* Price Range */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Preț (EUR)</label>
            <div className="flex gap-2">
              <Input
                type="number"
                placeholder="Min"
                value={priceMinValue}
                onChange={(e) => handlePriceMinChange(e.target.value)}
                min={0}
                className="h-8 text-sm"
              />
              <Input
                type="number"
                placeholder="Max"
                value={priceMaxValue}
                onChange={(e) => handlePriceMaxChange(e.target.value)}
                min={0}
                className="h-8 text-sm"
              />
            </div>
          </div>

          {/* Condition (Nou / SH) */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Nou / SH</label>
            <Select value={filters.condition || 'all'} onValueChange={handleConditionChange}>
              <SelectTrigger className="w-full text-sm h-8">
                {filters.condition ? <SelectValue /> : <span>Toate</span>}
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all" className="text-sm">
                  Toate
                </SelectItem>
                {conditionOptions.map((option) => (
                  <SelectItem key={option.value} value={option.value} className="text-sm">
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Alerte ITP/RCA */}
          {onAlertFiltersChange && (
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">Alerte ITP/RCA</label>
              <Popover open={alertOpen} onOpenChange={setAlertOpen}>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    role="combobox"
                    size="sm"
                    className={cn(
                      'w-full justify-between font-normal text-sm h-8',
                      alertFilters.length > 0 && 'border-primary/50'
                    )}
                  >
                    {getAlertLabel()}
                    <ChevronsUpDown className="h-3.5 w-3.5 ml-1.5 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[220px] p-0" align="start">
                  <div className="flex flex-col">
                    {ALERT_FILTER_OPTIONS.map((option) => (
                      <div
                        key={option.value}
                        role="option"
                        tabIndex={0}
                        className="flex items-center gap-2 px-2.5 py-1.5 text-sm hover:bg-muted transition-colors text-left cursor-pointer"
                        onClick={() => toggleAlert(option.value)}
                        onKeyDown={(e) =>
                          e.key === 'Enter' || e.key === ' ' ? toggleAlert(option.value) : undefined
                        }
                      >
                        <Checkbox
                          checked={alertFilters.includes(option.value)}
                          className="pointer-events-none h-3.5 w-3.5"
                        />
                        {option.label}
                      </div>
                    ))}
                    {alertFilters.length > 0 && (
                      <>
                        <div className="border-t" />
                        <button
                          type="button"
                          className="flex items-center gap-2 px-2.5 py-1.5 text-sm text-muted-foreground hover:bg-muted transition-colors"
                          onClick={() => {
                            onAlertFiltersChange([]);
                            setAlertOpen(false);
                          }}
                        >
                          <X className="h-3 w-3" /> Resetează
                        </button>
                      </>
                    )}
                  </div>
                </PopoverContent>
              </Popover>
            </div>
          )}

          {/* Reset advanced filters */}
          {advancedCount > 0 && (
            <Button
              variant="secondary"
              size="sm"
              onClick={resetAdvancedFilters}
              className="w-full h-8 text-sm"
            >
              <X className="h-3 w-3 mr-1" />
              Resetează filtre avansate
            </Button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );

  // Mobile filter controls (inline, no Popovers)
  // Mobile uses same Popover dropdowns but with labels and full width
  const [mobileStatusOpen, setMobileStatusOpen] = useState(false);
  const [mobileMakeOpen, setMobileMakeOpen] = useState(false);
  const [mobileAgeOpen, setMobileAgeOpen] = useState(false);
  const [mobileAlertOpen, setMobileAlertOpen] = useState(false);
  const [mobileMakeSearch, setMobileMakeSearch] = useState('');

  const mobileMakes = mobileMakeSearch
    ? CAR_MAKES.filter((make) => normalize(make).includes(normalize(mobileMakeSearch)))
    : CAR_MAKES;

  const mobileFilterControls = () => (
    <>
      {/* Status */}
      <div className="space-y-1.5">
        <label className="text-sm font-medium text-muted-foreground">Status</label>
        <Popover open={mobileStatusOpen} onOpenChange={setMobileStatusOpen}>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              role="combobox"
              className={cn(
                'w-full justify-between font-normal h-8 text-sm',
                selectedStatuses.length > 0 && 'border-primary/50'
              )}
            >
              {getStatusLabel()}
              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
            <div className="flex flex-col">
              {statusOptions.map((option) => (
                <div
                  key={option.value}
                  role="option"
                  tabIndex={0}
                  className="flex items-center gap-2 px-3 py-2 text-sm hover:bg-muted transition-colors text-left cursor-pointer"
                  onClick={() => toggleStatus(option.value)}
                  onKeyDown={(e) =>
                    e.key === 'Enter' || e.key === ' ' ? toggleStatus(option.value) : undefined
                  }
                >
                  <Checkbox
                    checked={selectedStatuses.includes(option.value)}
                    className="pointer-events-none"
                  />
                  {option.label}
                </div>
              ))}
              {selectedStatuses.length > 0 && (
                <>
                  <div className="border-t" />
                  <button
                    type="button"
                    className="flex items-center gap-2 px-3 py-2 text-sm text-muted-foreground hover:bg-muted transition-colors"
                    onClick={() => {
                      onFiltersChange({ ...filters, status: undefined });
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

      {/* Make */}
      <div className="space-y-1.5">
        <label className="text-sm font-medium text-muted-foreground">Marca</label>
        <Popover
          open={mobileMakeOpen}
          onOpenChange={(open) => {
            setMobileMakeOpen(open);
            if (!open) setMobileMakeSearch('');
          }}
        >
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              role="combobox"
              className={cn(
                'w-full justify-between font-normal h-8 text-sm',
                selectedMakes.length > 0 && 'border-primary/50'
              )}
            >
              {getMakeLabel()}
              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
            <Command shouldFilter={false}>
              <CommandInput
                placeholder="Caută marca..."
                value={mobileMakeSearch}
                onValueChange={setMobileMakeSearch}
              />
              <CommandList>
                <CommandEmpty>Nu s-a găsit nicio marcă.</CommandEmpty>
                <CommandGroup>
                  {mobileMakes.map((make) => (
                    <CommandItem key={make} value={make} onSelect={() => toggleMake(make)}>
                      <Checkbox
                        checked={selectedMakes.includes(make)}
                        className="mr-2 pointer-events-none"
                      />
                      {make}
                    </CommandItem>
                  ))}
                </CommandGroup>
              </CommandList>
            </Command>
            {selectedMakes.length > 0 && (
              <>
                <div className="border-t" />
                <button
                  type="button"
                  className="flex items-center gap-2 px-3 py-2 text-sm text-muted-foreground hover:bg-muted transition-colors w-full"
                  onClick={() => {
                    onFiltersChange({ ...filters, make: undefined });
                    setMobileMakeOpen(false);
                    setMobileMakeSearch('');
                  }}
                >
                  <X className="h-3.5 w-3.5" /> Resetează
                </button>
              </>
            )}
          </PopoverContent>
        </Popover>
      </div>

      {/* Condition */}
      <div className="space-y-1.5">
        <label className="text-sm font-medium text-muted-foreground">Nou / SH</label>
        <Select value={filters.condition || 'all'} onValueChange={handleConditionChange}>
          <SelectTrigger className="w-full h-8 text-sm">
            {filters.condition ? <SelectValue /> : <span>Nou / SH</span>}
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Toate</SelectItem>
            {conditionOptions.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Year Range */}
      <div className="space-y-1.5">
        <label className="text-sm font-medium text-muted-foreground">An fabricație</label>
        <div className="flex gap-2">
          <Input
            type="number"
            placeholder="De la"
            value={yearFromValue}
            onChange={(e) => handleYearFromChange(e.target.value)}
            min={1990}
            max={currentYear}
            className="h-8 text-sm"
          />
          <Input
            type="number"
            placeholder="Până la"
            value={yearToValue}
            onChange={(e) => handleYearToChange(e.target.value)}
            min={1990}
            max={currentYear}
            className="h-8 text-sm"
          />
        </div>
      </div>

      {/* Price Range */}
      <div className="space-y-1.5">
        <label className="text-sm font-medium text-muted-foreground">Preț (EUR)</label>
        <div className="flex gap-2">
          <Input
            type="number"
            placeholder="Min"
            value={priceMinValue}
            onChange={(e) => handlePriceMinChange(e.target.value)}
            min={0}
            className="h-8 text-sm"
          />
          <Input
            type="number"
            placeholder="Max"
            value={priceMaxValue}
            onChange={(e) => handlePriceMaxChange(e.target.value)}
            min={0}
            className="h-8 text-sm"
          />
        </div>
      </div>

      {/* Age Range */}
      <div className="space-y-1.5">
        <label className="text-sm font-medium text-muted-foreground">Vechime</label>
        <Popover open={mobileAgeOpen} onOpenChange={setMobileAgeOpen}>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              role="combobox"
              className={cn(
                'w-full justify-between font-normal h-8 text-sm',
                selectedAgeRanges.length > 0 && 'border-primary/50'
              )}
            >
              {getAgeLabel()}
              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
            <div className="flex flex-col">
              {ageRangeOptions.map((option) => (
                <div
                  key={option.value}
                  role="option"
                  tabIndex={0}
                  className="flex items-center gap-2 px-3 py-2 text-sm hover:bg-muted transition-colors text-left cursor-pointer"
                  onClick={() => toggleAgeRange(option.value)}
                  onKeyDown={(e) =>
                    e.key === 'Enter' || e.key === ' ' ? toggleAgeRange(option.value) : undefined
                  }
                >
                  <Checkbox
                    checked={selectedAgeRanges.includes(option.value)}
                    className="pointer-events-none"
                  />
                  {option.label}
                </div>
              ))}
              {selectedAgeRanges.length > 0 && (
                <>
                  <div className="border-t" />
                  <button
                    type="button"
                    className="flex items-center gap-2 px-3 py-2 text-sm text-muted-foreground hover:bg-muted transition-colors"
                    onClick={() => {
                      onFiltersChange({ ...filters, ageRange: undefined });
                      setMobileAgeOpen(false);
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

      {/* Alerte ITP/RCA */}
      {onAlertFiltersChange && (
        <div className="space-y-1.5">
          <label className="text-sm font-medium text-muted-foreground">Alerte ITP/RCA</label>
          <Popover open={mobileAlertOpen} onOpenChange={setMobileAlertOpen}>
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                role="combobox"
                className={cn(
                  'w-full justify-between font-normal h-8 text-sm',
                  alertFilters.length > 0 && 'border-primary/50'
                )}
              >
                {getAlertLabel()}
                <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
              <div className="flex flex-col">
                {ALERT_FILTER_OPTIONS.map((option) => (
                  <div
                    key={option.value}
                    role="option"
                    tabIndex={0}
                    className="flex items-center gap-2 px-3 py-2 text-sm hover:bg-muted transition-colors text-left cursor-pointer"
                    onClick={() => toggleAlert(option.value)}
                    onKeyDown={(e) =>
                      e.key === 'Enter' || e.key === ' ' ? toggleAlert(option.value) : undefined
                    }
                  >
                    <Checkbox
                      checked={alertFilters.includes(option.value)}
                      className="pointer-events-none"
                    />
                    {option.label}
                  </div>
                ))}
                {alertFilters.length > 0 && (
                  <>
                    <div className="border-t" />
                    <button
                      type="button"
                      className="flex items-center gap-2 px-3 py-2 text-sm text-muted-foreground hover:bg-muted transition-colors"
                      onClick={() => {
                        onAlertFiltersChange([]);
                        setMobileAlertOpen(false);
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
      )}
    </>
  );

  return (
    <div className="space-y-2">
      {/* Mobile/Tablet: Search full width, then Filtre + Export 50/50 */}
      <div className="lg:hidden space-y-2">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Caută marcă, model, culoare, VIN..."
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
                  className="fixed right-4 z-50 lg:hidden"
                  style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 1.5rem)' }}
                >
                  <button
                    type="button"
                    className="h-14 w-14 rounded-full bg-primary text-primary-foreground shadow-lg flex items-center justify-center text-lg font-bold hover:bg-primary/90 transition-colors"
                    aria-label={`Acțiuni pentru ${selectedCount} mașini selectate`}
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
                    {selectedCount} {selectedCount === 1 ? 'mașină selectată' : 'mașini selectate'}
                  </SheetTitle>
                </SheetHeader>
                {/* Status options */}
                {onBatchStatusChange && (
                  <div className="px-2 pt-2 pb-1">
                    <p className="px-2 py-1 text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
                      Schimbă status
                    </p>
                    {statusOptions.map((s) => (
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
                      className="h-8 text-sm"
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
                      className="h-8 text-sm text-destructive hover:text-destructive"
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
                      className="w-full h-8 text-sm text-muted-foreground"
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

      {/* Desktop: Search + primary filters + advanced popover inline */}
      <div className="hidden lg:flex lg:flex-wrap gap-2 items-center">
        <div className="relative flex-1 min-w-[160px] max-w-[250px]">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            placeholder="Caută marcă, model, culoare, VIN..."
            value={searchValue}
            onChange={(e) => setSearchValue(e.target.value)}
            className="pl-8 h-8 text-sm"
          />
        </div>

        {primaryFilterControls()}
        {advancedFiltersPopover()}

        {hasActiveFilters && (
          <Button variant="ghost" size="sm" className="text-sm h-8" onClick={resetFilters}>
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
};
