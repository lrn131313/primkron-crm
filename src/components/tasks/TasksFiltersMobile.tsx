import {
  CheckCircle2,
  ChevronsUpDown,
  Download,
  Search,
  SlidersHorizontal,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { DatePicker } from '@/components/ui/date-picker';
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
import { TASK_PRIORITIES, TASK_TYPES } from '@/hooks/useTasks';
import { cn } from '@/lib/utils';
import type { TasksFiltersSharedProps } from './TasksFilters';

interface TasksFiltersMobileProps extends TasksFiltersSharedProps {
  searchValue: string;
  onSearchChange: (value: string) => void;
  onExport?: () => void;
  selectedCount: number;
  onBatchExport?: () => void;
  onBatchComplete?: () => void;
  onBatchReassign?: () => void;
  onBatchDelete?: () => void;
  onClearSelection?: () => void;
  mobileFiltersOpen: boolean;
  setMobileFiltersOpen: (open: boolean) => void;
  mobileBatchOpen: boolean;
  setMobileBatchOpen: (open: boolean) => void;
  activeFilterCount: number;
}

export function TasksFiltersMobile({
  filters,
  onFiltersChange,
  searchValue,
  onSearchChange,
  onExport,
  selectedCount,
  onBatchExport,
  onBatchComplete,
  onBatchReassign,
  onBatchDelete,
  onClearSelection,
  selectedStatuses,
  selectedTypes,
  selectedPriorities,
  selectedAgents,
  statusFilterOptions,
  members,
  hasActiveFilters,
  hasDateFilter,
  clearFilters,
  clearDateRange,
  toggleArrayFilter,
  mobileFiltersOpen,
  setMobileFiltersOpen,
  mobileBatchOpen,
  setMobileBatchOpen,
  activeFilterCount,
}: TasksFiltersMobileProps) {
  return (
    <div className="lg:hidden space-y-2">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Caută în task-uri..."
          value={searchValue}
          onChange={(e) => onSearchChange(e.target.value)}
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
              <MobileFilterControls
                filters={filters}
                onFiltersChange={onFiltersChange}
                selectedStatuses={selectedStatuses}
                selectedTypes={selectedTypes}
                selectedPriorities={selectedPriorities}
                selectedAgents={selectedAgents}
                statusFilterOptions={statusFilterOptions}
                members={members}
                hasDateFilter={hasDateFilter}
                clearDateRange={clearDateRange}
                toggleArrayFilter={toggleArrayFilter}
              />

              {hasActiveFilters && (
                <Button variant="secondary" size="sm" onClick={clearFilters} className="w-full h-8">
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
  );
}

// Mobile filter dropdowns (inside the Sheet body) — Popover pattern matching CustomersFilters
function MobileFilterControls({
  filters,
  onFiltersChange,
  selectedStatuses,
  selectedTypes,
  selectedPriorities,
  selectedAgents,
  statusFilterOptions,
  members,
  hasDateFilter,
  clearDateRange,
  toggleArrayFilter,
}: {
  filters: TasksFiltersMobileProps['filters'];
  onFiltersChange: TasksFiltersMobileProps['onFiltersChange'];
  selectedStatuses: string[];
  selectedTypes: string[];
  selectedPriorities: string[];
  selectedAgents: string[];
  statusFilterOptions: readonly { value: string; label: string }[];
  members: { id: string; full_name: string; avatar_url: string | null }[];
  hasDateFilter: boolean;
  clearDateRange: () => void;
  toggleArrayFilter: (
    key: 'taskType' | 'status' | 'priority' | 'assignedTo',
    value: string
  ) => void;
}) {
  const [statusOpen, setStatusOpen] = useState(false);
  const [typeOpen, setTypeOpen] = useState(false);
  const [priorityOpen, setPriorityOpen] = useState(false);
  const [agentOpen, setAgentOpen] = useState(false);

  const triggerCls = 'w-full justify-between font-normal h-8 text-sm';
  const chevronCls = 'ml-2 h-4 w-4 shrink-0 opacity-50';
  const popoverCls = 'w-[--radix-popover-trigger-width] p-0';
  const itemCls =
    'flex items-center gap-2 px-3 py-2 text-sm hover:bg-muted transition-colors text-left';
  const resetCls =
    'flex items-center gap-2 px-3 py-2 text-sm text-muted-foreground hover:bg-muted transition-colors';

  const getStatusLabel = () => {
    if (selectedStatuses.length === 0) return 'Status';
    if (selectedStatuses.length === 1)
      return statusFilterOptions.find((s) => s.value === selectedStatuses[0])?.label || 'Status';
    return `${selectedStatuses.length} statusuri`;
  };

  const getTypeLabel = () => {
    if (selectedTypes.length === 0) return 'Tip Task';
    if (selectedTypes.length === 1)
      return TASK_TYPES.find((t) => t.value === selectedTypes[0])?.label || 'Tip Task';
    return `${selectedTypes.length} tipuri`;
  };

  const getPriorityLabel = () => {
    if (selectedPriorities.length === 0) return 'Prioritate';
    if (selectedPriorities.length === 1)
      return TASK_PRIORITIES.find((p) => p.value === selectedPriorities[0])?.label || 'Prioritate';
    return `${selectedPriorities.length} priorități`;
  };

  const getAgentLabel = () => {
    if (selectedAgents.length === 0) return 'Agent';
    if (selectedAgents.length === 1)
      return members.find((m) => m.id === selectedAgents[0])?.full_name || 'Agent';
    return `${selectedAgents.length} agenți`;
  };

  return (
    <>
      {/* Status */}
      <div className="space-y-1.5">
        <label className="text-sm font-medium text-muted-foreground">Status</label>
        <Popover open={statusOpen} onOpenChange={setStatusOpen}>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              role="combobox"
              className={cn(triggerCls, selectedStatuses.length > 0 && 'border-primary/50')}
            >
              {getStatusLabel()}
              <ChevronsUpDown className={chevronCls} />
            </Button>
          </PopoverTrigger>
          <PopoverContent className={popoverCls} align="start">
            <div className="flex flex-col">
              {statusFilterOptions.map((status) => (
                <button
                  key={status.value}
                  type="button"
                  className={itemCls}
                  onClick={() => toggleArrayFilter('status', status.value)}
                >
                  <Checkbox
                    checked={selectedStatuses.includes(status.value)}
                    className="pointer-events-none"
                  />
                  {status.label}
                </button>
              ))}
              {selectedStatuses.length > 0 && (
                <>
                  <div className="border-t" />
                  <button
                    type="button"
                    className={resetCls}
                    onClick={() => {
                      selectedStatuses.forEach((v) => toggleArrayFilter('status', v));
                      setStatusOpen(false);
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

      {/* Task Type */}
      <div className="space-y-1.5">
        <label className="text-sm font-medium text-muted-foreground">Tip Task</label>
        <Popover open={typeOpen} onOpenChange={setTypeOpen}>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              role="combobox"
              className={cn(triggerCls, selectedTypes.length > 0 && 'border-primary/50')}
            >
              {getTypeLabel()}
              <ChevronsUpDown className={chevronCls} />
            </Button>
          </PopoverTrigger>
          <PopoverContent className={popoverCls} align="start">
            <div className="flex flex-col">
              {TASK_TYPES.map((type) => (
                <button
                  key={type.value}
                  type="button"
                  className={itemCls}
                  onClick={() => toggleArrayFilter('taskType', type.value)}
                >
                  <Checkbox
                    checked={selectedTypes.includes(type.value)}
                    className="pointer-events-none"
                  />
                  {type.label}
                </button>
              ))}
              {selectedTypes.length > 0 && (
                <>
                  <div className="border-t" />
                  <button
                    type="button"
                    className={resetCls}
                    onClick={() => {
                      selectedTypes.forEach((v) => toggleArrayFilter('taskType', v));
                      setTypeOpen(false);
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

      {/* Priority */}
      <div className="space-y-1.5">
        <label className="text-sm font-medium text-muted-foreground">Prioritate</label>
        <Popover open={priorityOpen} onOpenChange={setPriorityOpen}>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              role="combobox"
              className={cn(triggerCls, selectedPriorities.length > 0 && 'border-primary/50')}
            >
              {getPriorityLabel()}
              <ChevronsUpDown className={chevronCls} />
            </Button>
          </PopoverTrigger>
          <PopoverContent className={popoverCls} align="start">
            <div className="flex flex-col">
              {TASK_PRIORITIES.map((priority) => (
                <button
                  key={priority.value}
                  type="button"
                  className={itemCls}
                  onClick={() => toggleArrayFilter('priority', priority.value)}
                >
                  <Checkbox
                    checked={selectedPriorities.includes(priority.value)}
                    className="pointer-events-none"
                  />
                  {priority.label}
                </button>
              ))}
              {selectedPriorities.length > 0 && (
                <>
                  <div className="border-t" />
                  <button
                    type="button"
                    className={resetCls}
                    onClick={() => {
                      selectedPriorities.forEach((v) => toggleArrayFilter('priority', v));
                      setPriorityOpen(false);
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

      {/* Agent */}
      <div className="space-y-1.5">
        <label className="text-sm font-medium text-muted-foreground">Agent</label>
        <Popover open={agentOpen} onOpenChange={setAgentOpen}>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              role="combobox"
              className={cn(triggerCls, selectedAgents.length > 0 && 'border-primary/50')}
            >
              {getAgentLabel()}
              <ChevronsUpDown className={chevronCls} />
            </Button>
          </PopoverTrigger>
          <PopoverContent className={popoverCls} align="start">
            <div className="flex flex-col max-h-[280px] overflow-auto">
              {members.map((member) => (
                <button
                  key={member.id}
                  type="button"
                  className={itemCls}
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
            {selectedAgents.length > 0 && (
              <>
                <div className="border-t" />
                <button
                  type="button"
                  className={cn(resetCls, 'w-full')}
                  onClick={() => {
                    selectedAgents.forEach((v) => toggleArrayFilter('assignedTo', v));
                    setAgentOpen(false);
                  }}
                >
                  <X className="h-3.5 w-3.5" /> Resetează
                </button>
              </>
            )}
          </PopoverContent>
        </Popover>
      </div>

      {/* Date Range */}
      <div className="space-y-1.5">
        <span className="text-sm font-medium text-muted-foreground">Perioadă</span>
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="w-12 shrink-0 text-xs text-muted-foreground">De la</span>
            <div className="min-w-0 flex-1">
              <DatePicker
                value={filters.dueDateFrom || ''}
                onChange={(value) =>
                  onFiltersChange({ ...filters, dueDateFrom: value || undefined })
                }
                placeholder="Selectează data"
                className="h-8 text-sm"
              />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-12 shrink-0 text-xs text-muted-foreground">Până la</span>
            <div className="min-w-0 flex-1">
              <DatePicker
                value={filters.dueDateTo || ''}
                onChange={(value) => onFiltersChange({ ...filters, dueDateTo: value || undefined })}
                placeholder="Selectează data"
                className="h-8 text-sm"
              />
            </div>
          </div>
        </div>
        {hasDateFilter && (
          <Button variant="ghost" size="sm" className="w-full text-sm" onClick={clearDateRange}>
            <X className="h-3 w-3 mr-1" /> Șterge perioadă
          </Button>
        )}
      </div>
    </>
  );
}
