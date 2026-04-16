import { CalendarDays, Download, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { TASK_PRIORITIES, TASK_TYPES } from '@/hooks/useTasks';
import type { TasksFiltersSharedProps } from './TasksFilters';
import { AgentMultiSelect, MultiSelectPopover } from './TasksFilters';

interface TasksFiltersDesktopProps extends TasksFiltersSharedProps {
  searchValue: string;
  onSearchChange: (value: string) => void;
  onExport?: () => void;
}

export function TasksFiltersDesktop({
  filters,
  onFiltersChange,
  searchValue,
  onSearchChange,
  onExport,
  selectedStatuses,
  selectedTypes,
  selectedPriorities,
  selectedAgents,
  statusFilterOptions,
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
}: TasksFiltersDesktopProps) {
  return (
    <div className="hidden lg:flex lg:flex-wrap gap-2 items-center">
      <div className="relative flex-1 min-w-[160px] max-w-[250px]">
        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
        <Input
          placeholder="Cauta in task-uri..."
          value={searchValue}
          onChange={(e) => onSearchChange(e.target.value)}
          className="pl-8 h-8 text-sm"
        />
      </div>

      <MultiSelectPopover
        open={statusOpen}
        onOpenChange={setStatusOpen}
        selected={selectedStatuses}
        options={statusFilterOptions}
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
  );
}
