import { ChevronsUpDown, Download, Search, SlidersHorizontal, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import {
  SERVICE_PRIORITIES,
  SERVICE_STATUSES,
  type ServiceFilters as ServiceFiltersType,
} from '@/hooks/useServiceOrders';
import { useTeamMembers } from '@/hooks/useTeamMembers';
import { cn } from '@/lib/utils';

const STATUS_DOT_COLORS: Record<string, string> = {
  scheduled: 'bg-blue-500',
  in_service: 'bg-orange-500',
  completed: 'bg-green-500',
  cancelled: 'bg-red-500',
};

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

const MultiSelectPopover = ({
  open,
  onOpenChange,
  label,
  items,
  selected,
  onToggle,
  onReset,
  width = 'sm:w-[130px]',
  mobileWidth,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  label: string;
  items: { value: string; label: string }[];
  selected: string[];
  onToggle: (value: string) => void;
  onReset: () => void;
  width?: string;
  mobileWidth?: string;
}) => (
  <Popover open={open} onOpenChange={onOpenChange}>
    <PopoverTrigger asChild>
      <Button
        variant="outline"
        size={mobileWidth ? undefined : 'sm'}
        role="combobox"
        className={cn(
          mobileWidth || width,
          'justify-between font-normal',
          mobileWidth ? 'h-8 text-sm' : 'h-8 text-sm',
          selected.length > 0 && 'border-primary/50'
        )}
      >
        {label}
        <ChevronsUpDown
          className={cn('shrink-0 opacity-50', mobileWidth ? 'ml-2 h-4 w-4' : 'ml-1.5 h-3.5 w-3.5')}
        />
      </Button>
    </PopoverTrigger>
    <PopoverContent
      className={cn(mobileWidth ? 'w-[--radix-popover-trigger-width]' : 'w-[180px]', 'p-0')}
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
              className={cn(!mobileWidth && 'h-3.5 w-3.5')}
            />
            {item.label}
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
  const [statusOpen, setStatusOpen] = useState(false);
  const [priorityOpen, setPriorityOpen] = useState(false);
  const [mobileStatusOpen, setMobileStatusOpen] = useState(false);
  const [mobilePriorityOpen, setMobilePriorityOpen] = useState(false);
  // Patronul taie lista pe agent. Pe o comandă de service, „agentul" e cine a
  // deschis-o (`created_by`) — nu mecanicul, aia e altă întrebare.
  const [agentOpen, setAgentOpen] = useState(false);
  const [mobileAgentOpen, setMobileAgentOpen] = useState(false);
  const { members: teamMembers } = useTeamMembers();
  const [mobileBatchOpen, setMobileBatchOpen] = useState(false);

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      if (searchValue !== (filters.search ?? '')) {
        onFiltersChange({ ...filters, search: searchValue || undefined });
      }
    }, 300);
    return () => clearTimeout(timeoutId);
  }, [searchValue, filters, onFiltersChange]);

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

  const selectedAgents = filters.agentIds || [];

  const toggleAgent = (id: string) => {
    const next = selectedAgents.includes(id)
      ? selectedAgents.filter((a) => a !== id)
      : [...selectedAgents, id];
    onFiltersChange({ ...filters, agentIds: next.length > 0 ? next : undefined });
  };

  const resetFilters = () => {
    setSearchValue('');
    onFiltersChange({});
  };

  const hasActiveFilters = !!(
    filters.search ||
    (filters.status && filters.status.length > 0) ||
    (filters.priority && filters.priority.length > 0) ||
    selectedAgents.length > 0
  );

  const activeFilterCount = [
    filters.search,
    filters.status && filters.status.length > 0,
    filters.priority && filters.priority.length > 0,
    selectedAgents.length > 0,
  ].filter(Boolean).length;

  const getAgentLabel = () => {
    if (selectedAgents.length === 0) return 'Agent';
    if (selectedAgents.length === 1)
      return teamMembers.find((m) => m.id === selectedAgents[0])?.full_name || '1 agent';
    return `${selectedAgents.length} agenți`;
  };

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

  const desktopFilterControls = () => (
    <>
      <MultiSelectPopover
        open={statusOpen}
        onOpenChange={setStatusOpen}
        label={getStatusLabel()}
        items={SERVICE_STATUSES.map((status) => ({ value: status.value, label: status.label }))}
        selected={selectedStatuses}
        onToggle={toggleStatus}
        onReset={() => onFiltersChange({ ...filters, status: undefined })}
      />

      <MultiSelectPopover
        open={priorityOpen}
        onOpenChange={setPriorityOpen}
        label={getPriorityLabel()}
        items={SERVICE_PRIORITIES.map((priority) => ({
          value: priority.value,
          label: priority.label,
        }))}
        selected={selectedPriorities}
        onToggle={togglePriority}
        onReset={() => onFiltersChange({ ...filters, priority: undefined })}
        width="sm:w-[140px]"
      />

      <MultiSelectPopover
        open={agentOpen}
        onOpenChange={setAgentOpen}
        label={getAgentLabel()}
        items={teamMembers.map((m) => ({ value: m.id, label: m.full_name }))}
        selected={selectedAgents}
        onToggle={toggleAgent}
        onReset={() => onFiltersChange({ ...filters, agentIds: undefined })}
        width="sm:w-[150px]"
      />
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
          items={SERVICE_STATUSES.map((status) => ({ value: status.value, label: status.label }))}
          selected={selectedStatuses}
          onToggle={toggleStatus}
          onReset={() => onFiltersChange({ ...filters, status: undefined })}
          mobileWidth="w-full"
        />
      </div>

      <div className="space-y-1.5">
        <label className="text-sm font-medium text-muted-foreground">Prioritate</label>
        <MultiSelectPopover
          open={mobilePriorityOpen}
          onOpenChange={setMobilePriorityOpen}
          label={getPriorityLabel()}
          items={SERVICE_PRIORITIES.map((priority) => ({
            value: priority.value,
            label: priority.label,
          }))}
          selected={selectedPriorities}
          onToggle={togglePriority}
          onReset={() => onFiltersChange({ ...filters, priority: undefined })}
          mobileWidth="w-full"
        />
      </div>

      <div className="space-y-1.5">
        <p className="text-sm font-medium text-muted-foreground">Agent</p>
        <MultiSelectPopover
          open={mobileAgentOpen}
          onOpenChange={setMobileAgentOpen}
          label={getAgentLabel()}
          items={teamMembers.map((m) => ({ value: m.id, label: m.full_name }))}
          selected={selectedAgents}
          onToggle={toggleAgent}
          onReset={() => onFiltersChange({ ...filters, agentIds: undefined })}
          mobileWidth="w-full"
        />
      </div>
    </>
  );

  return (
    <div className="space-y-2">
      <div className="lg:hidden space-y-2">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Caută după nr. recepție, client, mașină..."
            value={searchValue}
            onChange={(e) => setSearchValue(e.target.value)}
            className="pl-9 h-8"
            aria-label="Căutare"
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
                    aria-label={`Acțiuni pentru ${selectedCount} comenzi selectate`}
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
                    {selectedCount === 1 ? 'comandă selectată' : 'comenzi selectate'}
                  </SheetTitle>
                </SheetHeader>
                {onBatchStatusChange && (
                  <div className="px-2 pt-2 pb-1">
                    <p className="px-2 py-1 text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
                      Schimbă status
                    </p>
                    {SERVICE_STATUSES.map((status) => (
                      <button
                        key={status.value}
                        type="button"
                        aria-label={`Schimbă status în ${status.label}`}
                        className="flex items-center gap-3 w-full px-3 py-2.5 text-sm rounded-md hover:bg-muted transition-colors text-left"
                        onClick={() => {
                          onBatchStatusChange(status.value);
                          setMobileBatchOpen(false);
                        }}
                      >
                        <span
                          className={cn(
                            'h-2 w-2 rounded-full shrink-0',
                            STATUS_DOT_COLORS[status.value] ?? 'bg-muted-foreground'
                          )}
                        />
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

      <div className="hidden lg:flex lg:flex-wrap gap-2 items-center">
        <div className="relative flex-1 min-w-[160px] max-w-[250px]">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            placeholder="Caută după nr. recepție, client, mașină..."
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
}
