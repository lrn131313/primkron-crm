import { ChevronsUpDown, Download, Search, SlidersHorizontal, Trash2, X } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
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
import {
  DEAL_PRIORITIES,
  LEAD_SOURCES,
  PIPELINE_STAGES,
  type PipelineFilters as PipelineFiltersType,
} from '@/hooks/usePipeline';
import { useTeamMembers } from '@/hooks/useTeamMembers';
import { cate } from '@/lib/numarRo';
import { cn } from '@/lib/utils';

interface PipelineFiltersProps {
  filters: PipelineFiltersType;
  onFiltersChange: (filters: PipelineFiltersType) => void;
  onExport?: () => void;
  selectedCount?: number;
  onBatchStatusChange?: (status: string) => void;
  onBatchDelete?: () => void;
  onBatchExport?: () => void;
  onClearSelection?: () => void;
}

interface MultiSelectPopoverProps {
  label: string;
  ariaLabel: string;
  items: { value: string; label: string }[];
  selected: string[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onToggle: (value: string) => void;
  onReset: () => void;
  triggerClassName: string;
  optionClassName: string;
  checkboxClassName?: string;
  resetIconClassName: string;
}

const MultiSelectPopover = ({
  label,
  ariaLabel,
  items,
  selected,
  open,
  onOpenChange,
  onToggle,
  onReset,
  triggerClassName,
  optionClassName,
  checkboxClassName,
  resetIconClassName,
}: MultiSelectPopoverProps) => {
  const listId = useId();

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          role="combobox"
          aria-label={ariaLabel}
          aria-expanded={open}
          className={cn(triggerClassName, selected.length > 0 && 'border-primary/50')}
        >
          {label}
          <ChevronsUpDown className="ml-1.5 h-3.5 w-3.5 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[220px] p-0" align="start">
        <div className="flex flex-col max-h-[280px] overflow-auto">
          {items.map((item) => {
            const checkboxId = `${listId}-${item.value}`;

            return (
              <label key={item.value} htmlFor={checkboxId} className={optionClassName}>
                <Checkbox
                  id={checkboxId}
                  checked={selected.includes(item.value)}
                  onCheckedChange={() => onToggle(item.value)}
                  className={checkboxClassName}
                />
                {item.label}
              </label>
            );
          })}
        </div>
        {selected.length > 0 && (
          <>
            <div className="border-t" />
            <button
              type="button"
              className="flex items-center gap-2 px-2.5 py-1.5 text-sm text-muted-foreground hover:bg-muted transition-colors w-full"
              onClick={() => {
                onReset();
                onOpenChange(false);
              }}
            >
              <X className={resetIconClassName} /> Resetează
            </button>
          </>
        )}
      </PopoverContent>
    </Popover>
  );
};

type FilterPopover = 'stage' | 'agent' | 'priority' | 'source' | null;

