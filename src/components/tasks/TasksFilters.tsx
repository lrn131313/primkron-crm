import { ChevronsUpDown, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { type TasksFilters as Filters, TASK_STATUSES } from '@/hooks/useTasks';
import { useTeamMembers } from '@/hooks/useTeamMembers';
import { cn } from '@/lib/utils';
import { TasksFiltersDesktop } from './TasksFiltersDesktop';
import { TasksFiltersMobile } from './TasksFiltersMobile';

// ── Shared sub-components (used by Desktop) ─────────────────────────

export function MultiSelectPopover({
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
            <label
              key={option.value}
              className="flex items-center gap-2 px-2.5 py-1.5 text-sm hover:bg-muted transition-colors cursor-pointer"
            >
              <Checkbox
                checked={selected.includes(option.value)}
                onCheckedChange={() => onToggle(option.value)}
                className="h-3.5 w-3.5"
              />
              {option.label}
            </label>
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

export function AgentMultiSelect({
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
            <label
              key={member.id}
              className="flex items-center gap-2 px-2.5 py-1.5 text-sm hover:bg-muted transition-colors cursor-pointer"
            >
              <Checkbox
                checked={selected.includes(member.id)}
                onCheckedChange={() => onToggle(member.id)}
                className="h-3.5 w-3.5"
              />
              <span className="truncate">{member.full_name}</span>
            </label>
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

// ── Shared props interface for Desktop & Mobile ─────────────────────

export interface TasksFiltersSharedProps {
  filters: Filters;
  onFiltersChange: (filters: Filters) => void;
  selectedStatuses: string[];
  selectedTypes: string[];
  selectedPriorities: string[];
  selectedAgents: string[];
  statusFilterOptions: readonly { value: string; label: string }[];
  members: { id: string; full_name: string; avatar_url: string | null }[];
  hasActiveFilters: boolean;
  hasDateFilter: boolean;
  dateLabel: string | null;
  clearFilters: () => void;
  clearDateRange: () => void;
  toggleArrayFilter: (
    key: 'taskType' | 'status' | 'priority' | 'assignedTo',
    value: string
  ) => void;
  getAgentLabel: () => string;
  typeOpen: boolean;
  setTypeOpen: (v: boolean) => void;
  statusOpen: boolean;
  setStatusOpen: (v: boolean) => void;
  priorityOpen: boolean;
  setPriorityOpen: (v: boolean) => void;
  agentOpen: boolean;
  setAgentOpen: (v: boolean) => void;
}

// ── Orchestrator ────────────────────────────────────────────────────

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

  // Extend TASK_STATUSES with pseudo-status "Restante" for filter UI
  const STATUS_FILTER_OPTIONS = [
    ...TASK_STATUSES,
    { value: 'overdue' as const, label: 'Restante', color: 'orange' as const },
  ];

  const [searchValue, setSearchValue] = useState(filters.search || '');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [mobileBatchOpen, setMobileBatchOpen] = useState(false);

  // Popover open states
  const [typeOpen, setTypeOpen] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const [priorityOpen, setPriorityOpen] = useState(false);
  const [agentOpen, setAgentOpen] = useState(false);

  // Keep a ref to the latest filters to avoid stale closures.
  const filtersRef = useRef(filters);
  useEffect(() => {
    filtersRef.current = filters;
  }, [filters]);

  // Sync local search if parent clears/changes filters externally.
  useEffect(() => {
    setSearchValue(filters.search || '');
  }, [filters.search]);

  // Push the search term up immediately. useTasksPaginated debounces it once
  // (300ms) before issuing the network request — debouncing here too would
  // make every keystroke wait ~600ms before firing.
  useEffect(() => {
    if (searchValue !== filtersRef.current.search) {
      onFiltersChange({ ...filtersRef.current, search: searchValue || undefined });
    }
  }, [searchValue, onFiltersChange]);

  const hasDateFilter = !!(filters.dueDateFrom || filters.dueDateTo);
  const dateLabel = hasDateFilter
    ? `${filters.dueDateFrom || '...'} → ${filters.dueDateTo || '...'}`
    : null;

  const selectedTypes = filters.taskType || [];
  const selectedStatuses = filters.status || [];
  const selectedPriorities = filters.priority || [];
  const selectedAgents = filters.assignedTo || [];

  const hasActiveFilters = !!(
    filters.search ||
    selectedPriorities.length > 0 ||
    selectedAgents.length > 0 ||
    selectedTypes.length > 0 ||
    filters.dueDateFrom ||
    filters.dueDateTo ||
    selectedStatuses.length > 0 ||
    filters.agentOnly
  );

  const activeFilterCount = [
    selectedStatuses.length > 0,
    selectedPriorities.length > 0,
    selectedAgents.length > 0,
    selectedTypes.length > 0,
    hasDateFilter,
    filters.agentOnly,
  ].filter(Boolean).length;

  const clearFilters = () => {
    setSearchValue('');
    onFiltersChange({});
  };

  const clearDateRange = () => {
    onFiltersChange({ ...filters, dueDateFrom: undefined, dueDateTo: undefined });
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

  const shared: TasksFiltersSharedProps = {
    filters,
    onFiltersChange,
    selectedStatuses,
    selectedTypes,
    selectedPriorities,
    selectedAgents,
    statusFilterOptions: STATUS_FILTER_OPTIONS,
    members,
    hasActiveFilters,
    hasDateFilter,
    dateLabel,
    clearFilters,
    clearDateRange,
    toggleArrayFilter,
    getAgentLabel,
    typeOpen,
    setTypeOpen,
    statusOpen,
    setStatusOpen,
    priorityOpen,
    setPriorityOpen,
    agentOpen,
    setAgentOpen,
  };

  return (
    <div className="space-y-2">
      <TasksFiltersMobile
        {...shared}
        searchValue={searchValue}
        onSearchChange={setSearchValue}
        onExport={onExport}
        selectedCount={selectedCount}
        onBatchExport={onBatchExport}
        onBatchComplete={onBatchComplete}
        onBatchReassign={onBatchReassign}
        onBatchDelete={onBatchDelete}
        onClearSelection={onClearSelection}
        mobileFiltersOpen={mobileFiltersOpen}
        setMobileFiltersOpen={setMobileFiltersOpen}
        mobileBatchOpen={mobileBatchOpen}
        setMobileBatchOpen={setMobileBatchOpen}
        activeFilterCount={activeFilterCount}
      />

      <TasksFiltersDesktop
        {...shared}
        searchValue={searchValue}
        onSearchChange={setSearchValue}
        onExport={onExport}
      />
    </div>
  );
}
