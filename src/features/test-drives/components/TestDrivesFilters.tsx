import {
  CalendarDays,
  ChevronsUpDown,
  Download,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'react-router-dom';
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
import type { TestDriveFilters } from '@/features/test-drives/hooks/useTestDrives';
import { useTeamMembers } from '@/hooks/useTeamMembers';
import { cn } from '@/lib/utils';

interface TestDrivesFiltersProps {
  filters: TestDriveFilters;
  onFiltersChange: (filters: TestDriveFilters) => void;
  onExport?: () => void;
  selectedCount?: number;
  onBatchExport?: () => void;
  onBatchStatusChange?: (status: string) => void;
  onBatchDelete?: () => void;
  onClearSelection?: () => void;
}

const STATUS_OPTIONS = [
  { value: 'scheduled', label: 'Programat' },
  { value: 'completed', label: 'Finalizat' },
  { value: 'cancelled', label: 'Anulat' },
  { value: 'no_show', label: 'Neprezentat' },
];

const accordOptions = [
  { value: 'all', label: 'Toate' },
  { value: 'signed', label: 'Cu acord' },
  { value: 'unsigned', label: 'Fără acord' },
];

const STATUS_DOT_COLORS: Record<string, string> = {
  scheduled: 'bg-blue-500',
  completed: 'bg-green-500',
  cancelled: 'bg-red-500',
  no_show: 'bg-gray-400',
};

type PopoverKey = 'status' | 'agent' | 'mobileStatus' | 'mobileAgent';

type OpenSectionsState = {
  [K in PopoverKey]: boolean;
} & {
  mobileFilters: boolean;
  mobileBatch: boolean;
};

const initialOpenSections: OpenSectionsState = {
  status: false,
  agent: false,
  mobileStatus: false,
  mobileAgent: false,
  mobileFilters: false,
  mobileBatch: false,
};

export const TestDrivesFilters = ({
  filters,
  onFiltersChange,
  onExport,
  selectedCount = 0,
  onBatchExport,
  onBatchStatusChange,
  onBatchDelete,
  onClearSelection,
}: TestDrivesFiltersProps) => {
  const [searchParams] = useSearchParams();
  const [searchValue, setSearchValue] = useState(filters.search || '');
  const [openSections, setOpenSections] = useState<OpenSectionsState>(initialOpenSections);
  const { members: teamMembers } = useTeamMembers();

  const setSection = (key: keyof OpenSectionsState, value: boolean) => {
    setOpenSections((prev) => ({ ...prev, [key]: value }));
  };

  // URL → filters sync. Fires ONLY when the URL changes externally
  // (deep-link, back/forward) — never when the user edits a filter. Previous
  // pattern included `filters` in the deps, which made this re-run after every
  // local filter edit, read the stale URL value, and immediately overwrite the
  // user's selection with `undefined` (date pickers would auto-reset within a
  // second of being chosen). The ref-guard short-circuits when searchParams
  // didn't actually change; `filters` and `onFiltersChange` are read through
  // refs so they're not stale but also don't retrigger the effect.
  const filtersRef = useRef(filters);
  const onFiltersChangeRef = useRef(onFiltersChange);
  useEffect(() => {
    filtersRef.current = filters;
    onFiltersChangeRef.current = onFiltersChange;
  });
  const lastAppliedSearchParams = useRef<string | null>(null);
  useEffect(() => {
    const current = searchParams.toString();
    if (lastAppliedSearchParams.current === current) return;
    lastAppliedSearchParams.current = current;

    const statusesParam = searchParams.get('statuses');
    const agentIdsParam = searchParams.get('agentIds');
    const accordParam = searchParams.get('accord') as TestDriveFilters['accord'] | null;
    const dateFromParam = searchParams.get('dateFrom');
    const dateToParam = searchParams.get('dateTo');
    const searchParam = searchParams.get('search');

    onFiltersChangeRef.current({
      ...filtersRef.current,
      statuses: statusesParam ? statusesParam.split(',').filter(Boolean) : undefined,
      agentIds: agentIdsParam ? agentIdsParam.split(',').filter(Boolean) : undefined,
      accord:
        accordParam && accordParam !== 'all'
          ? (accordParam as TestDriveFilters['accord'])
          : undefined,
      dateFrom: dateFromParam || undefined,
      dateTo: dateToParam || undefined,
      search: searchParam || filtersRef.current.search,
    });
  }, [searchParams]);

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      if (searchValue !== (filters.search || '')) {
        onFiltersChange({ ...filters, search: searchValue || undefined });
      }
    }, 300);
    return () => clearTimeout(timeoutId);
  }, [searchValue, filters, onFiltersChange]);

  // Sync searchValue when parent resets filters externally
  useEffect(() => {
    setSearchValue(filters.search || '');
  }, [filters.search]);

  const toggleStatus = (value: string) => {
    const current = filters.statuses || [];
    const next = current.includes(value) ? current.filter((s) => s !== value) : [...current, value];
    onFiltersChange({ ...filters, statuses: next.length > 0 ? next : undefined });
  };

  const toggleAgent = (id: string) => {
    const current = filters.agentIds || [];
    const next = current.includes(id) ? current.filter((a) => a !== id) : [...current, id];
    onFiltersChange({ ...filters, agentIds: next.length > 0 ? next : undefined });
  };

  const handleAccordChange = (value: string) => {
    onFiltersChange({
      ...filters,
      accord: value === 'all' ? undefined : (value as TestDriveFilters['accord']),
    });
  };

  const handleDateFromChange = (value: string) => {
    onFiltersChange({ ...filters, dateFrom: value || undefined });
  };

  const handleDateToChange = (value: string) => {
    onFiltersChange({ ...filters, dateTo: value || undefined });
  };

  const clearDateRange = () => {
    onFiltersChange({ ...filters, dateFrom: undefined, dateTo: undefined });
  };

  const resetFilters = () => {
    setSearchValue('');
    onFiltersChange({});
  };

  const selectedStatuses = filters.statuses || [];
  const selectedAgentIds = filters.agentIds || [];

  const hasDateFilter = filters.dateFrom || filters.dateTo;
  const dateLabel = hasDateFilter
    ? `${filters.dateFrom || '...'} → ${filters.dateTo || '...'}`
    : null;

  const hasActiveFilters =
    selectedStatuses.length > 0 ||
    selectedAgentIds.length > 0 ||
    (filters.accord && filters.accord !== 'all') ||
    hasDateFilter ||
    filters.search;

  const activeFilterCount = [
    selectedStatuses.length > 0,
    selectedAgentIds.length > 0,
    filters.accord && filters.accord !== 'all',
    hasDateFilter,
  ].filter(Boolean).length;

  const getStatusLabel = () => {
    if (selectedStatuses.length === 0) return 'Status';
    if (selectedStatuses.length === 1)
      return STATUS_OPTIONS.find((s) => s.value === selectedStatuses[0])?.label || 'Status';
    return `${selectedStatuses.length} statusuri`;
  };

  const getAgentLabel = () => {
    if (selectedAgentIds.length === 0) return 'Agent';
    if (selectedAgentIds.length === 1) {
      const member = teamMembers.find((m) => m.id === selectedAgentIds[0]);
      return member?.full_name || 'Agent';
    }
    return `${selectedAgentIds.length} agenți`;
  };

  // Desktop filter controls
  const desktopFilterControls = () => (
    <>
      {/* Status — multi-select Popover */}
      <Popover open={openSections.status} onOpenChange={(o) => setSection('status', o)}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            size="sm"
            role="combobox"
            className={cn(
              'sm:w-[130px] justify-between font-normal text-sm h-8',
              selectedStatuses.length > 0 && 'border-primary/50'
            )}
          >
            {getStatusLabel()}
            <ChevronsUpDown className="ml-1.5 h-3.5 w-3.5 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[180px] p-0" align="start">
          <div className="flex flex-col">
            {STATUS_OPTIONS.map((status) => (
              <label
                key={status.value}
                className="flex items-center gap-2 px-2.5 py-1.5 text-sm hover:bg-muted transition-colors cursor-pointer"
              >
                <Checkbox
                  checked={selectedStatuses.includes(status.value)}
                  onCheckedChange={() => toggleStatus(status.value)}
                  className="h-3.5 w-3.5"
                />
                {status.label}
              </label>
            ))}
            {selectedStatuses.length > 0 && (
              <>
                <div className="border-t" />
                <button
                  type="button"
                  className="flex items-center gap-2 px-2.5 py-1.5 text-sm text-muted-foreground hover:bg-muted transition-colors"
                  onClick={() => {
                    onFiltersChange({ ...filters, statuses: undefined });
                    setSection('status', false);
                  }}
                >
                  <X className="h-3 w-3" /> Resetează
                </button>
              </>
            )}
          </div>
        </PopoverContent>
      </Popover>

      {/* Acord */}
      <Select value={filters.accord || 'all'} onValueChange={handleAccordChange}>
        <SelectTrigger className="sm:w-[130px] text-sm md:text-sm h-8">
          {filters.accord ? <SelectValue /> : <span>Acord</span>}
        </SelectTrigger>
        <SelectContent>
          {accordOptions.map((option) => (
            <SelectItem key={option.value} value={option.value} className="text-sm">
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {/* Agent — multi-select Popover */}
      <Popover open={openSections.agent} onOpenChange={(o) => setSection('agent', o)}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            size="sm"
            role="combobox"
            className={cn(
              'sm:w-[130px] justify-between font-normal text-sm h-8',
              selectedAgentIds.length > 0 && 'border-primary/50'
            )}
          >
            {getAgentLabel()}
            <ChevronsUpDown className="ml-1.5 h-3.5 w-3.5 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[180px] p-0" align="start">
          <div className="flex flex-col max-h-[280px] overflow-auto">
            {teamMembers.map((member) => (
              <label
                key={member.id}
                className="flex items-center gap-2 px-2.5 py-1.5 text-sm hover:bg-muted transition-colors cursor-pointer"
              >
                <Checkbox
                  checked={selectedAgentIds.includes(member.id)}
                  onCheckedChange={() => toggleAgent(member.id)}
                  className="h-3.5 w-3.5"
                />
                {member.full_name}
              </label>
            ))}
          </div>
          {selectedAgentIds.length > 0 && (
            <>
              <div className="border-t" />
              <button
                type="button"
                className="flex items-center gap-2 px-2.5 py-1.5 text-sm text-muted-foreground hover:bg-muted transition-colors w-full"
                onClick={() => {
                  onFiltersChange({ ...filters, agentIds: undefined });
                  setSection('agent', false);
                }}
              >
                <X className="h-3 w-3" /> Resetează
              </button>
            </>
          )}
        </PopoverContent>
      </Popover>

      {/* Date range */}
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
              <span
                className="ml-1 cursor-pointer"
                onClick={(e) => {
                  e.stopPropagation();
                  clearDateRange();
                }}
              >
                <X className="h-3 w-3" />
              </span>
            )}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-72 p-3" align="start">
          <div className="space-y-2">
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">De la</label>
              <DatePicker
                value={filters.dateFrom || ''}
                onChange={(value) => handleDateFromChange(value)}
                placeholder="Alege data"
                className="h-8 text-sm w-full"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Până la</label>
              <DatePicker
                value={filters.dateTo || ''}
                onChange={(value) => handleDateToChange(value)}
                placeholder="Alege data"
                className="h-8 text-sm w-full"
              />
            </div>
            {hasDateFilter && (
              <Button
                variant="ghost"
                size="sm"
                className="w-full h-8 text-sm"
                onClick={clearDateRange}
              >
                <X className="h-3 w-3 mr-1" /> Șterge perioadă
              </Button>
            )}
          </div>
        </PopoverContent>
      </Popover>
    </>
  );

  // Mobile filter controls (inside Sheet)
  const mobileFilterControls = () => (
    <>
      {/* Status — multi-select Popover in Sheet */}
      <div className="space-y-1.5">
        <label className="text-sm font-medium text-muted-foreground">Status</label>
        <Popover
          open={openSections.mobileStatus}
          onOpenChange={(o) => setSection('mobileStatus', o)}
        >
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
              {STATUS_OPTIONS.map((status) => (
                <label
                  key={status.value}
                  className="flex items-center gap-2 px-3 py-2 text-sm hover:bg-muted transition-colors cursor-pointer"
                >
                  <Checkbox
                    checked={selectedStatuses.includes(status.value)}
                    onCheckedChange={() => toggleStatus(status.value)}
                  />
                  {status.label}
                </label>
              ))}
              {selectedStatuses.length > 0 && (
                <>
                  <div className="border-t" />
                  <button
                    type="button"
                    className="flex items-center gap-2 px-3 py-2 text-sm text-muted-foreground hover:bg-muted transition-colors"
                    onClick={() => {
                      onFiltersChange({ ...filters, statuses: undefined });
                      setSection('mobileStatus', false);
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

      {/* Acord */}
      <div className="space-y-1.5">
        <label className="text-sm font-medium text-muted-foreground">Acord</label>
        <Select value={filters.accord || 'all'} onValueChange={handleAccordChange}>
          <SelectTrigger className="w-full h-8 text-sm">
            {filters.accord ? <SelectValue /> : <span>Acord</span>}
          </SelectTrigger>
          <SelectContent>
            {accordOptions.map((o) => (
              <SelectItem key={o.value} value={o.value} className="text-sm">
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Agent — multi-select Popover in Sheet */}
      <div className="space-y-1.5">
        <label className="text-sm font-medium text-muted-foreground">Agent</label>
        <Popover open={openSections.mobileAgent} onOpenChange={(o) => setSection('mobileAgent', o)}>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              role="combobox"
              className={cn(
                'w-full justify-between font-normal h-8 text-sm',
                selectedAgentIds.length > 0 && 'border-primary/50'
              )}
            >
              {getAgentLabel()}
              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
            <div className="flex flex-col max-h-[280px] overflow-auto">
              {teamMembers.map((member) => (
                <label
                  key={member.id}
                  className="flex items-center gap-2 px-3 py-2 text-sm hover:bg-muted transition-colors cursor-pointer"
                >
                  <Checkbox
                    checked={selectedAgentIds.includes(member.id)}
                    onCheckedChange={() => toggleAgent(member.id)}
                  />
                  {member.full_name}
                </label>
              ))}
            </div>
            {selectedAgentIds.length > 0 && (
              <>
                <div className="border-t" />
                <button
                  type="button"
                  className="flex items-center gap-2 px-3 py-2 text-sm text-muted-foreground hover:bg-muted transition-colors w-full"
                  onClick={() => {
                    onFiltersChange({ ...filters, agentIds: undefined });
                    setSection('mobileAgent', false);
                  }}
                >
                  <X className="h-3.5 w-3.5" /> Resetează
                </button>
              </>
            )}
          </PopoverContent>
        </Popover>
      </div>

      {/* Date range */}
      <div className="space-y-1.5">
        <label className="text-sm font-medium text-muted-foreground">Perioadă</label>
        <div className="space-y-2">
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">De la</label>
            <DatePicker
              value={filters.dateFrom || ''}
              onChange={(value) => handleDateFromChange(value)}
              placeholder="Alege data"
              className="h-8 text-sm w-full"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">Până la</label>
            <DatePicker
              value={filters.dateTo || ''}
              onChange={(value) => handleDateToChange(value)}
              placeholder="Alege data"
              className="h-8 text-sm w-full"
            />
          </div>
        </div>
        {hasDateFilter && (
          <Button variant="ghost" size="sm" className="w-full h-8 text-sm" onClick={clearDateRange}>
            <X className="h-3 w-3 mr-1" /> Șterge perioadă
          </Button>
        )}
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
            placeholder="Caută client sau mașină..."
            value={searchValue}
            onChange={(e) => setSearchValue(e.target.value)}
            className="pl-9 h-8"
          />
        </div>
        <div className="flex gap-2">
          <Sheet
            open={openSections.mobileFilters}
            onOpenChange={(o) => setSection('mobileFilters', o)}
          >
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

        {/* Mobile batch actions — FAB + bottom sheet */}
        {selectedCount > 0 && (
          <>
            {!openSections.mobileBatch &&
              createPortal(
                <div
                  className="fixed right-4 z-50 md:hidden"
                  style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 1.5rem)' }}
                >
                  <button
                    type="button"
                    className="h-14 w-14 rounded-full bg-primary text-primary-foreground shadow-lg flex items-center justify-center text-lg font-bold hover:bg-primary/90 transition-colors"
                    aria-label={`Acțiuni pentru ${selectedCount} test drive-uri selectate`}
                    onClick={() => setSection('mobileBatch', true)}
                  >
                    {selectedCount}
                  </button>
                </div>,
                document.body
              )}
            <Sheet
              open={openSections.mobileBatch}
              onOpenChange={(o) => setSection('mobileBatch', o)}
            >
              <SheetContent
                side="bottom"
                className="rounded-t-xl px-0 pb-[env(safe-area-inset-bottom,0px)]"
                aria-describedby={undefined}
              >
                <div className="mx-auto mt-2 mb-1 h-1.5 w-12 rounded-full bg-muted" />
                <SheetHeader className="px-4 py-3 border-b space-y-0">
                  <SheetTitle className="text-sm font-semibold text-left">
                    {selectedCount}{' '}
                    {selectedCount === 1 ? 'test drive selectat' : 'test drive-uri selectate'}
                  </SheetTitle>
                </SheetHeader>
                {onBatchStatusChange && (
                  <div className="px-2 pt-2 pb-1">
                    <p className="px-2 py-1 text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
                      Schimbă status
                    </p>
                    {STATUS_OPTIONS.map((s) => (
                      <button
                        key={s.value}
                        type="button"
                        aria-label={`Schimbă status în ${s.label}`}
                        className="flex items-center gap-3 w-full px-3 py-2.5 text-sm rounded-md hover:bg-muted transition-colors text-left"
                        onClick={() => {
                          onBatchStatusChange(s.value);
                          setSection('mobileBatch', false);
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
                <div className="border-t mx-4" />
                <div className="p-2 grid grid-cols-2 gap-2">
                  {onBatchExport && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-9 text-sm"
                      onClick={() => {
                        onBatchExport();
                        setSection('mobileBatch', false);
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
                        setSection('mobileBatch', false);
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
                        setSection('mobileBatch', false);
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
            placeholder="Caută client sau mașină..."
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
            <Download className="h-3.5 w-3.5 mr-1.5" />
            Export CSV
          </Button>
        )}
      </div>
    </div>
  );
};
