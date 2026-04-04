import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  ChevronsUpDown,
  Download,
  Eye,
  EyeOff,
  Search,
  SlidersHorizontal,
  Trash2,
  UserCheck,
  UserCog,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState, createPortal } from 'react';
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
  type TasksFilters as Filters,
  TASK_PRIORITIES,
  TASK_STATUSES,
  TASK_TYPES,
} from '@/hooks/useTasks';
import { useTeamMembers } from '@/hooks/useTeamMembers';
import { cn } from '@/lib/utils';

// Extracted outside TasksFilters to prevent unmount/remount flicker on re-renders
function MultiSelectPopover({
  open,
  onOpenChange,
  selected,
  options,
  placeholder,
  labelFn,
  onToggle,
  onReset,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  selected: string[];
  options: readonly { value: string; label: string }[];
  placeholder: string;
  labelFn?: () => string;
  onToggle: (value: string) => void;
  onReset: () => void;
}) {
  const label = labelFn
    ? labelFn()
    : selected.length === 0
      ? placeholder
      : selected.length === 1
        ? options.find((o) => o.value === selected[0])?.label || selected[0]
        : `${selected.length} selectate`;

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          role="combobox"
          className={cn(
            'sm:w-[130px] justify-between font-normal text-sm h-8',
            selected.length > 0 && 'border-primary/50'
          )}
        >
          <span className="truncate">{label}</span>
          <ChevronsUpDown className="ml-1.5 h-3.5 w-3.5 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[180px] p-0" align="start">
        <div className="flex flex-col">
          {options.map((option) => (
            <button
              key={option.value}
              type="button"
              className="flex items-center gap-2 px-2.5 py-1.5 text-sm hover:bg-muted transition-colors text-left"
              onClick={() => onToggle(option.value)}
            >
              <Checkbox
                checked={selected.includes(option.value)}
                className="pointer-events-none h-3.5 w-3.5"
              />
              {option.label}
            </button>
          ))}
          {selected.length > 0 && (
            <>
              <div className="border-t" />
              <button
                type="button"
                className="flex items-center gap-2 px-2.5 py-1.5 text-sm text-muted-foreground hover:bg-muted transition-colors"
                onClick={() => {
                  onReset();
                  onOpenChange(false);
                }}
              >
                <X className="h-3 w-3" /> Resetează
              </button>
            </>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function AgentMultiSelect({
  open,
  onOpenChange,
  selected,
  members,
  label,
  onToggle,
  onReset,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  selected: string[];
  members: { id: string; full_name: string; avatar_url: string | null }[];
  label: string;
  onToggle: (value: string) => void;
  onReset: () => void;
}) {
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          role="combobox"
          className={cn(
            'sm:w-[130px] justify-between font-normal text-sm h-8',
            selected.length > 0 && 'border-primary/50'
          )}
        >
          <span className="truncate">{label}</span>
          <ChevronsUpDown className="ml-1.5 h-3.5 w-3.5 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[180px] p-0" align="start">
        <div className="flex flex-col">
          {members.map((member) => (
            <button
              key={member.id}
              type="button"
              className="flex items-center gap-2 px-2.5 py-1.5 text-sm hover:bg-muted transition-colors text-left"
              onClick={() => onToggle(member.id)}
            >
              <Checkbox
                checked={selected.includes(member.id)}
                className="pointer-events-none h-3.5 w-3.5"
              />
              <span className="truncate">{member.full_name}</span>
            </button>
          ))}
          {selected.length > 0 && (
            <>
              <div className="border-t" />
              <button
                type="button"
                className="flex items-center gap-2 px-2.5 py-1.5 text-sm text-muted-foreground hover:bg-muted transition-colors"
                onClick={() => {
                  onReset();
                  onOpenChange(false);
                }}
              >
                <X className="h-3 w-3" /> Resetează
              </button>
            </>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

interface TasksFiltersProps {
  filters: Filters;
  onFiltersChange: (filters: Filters) => void;
  onExport?: () => void;
  selectedCount?: number;
  onBatchExport?: () => void;
  onBatchComplete?: () => void;
  onBatchReassign?: () => void;
  onBatchDelete?: () => void;
  onClearSelection?: () => void;
}

export function TasksFilters({
  filters,
  onFiltersChange,
  onExport,
  selectedCount = 0,
  onBatchExport,
  onBatchComplete,
  onBatchReassign,
  onBatchDelete,
  onClearSelection,
}: TasksFiltersProps) {
  const { members } = useTeamMembers();
  const [searchValue, setSearchValue] = useState(filters.search || '');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [mobileBatchOpen, setMobileBatchOpen] = useState(false);

  // Popover open states
  const [typeOpen, setTypeOpen] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const [priorityOpen, setPriorityOpen] = useState(false);
  const [agentOpen, setAgentOpen] = useState(false);
  const [viewOpen, setViewOpen] = useState(false);

  // Keep a ref to the latest filters to avoid stale closures in debounce
  const filtersRef = useRef(filters);
  useEffect(() => {
    filtersRef.current = filters;
  }, [filters]);

  // Sync local search if parent clears/changes filters externally
  useEffect(() => {
    setSearchValue(filters.search || '');
  }, [filters.search]);

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      if (searchValue !== filtersRef.current.search) {
        onFiltersChange({ ...filtersRef.current, search: searchValue || undefined });
      }
    }, 300);
    return () => clearTimeout(timeoutId);
  }, [searchValue, onFiltersChange]);

  const hasDateFilter = filters.dueDateFrom || filters.dueDateTo;
  const dateLabel = hasDateFilter
    ? `${filters.dueDateFrom || '...'} → ${filters.dueDateTo || '...'}`
    : null;

  const selectedTypes = filters.taskType || [];
  const selectedStatuses = filters.status || [];
  const selectedPriorities = filters.priority || [];
  const selectedAgents = filters.assignedTo || [];

  const toggleAgentOnly = () => {
    onFiltersChange({ ...filters, agentOnly: !filters.agentOnly });
  };

  const hasViewFilter = !!filters.showCompleted || !!filters.overdueOnly;

  const hasActiveFilters = !!(
    filters.search ||
    selectedPriorities.length > 0 ||
    selectedAgents.length > 0 ||
    selectedTypes.length > 0 ||
    filters.dueDateFrom ||
    filters.dueDateTo ||
    selectedStatuses.length > 0 ||
    filters.agentOnly ||
    hasViewFilter
  );

  const activeFilterCount = [
    selectedStatuses.length > 0,
    selectedPriorities.length > 0,
    selectedAgents.length > 0,
    selectedTypes.length > 0,
    hasDateFilter,
    filters.agentOnly,
    hasViewFilter,
  ].filter(Boolean).length;

  const clearFilters = () => {
    setSearchValue('');
    onFiltersChange({});
  };

  const clearDateRange = () => {
    onFiltersChange({ ...filters, dueDateFrom: undefined, dueDateTo: undefined });
  };

  const toggleHideCompleted = () => {
    onFiltersChange({ ...filters, showCompleted: !filters.showCompleted });
  };

  const toggleOverdueOnly = () => {
    onFiltersChange({ ...filters, overdueOnly: !filters.overdueOnly });
  };

  // Multi-select toggle helpers
  const toggleArrayFilter = (
    key: 'taskType' | 'status' | 'priority' | 'assignedTo',
    value: string
  ) => {
    const current = (filters[key] as string[] | undefined) || [];
    const next = current.includes(value) ? current.filter((v) => v !== value) : [...current, value];
    onFiltersChange({ ...filters, [key]: next.length > 0 ? next : undefined });
  };

  const getAgentLabel = () => {
    if (selectedAgents.length === 0) return 'Agent';
    if (selectedAgents.length === 1) {
      const m = members.find((m) => m.id === selectedAgents[0]);
      return m?.full_name || 'Agent';
    }
    return `${selectedAgents.length} agenți`;
  };

  // Desktop filter controls
  const desktopFilterControls = () => (
    <>
      <MultiSelectPopover
        open={statusOpen}
        onOpenChange={setStatusOpen}
        selected={selectedStatuses}
        options={TASK_STATUSES}
        placeholder="Status"
        onToggle={(v) => toggleArrayFilter('status', v)}
        onReset={() => onFiltersChange({ ...filters, status: undefined })}
      />

      <MultiSelectPopover
        open={typeOpen}
        onOpenChange={setTypeOpen}
        selected={selectedTypes}
        options={TASK_TYPES}
        placeholder="Tip Task"
        onToggle={(v) => toggleArrayFilter('taskType', v)}
        onReset={() => onFiltersChange({ ...filters, taskType: undefined })}
      />

      <MultiSelectPopover
        open={priorityOpen}
        onOpenChange={setPriorityOpen}
        selected={selectedPriorities}
        options={TASK_PRIORITIES}
        placeholder="Prioritate"
        onToggle={(v) => toggleArrayFilter('priority', v)}
        onReset={() => onFiltersChange({ ...filters, priority: undefined })}
      />

      <AgentMultiSelect
        open={agentOpen}
        onOpenChange={setAgentOpen}
        selected={selectedAgents}
        members={members}
        label={getAgentLabel()}
        onToggle={(v) => toggleArrayFilter('assignedTo', v)}
        onReset={() => onFiltersChange({ ...filters, assignedTo: undefined })}
      />

      {/* Vizualizare dropdown — finalizate + restante */}
      <Popover open={viewOpen} onOpenChange={setViewOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            size="sm"
            role="combobox"
            className={cn(
              'sm:w-[130px] justify-between font-normal text-sm h-8',
              hasViewFilter && 'border-primary/50'
            )}
          >
            <span className="truncate">
              {filters.overdueOnly && !!filters.showCompleted
                ? '2 selectate'
                : filters.overdueOnly
                  ? 'Restante'
                  : !!filters.showCompleted
                    ? 'Finalizate'
                    : 'Vizualizare'}
            </span>
            <ChevronsUpDown className="ml-1.5 h-3.5 w-3.5 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[180px] p-0" align="start">
          <div className="flex flex-col">
            <button
              type="button"
              className="flex items-center gap-2 px-2.5 py-1.5 text-sm hover:bg-muted transition-colors text-left"
              onClick={() => onFiltersChange({ ...filters, showCompleted: !filters.showCompleted })}
            >
              <Checkbox
                checked={!!filters.showCompleted}
                className="pointer-events-none h-3.5 w-3.5"
              />
              Finalizate
            </button>
            <button
              type="button"
              className="flex items-center gap-2 px-2.5 py-1.5 text-sm hover:bg-muted transition-colors text-left"
              onClick={toggleOverdueOnly}
            >
              <Checkbox
                checked={!!filters.overdueOnly}
                className="pointer-events-none h-3.5 w-3.5"
              />
              Restante
            </button>
            {(!!filters.showCompleted || filters.overdueOnly) && (
              <>
                <div className="border-t" />
                <button
                  type="button"
                  className="flex items-center gap-2 px-2.5 py-1.5 text-sm text-muted-foreground hover:bg-muted transition-colors"
                  onClick={() => {
                    onFiltersChange({ ...filters, showCompleted: false, overdueOnly: false });
                    setViewOpen(false);
                  }}
                >
                  <X className="h-3 w-3" /> Resetează
                </button>
              </>
            )}
          </div>
        </PopoverContent>
      </Popover>

      {/* Date Range — single button with popover */}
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
              <button
                type="button"
                className="ml-1 cursor-pointer"
                aria-label="Șterge perioada"
                onClick={(e) => {
                  e.stopPropagation();
                  clearDateRange();
                }}
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-3" align="start">
          <div className="space-y-2">
            <div className="space-y-1">
              <label className="text-sm font-medium text-muted-foreground">De la</label>
              <Input
                type="date"
                value={filters.dueDateFrom || ''}
                onChange={(e) =>
                  onFiltersChange({ ...filters, dueDateFrom: e.target.value || undefined })
                }
                className="w-[160px] h-8 text-sm"
              />
            </div>
            <div className="space-y-1">
              <label className="text-sm font-medium text-muted-foreground">Până la</label>
              <Input
                type="date"
                value={filters.dueDateTo || ''}
                onChange={(e) =>
                  onFiltersChange({ ...filters, dueDateTo: e.target.value || undefined })
                }
                className="w-[160px] h-8 text-sm"
              />
            </div>
            {hasDateFilter && (
              <Button variant="ghost" size="sm" className="w-full text-sm" onClick={clearDateRange}>
                <X className="h-3 w-3 mr-1" /> Șterge perioadă
              </Button>
            )}
          </div>
        </PopoverContent>
      </Popover>
    </>
  );

  // Mobile filter controls (inside Sheet) — use same checkbox lists inline
  const mobileFilterControls = () => (
    <>
      {/* Status */}
      <div className="space-y-1.5">
        <label className="text-sm font-medium text-muted-foreground">Status</label>
        <div className="flex flex-col rounded-md border">
          {TASK_STATUSES.map((status) => (
            <button
              key={status.value}
              type="button"
              className="flex items-center gap-2 px-3 py-2 text-sm hover:bg-muted transition-colors text-left"
              onClick={() => toggleArrayFilter('status', status.value)}
            >
              <Checkbox
                checked={selectedStatuses.includes(status.value)}
                className="pointer-events-none"
              />
              {status.label}
            </button>
          ))}
        </div>
      </div>

      {/* Task Type */}
      <div className="space-y-1.5">
        <label className="text-sm font-medium text-muted-foreground">Tip Task</label>
        <div className="flex flex-col rounded-md border">
          {TASK_TYPES.map((type) => (
            <button
              key={type.value}
              type="button"
              className="flex items-center gap-2 px-3 py-2 text-sm hover:bg-muted transition-colors text-left"
              onClick={() => toggleArrayFilter('taskType', type.value)}
            >
              <Checkbox
                checked={selectedTypes.includes(type.value)}
                className="pointer-events-none"
              />
              {type.label}
            </button>
          ))}
        </div>
      </div>

      {/* Priority */}
      <div className="space-y-1.5">
        <label className="text-sm font-medium text-muted-foreground">Prioritate</label>
        <div className="flex flex-col rounded-md border">
          {TASK_PRIORITIES.map((priority) => (
            <button
              key={priority.value}
              type="button"
              className="flex items-center gap-2 px-3 py-2 text-sm hover:bg-muted transition-colors text-left"
              onClick={() => toggleArrayFilter('priority', priority.value)}
            >
              <Checkbox
                checked={selectedPriorities.includes(priority.value)}
                className="pointer-events-none"
              />
              {priority.label}
            </button>
          ))}
        </div>
      </div>

      {/* Agent */}
      <div className="space-y-1.5">
        <label className="text-sm font-medium text-muted-foreground">Agent</label>
        <div className="flex flex-col rounded-md border">
          {members.map((member) => (
            <button
              key={member.id}
              type="button"
              className="flex items-center gap-2 px-3 py-2 text-sm hover:bg-muted transition-colors text-left"
              onClick={() => toggleArrayFilter('assignedTo', member.id)}
            >
              <Checkbox
                checked={selectedAgents.includes(member.id)}
                className="pointer-events-none"
              />
              <span className="truncate">{member.full_name}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Date Range */}
      <div className="space-y-1.5">
        <label className="text-sm font-medium text-muted-foreground">Perioadă</label>
        <div className="flex gap-2">
          <Input
            type="date"
            value={filters.dueDateFrom || ''}
            onChange={(e) =>
              onFiltersChange({ ...filters, dueDateFrom: e.target.value || undefined })
            }
            className="flex-1 h-8 text-sm"
          />
          <Input
            type="date"
            value={filters.dueDateTo || ''}
            onChange={(e) =>
              onFiltersChange({ ...filters, dueDateTo: e.target.value || undefined })
            }
            className="flex-1 h-8 text-sm"
          />
        </div>
        {hasDateFilter && (
          <Button variant="ghost" size="sm" className="w-full text-sm" onClick={clearDateRange}>
            <X className="h-3 w-3 mr-1" /> Șterge perioadă
          </Button>
        )}
      </div>

      {/* Vizualizare — finalizate + restante */}
      <div className="space-y-1.5">
        <label className="text-sm font-medium text-muted-foreground">Vizualizare</label>
        <div className="flex flex-col rounded-md border">
          <button
            type="button"
            className="flex items-center gap-2 px-3 py-2 text-sm hover:bg-muted transition-colors text-left"
            onClick={() => onFiltersChange({ ...filters, showCompleted: !filters.showCompleted })}
          >
            <Checkbox checked={!!filters.showCompleted} className="pointer-events-none" />
            Finalizate
          </button>
          <button
            type="button"
            className="flex items-center gap-2 px-3 py-2 text-sm hover:bg-muted transition-colors text-left"
            onClick={toggleOverdueOnly}
          >
            <Checkbox checked={!!filters.overdueOnly} className="pointer-events-none" />
            Restante
          </button>
        </div>
      </div>
    </>
  );

  return (
    <div className="space-y-2">
      <div className="lg:hidden space-y-2">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Caută în task-uri..."
            value={searchValue}
            onChange={(e) => setSearchValue(e.target.value)}
            className="pl-9 h-8"
          />
        </div>
        <div className="flex gap-2">
          <Sheet open={mobileFiltersOpen} onOpenChange={setMobileFiltersOpen} modal={false}>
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
                    onClick={clearFilters}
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
                    aria-label={`Acțiuni pentru ${selectedCount} task-uri selectate`}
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
                    {selectedCount} {selectedCount === 1 ? 'task selectat' : 'task-uri selectate'}
                  </SheetTitle>
                </SheetHeader>
                {(onBatchComplete || onBatchReassign) && (
                  <div className="px-2 pt-2 pb-1">
                    <p className="px-2 py-1 text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
                      Acțiuni
                    </p>
                    {onBatchComplete && (
                      <button
                        type="button"
                        className="flex items-center gap-3 w-full px-3 py-2.5 text-sm rounded-md hover:bg-muted transition-colors text-left"
                        onClick={() => {
                          onBatchComplete();
                          setMobileBatchOpen(false);
                        }}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Finalizează
                      </button>
                    )}
                    {onBatchReassign && (
                      <button
                        type="button"
                        className="flex items-center gap-3 w-full px-3 py-2.5 text-sm rounded-md hover:bg-muted transition-colors text-left"
                        onClick={() => {
                          onBatchReassign();
                          setMobileBatchOpen(false);
                        }}
                      >
                        <UserCheck className="h-3.5 w-3.5" />
                        Reasignează
                      </button>
                    )}
                  </div>
                )}
                {(onBatchExport || onBatchDelete) && (
                  <>
                    {(onBatchComplete || onBatchReassign) && <div className="border-t mx-4" />}
                    <div className="p-2 grid grid-cols-2 gap-2">
                      {onBatchExport && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-9 text-sm"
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
                          className="h-9 text-sm text-destructive hover:text-destructive"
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
                  </>
                )}
                {onClearSelection && (
                  <div className="px-2 pb-4">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="w-full h-9 text-sm text-muted-foreground"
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

      {/* Desktop: Search + filters inline */}
      <div className="hidden lg:flex lg:flex-wrap gap-2 items-center">
        <div className="relative flex-1 min-w-[160px] max-w-[250px]">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            placeholder="Cauta in task-uri..."
            value={searchValue}
            onChange={(e) => setSearchValue(e.target.value)}
            className="pl-8 h-8 text-sm"
          />
        </div>

        {desktopFilterControls()}

        {hasActiveFilters && (
          <Button variant="ghost" size="sm" onClick={clearFilters} className="text-sm h-8">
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