export const PipelineFilters = ({
  filters,
  onFiltersChange,
  onExport,
  selectedCount = 0,
  onBatchExport,
  onBatchStatusChange,
  onBatchDelete,
  onClearSelection,
}: PipelineFiltersProps) => {
  const { members } = useTeamMembers();
  const [searchValue, setSearchValue] = useState(filters.search || '');
  const [mobilePopoverOpen, setMobilePopoverOpen] = useState<FilterPopover>(null);
  const [desktopPopoverOpen, setDesktopPopoverOpen] = useState<FilterPopover>(null);
  const [dateOpen, setDateOpen] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [mobileBatchOpen, setMobileBatchOpen] = useState(false);
  const activeOnlyId = useId();

  const selectedStages = filters.stage || [];
  const selectedPriorities = filters.priority || [];
  const selectedAgents = filters.assignedTo || [];
  const selectedSources = filters.source || [];
  const validMembers = (members || []).filter((member) => member.id && member.full_name);

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      if (searchValue !== (filters.search ?? '')) {
        onFiltersChange({ ...filters, search: searchValue || undefined });
      }
    }, 300);
    return () => clearTimeout(timeoutId);
  }, [searchValue, filters, onFiltersChange]);

  const toggleStage = (value: string) => {
    const next = selectedStages.includes(value)
      ? selectedStages.filter((item) => item !== value)
      : [...selectedStages, value];
    onFiltersChange({ ...filters, stage: next.length > 0 ? next : undefined });
  };

  const toggleAgent = (value: string) => {
    const next = selectedAgents.includes(value)
      ? selectedAgents.filter((item) => item !== value)
      : [...selectedAgents, value];
    onFiltersChange({ ...filters, assignedTo: next.length > 0 ? next : undefined });
  };

  const togglePriority = (value: string) => {
    const next = selectedPriorities.includes(value)
      ? selectedPriorities.filter((item) => item !== value)
      : [...selectedPriorities, value];
    onFiltersChange({ ...filters, priority: next.length > 0 ? next : undefined });
  };

  const toggleSource = (value: string) => {
    const next = selectedSources.includes(value)
      ? selectedSources.filter((item) => item !== value)
      : [...selectedSources, value];
    onFiltersChange({ ...filters, source: next.length > 0 ? next : undefined });
  };

  const clearFilters = () => {
    setSearchValue('');
    onFiltersChange({ showClosed: true });
  };

  const hasActiveFilters =
    filters.search ||
    (filters.stage && filters.stage.length > 0) ||
    (filters.priority && filters.priority.length > 0) ||
    (filters.assignedTo && filters.assignedTo.length > 0) ||
    (filters.source && filters.source.length > 0) ||
    filters.dateFrom ||
    filters.dateTo ||
    filters.showClosed === false;

  const activeFilterCount = [
    filters.search,
    filters.stage && filters.stage.length > 0,
    filters.priority && filters.priority.length > 0,
    filters.assignedTo && filters.assignedTo.length > 0,
    filters.source && filters.source.length > 0,
    filters.dateFrom || filters.dateTo,
    filters.showClosed === false,
  ].filter(Boolean).length;

  const getStageLabel = () => {
    if (selectedStages.length === 0) return 'Status';
    if (selectedStages.length === 1) {
      return PIPELINE_STAGES.find((item) => item.value === selectedStages[0])?.label || 'Status';
    }
    return `${selectedStages.length} statusuri`;
  };

  const getAgentLabel = () => {
    if (selectedAgents.length === 0) return 'Agent';
    if (selectedAgents.length === 1) {
      return validMembers.find((item) => item.id === selectedAgents[0])?.full_name || 'Agent';
    }
    return `${selectedAgents.length} agenți`;
  };

  const getPriorityLabel = () => {
    if (selectedPriorities.length === 0) return 'Prioritate';
    if (selectedPriorities.length === 1) {
      return (
        DEAL_PRIORITIES.find((item) => item.value === selectedPriorities[0])?.label || 'Prioritate'
      );
    }
    return `${selectedPriorities.length} priorități`;
  };

  const getSourceLabel = () => {
    if (selectedSources.length === 0) return 'Sursă';
    if (selectedSources.length === 1) {
      return LEAD_SOURCES.find((item) => item.value === selectedSources[0])?.label || 'Sursă';
    }
    return `${selectedSources.length} surse`;
  };

  const getPeriodLabel = () => {
    if (!filters.dateFrom && !filters.dateTo) return 'Perioadă';
    if (filters.dateFrom && filters.dateTo) return 'Perioadă setată';
    return filters.dateFrom ? 'De la dată' : 'Până la dată';
  };

  const desktopTriggerClass = 'sm:w-[140px] justify-between font-normal text-sm h-8';
  const mobileTriggerClass = 'w-full justify-between font-normal h-8 text-sm';
  const desktopOptionClass =
    'flex items-center gap-2 px-2.5 py-1.5 text-sm hover:bg-muted transition-colors cursor-pointer';
  const mobileOptionClass =
    'flex items-center gap-2 px-3 py-2 text-sm hover:bg-muted transition-colors cursor-pointer';

  return (
    <div className="space-y-2">
      <div className="lg:hidden space-y-2">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Lead, client, mașină..."
            aria-label="Caută lead-uri"
            value={searchValue}
            onChange={(event) => setSearchValue(event.target.value)}
            className="pl-9 h-8"
          />
        </div>

        <div className="flex gap-2">
          <Sheet open={mobileFiltersOpen} onOpenChange={setMobileFiltersOpen}>
            <SheetTrigger asChild>
              <Button variant="outline" className="flex-1 h-8" aria-label="Deschide filtrele">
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
                  <p className="text-sm font-medium text-muted-foreground">Status</p>
                  <MultiSelectPopover
                    label={getStageLabel()}
                    ariaLabel="Filtrează după status"
                    items={PIPELINE_STAGES.map((item) => ({
                      value: item.value,
                      label: item.label,
                    }))}
                    selected={selectedStages}
                    open={mobilePopoverOpen === 'stage'}
                    onOpenChange={(open) => setMobilePopoverOpen(open ? 'stage' : null)}
                    onToggle={toggleStage}
                    onReset={() => onFiltersChange({ ...filters, stage: undefined })}
                    triggerClassName={mobileTriggerClass}
                    optionClassName={mobileOptionClass}
                    resetIconClassName="h-3.5 w-3.5"
                  />
                </div>

                <div className="space-y-1.5">
                  <p className="text-sm font-medium text-muted-foreground">Agent</p>
                  <MultiSelectPopover
                    label={getAgentLabel()}
                    ariaLabel="Filtrează după agent"
                    items={validMembers.map((item) => ({
                      value: item.id,
                      label: item.full_name,
                    }))}
                    selected={selectedAgents}
                    open={mobilePopoverOpen === 'agent'}
                    onOpenChange={(open) => setMobilePopoverOpen(open ? 'agent' : null)}
                    onToggle={toggleAgent}
                    onReset={() => onFiltersChange({ ...filters, assignedTo: undefined })}
                    triggerClassName={mobileTriggerClass}
                    optionClassName={mobileOptionClass}
                    resetIconClassName="h-3.5 w-3.5"
                  />
                </div>

                <div className="space-y-1.5">
                  <p className="text-sm font-medium text-muted-foreground">Prioritate</p>
                  <MultiSelectPopover
                    label={getPriorityLabel()}
                    ariaLabel="Filtrează după prioritate"
                    items={DEAL_PRIORITIES.map((item) => ({
                      value: item.value,
                      label: item.label,
                    }))}
                    selected={selectedPriorities}
                    open={mobilePopoverOpen === 'priority'}
                    onOpenChange={(open) => setMobilePopoverOpen(open ? 'priority' : null)}
                    onToggle={togglePriority}
                    onReset={() => onFiltersChange({ ...filters, priority: undefined })}
                    triggerClassName={mobileTriggerClass}
                    optionClassName={mobileOptionClass}
                    resetIconClassName="h-3.5 w-3.5"
                  />
                </div>

                <div className="space-y-1.5">
                  <p className="text-sm font-medium text-muted-foreground">Sursă</p>
                  <MultiSelectPopover
                    label={getSourceLabel()}
                    ariaLabel="Filtrează după sursă"
                    items={LEAD_SOURCES.map((item) => ({
                      value: item.value,
                      label: item.label,
                    }))}
                    selected={selectedSources}
                    open={mobilePopoverOpen === 'source'}
                    onOpenChange={(open) => setMobilePopoverOpen(open ? 'source' : null)}
                    onToggle={toggleSource}
                    onReset={() => onFiltersChange({ ...filters, source: undefined })}
                    triggerClassName={mobileTriggerClass}
                    optionClassName={mobileOptionClass}
                    resetIconClassName="h-3.5 w-3.5"
                  />
                </div>

                <div className="space-y-1.5">
                  <p className="text-sm font-medium text-muted-foreground">Perioadă</p>
                  <div className="space-y-2">
                    <div className="space-y-1">
                      <label className="text-xs text-muted-foreground">De la</label>
                      <DatePicker
                        value={filters.dateFrom || ''}
                        onChange={(value) =>
                          onFiltersChange({ ...filters, dateFrom: value || undefined })
                        }
                        placeholder="Alege data"
                        className="h-8 text-sm w-full"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs text-muted-foreground">Până la</label>
                      <DatePicker
                        value={filters.dateTo || ''}
                        onChange={(value) =>
                          onFiltersChange({ ...filters, dateTo: value || undefined })
                        }
                        placeholder="Alege data"
                        className="h-8 text-sm w-full"
                      />
                    </div>
                  </div>
                </div>

                <label htmlFor={activeOnlyId} className="flex items-center gap-2 text-sm">
                  <Checkbox
                    id={activeOnlyId}
                    checked={filters.showClosed === false}
                    onCheckedChange={(checked) =>
                      onFiltersChange({ ...filters, showClosed: !checked })
                    }
                  />
                  <span className="text-sm font-medium text-muted-foreground">
                    Doar lead-uri active
                  </span>
                </label>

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
                    aria-label={`Acțiuni pentru ${selectedCount} lead-uri selectate`}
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
                    {cate(selectedCount, 'lead selectat', 'lead-uri selectate')}
                  </SheetTitle>
                </SheetHeader>
                {onBatchStatusChange && (
                  <div className="px-2 pt-2 pb-1">
                    <p className="px-2 py-1 text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
                      Schimbă etapă
                    </p>
                    {PIPELINE_STAGES.map((stage) => (
                      <button
                        key={stage.value}
                        type="button"
                        className="flex items-center gap-3 w-full px-3 py-2.5 text-sm rounded-md hover:bg-muted transition-colors text-left"
                        onClick={() => {
                          onBatchStatusChange(stage.value);
                          setMobileBatchOpen(false);
                        }}
                      >
                        {stage.label}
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

      <div className="hidden lg:flex lg:flex-wrap gap-2 items-center">
        <div className="relative flex-1 min-w-[160px] max-w-[250px]">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            placeholder="Lead, client, mașină..."
            aria-label="Caută lead-uri"
            value={searchValue}
            onChange={(event) => setSearchValue(event.target.value)}
            className="pl-8 h-8 text-sm"
          />
        </div>

        <MultiSelectPopover
          label={getStageLabel()}
          ariaLabel="Filtrează după status"
          items={PIPELINE_STAGES.map((item) => ({ value: item.value, label: item.label }))}
          selected={selectedStages}
          open={desktopPopoverOpen === 'stage'}
          onOpenChange={(open) => setDesktopPopoverOpen(open ? 'stage' : null)}
          onToggle={toggleStage}
          onReset={() => onFiltersChange({ ...filters, stage: undefined })}
          triggerClassName={desktopTriggerClass}
          optionClassName={desktopOptionClass}
          checkboxClassName="h-3.5 w-3.5"
          resetIconClassName="h-3 w-3"
        />

        <MultiSelectPopover
          label={getAgentLabel()}
          ariaLabel="Filtrează după agent"
          items={validMembers.map((item) => ({ value: item.id, label: item.full_name }))}
          selected={selectedAgents}
          open={desktopPopoverOpen === 'agent'}
          onOpenChange={(open) => setDesktopPopoverOpen(open ? 'agent' : null)}
          onToggle={toggleAgent}
          onReset={() => onFiltersChange({ ...filters, assignedTo: undefined })}
          triggerClassName={desktopTriggerClass}
          optionClassName={desktopOptionClass}
          checkboxClassName="h-3.5 w-3.5"
          resetIconClassName="h-3 w-3"
        />

        <MultiSelectPopover
          label={getPriorityLabel()}
          ariaLabel="Filtrează după prioritate"
          items={DEAL_PRIORITIES.map((item) => ({ value: item.value, label: item.label }))}
          selected={selectedPriorities}
          open={desktopPopoverOpen === 'priority'}
          onOpenChange={(open) => setDesktopPopoverOpen(open ? 'priority' : null)}
          onToggle={togglePriority}
          onReset={() => onFiltersChange({ ...filters, priority: undefined })}
          triggerClassName={desktopTriggerClass}
          optionClassName={desktopOptionClass}
          checkboxClassName="h-3.5 w-3.5"
          resetIconClassName="h-3 w-3"
        />

        <MultiSelectPopover
          label={getSourceLabel()}
          ariaLabel="Filtrează după sursă"
          items={LEAD_SOURCES.map((item) => ({ value: item.value, label: item.label }))}
          selected={selectedSources}
          open={desktopPopoverOpen === 'source'}
          onOpenChange={(open) => setDesktopPopoverOpen(open ? 'source' : null)}
          onToggle={toggleSource}
          onReset={() => onFiltersChange({ ...filters, source: undefined })}
          triggerClassName={desktopTriggerClass}
          optionClassName={desktopOptionClass}
          checkboxClassName="h-3.5 w-3.5"
          resetIconClassName="h-3 w-3"
        />

        <Popover open={dateOpen} onOpenChange={setDateOpen}>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              size="sm"
              className={cn(
                'sm:w-[140px] justify-between font-normal text-sm h-8',
                (filters.dateFrom || filters.dateTo) && 'border-primary/50'
              )}
              aria-label="Filtrează după perioadă"
              aria-expanded={dateOpen}
            >
              {getPeriodLabel()}
              <ChevronsUpDown className="ml-1.5 h-3.5 w-3.5 shrink-0 opacity-50" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-[260px] p-3 space-y-3" align="start">
            <div className="space-y-1.5">
              <p className="text-sm font-medium text-muted-foreground">De la</p>
              <Input
                type="date"
                aria-label="Data de început"
                value={filters.dateFrom || ''}
                onChange={(event) =>
                  onFiltersChange({ ...filters, dateFrom: event.target.value || undefined })
                }
                className="h-8"
              />
            </div>
            <div className="space-y-1.5">
              <p className="text-sm font-medium text-muted-foreground">Până la</p>
              <Input
                type="date"
                aria-label="Data de final"
                value={filters.dateTo || ''}
                onChange={(event) =>
                  onFiltersChange({ ...filters, dateTo: event.target.value || undefined })
                }
                className="h-8"
              />
            </div>
            {(filters.dateFrom || filters.dateTo) && (
              <Button
                variant="ghost"
                size="sm"
                className="text-sm h-8 px-0"
                onClick={() => {
                  onFiltersChange({
                    ...filters,
                    dateFrom: undefined,
                    dateTo: undefined,
                  });
                  setDateOpen(false);
                }}
              >
                <X className="h-3 w-3 mr-1" />
                Resetează perioada
              </Button>
            )}
          </PopoverContent>
        </Popover>

        <Button
          variant="outline"
          size="sm"
          className={cn('text-sm h-8', filters.showClosed === false && 'border-primary/50')}
          onClick={() => onFiltersChange({ ...filters, showClosed: filters.showClosed === false })}
          aria-pressed={filters.showClosed === false}
        >
          Doar active
        </Button>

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
};
