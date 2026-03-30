import { ChevronsUpDown, Download, Search, SlidersHorizontal, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { Switch } from '@/components/ui/switch';
import {
  DEAL_PRIORITIES,
  LEAD_SOURCES,
  PIPELINE_STAGES,
  type PipelineFilters as PipelineFiltersType,
} from '@/hooks/usePipeline';
import { useTeamMembers } from '@/hooks/useTeamMembers';
import { cn } from '@/lib/utils';

// Extracted OUTSIDE to prevent unmount/remount on parent re-render
const MultiSelectPopover = ({
  open,
  onOpenChange,
  label,
  items,
  selected,
  onToggle,
  onReset,
  width = 'sm:w-[150px]',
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
        role="combobox"
        size={mobileWidth ? undefined : 'sm'}
        className={cn(
          mobileWidth || width,
          'justify-between font-normal',
          !mobileWidth && 'text-xs h-8',
          selected.length > 0 && 'border-primary/50'
        )}
      >
        {label}
        <ChevronsUpDown
          className={cn('shrink-0 opacity-50', mobileWidth ? 'ml-2 h-4 w-4' : 'h-3.5 w-3.5 ml-1.5')}
        />
      </Button>
    </PopoverTrigger>
    <PopoverContent className={cn(mobileWidth ? 'w-[200px]' : 'w-[180px]', 'p-0')} align="start">
      <div className="flex flex-col max-h-[280px] overflow-auto">
        {items.map((item) => (
          <button
            key={item.value}
            type="button"
            className={cn(
              'flex items-center gap-2 hover:bg-muted transition-colors text-left',
              mobileWidth ? 'px-3 py-2 text-sm' : 'px-2.5 py-1.5 text-xs'
            )}
            onClick={() => onToggle(item.value)}
          >
            <Checkbox
              checked={selected.includes(item.value)}
              className={cn('pointer-events-none', !mobileWidth && 'h-3.5 w-3.5')}
            />
            {item.label}
          </button>
        ))}
      </div>
      {selected.length > 0 && (
        <>
          <div className="border-t" />
          <button
            type="button"
            className={cn(
              'flex items-center gap-2 text-muted-foreground hover:bg-muted transition-colors w-full',
              mobileWidth ? 'px-3 py-2 text-sm' : 'px-2.5 py-1.5 text-xs'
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

interface PipelineFiltersProps {
  filters: PipelineFiltersType;
  onFiltersChange: (filters: PipelineFiltersType) => void;
  onExport?: () => void;
  selectedCount?: number;
  onBatchStatusChange?: (status: string) => void;
  onBatchDelete?: () => void;
  onClearSelection?: () => void;
}

export const PipelineFilters = ({
  filters,
  onFiltersChange,
  onExport,
  selectedCount = 0,
  onBatchStatusChange,
  onBatchDelete,
  onClearSelection,
}: PipelineFiltersProps) => {
  const { members: teamMembers } = useTeamMembers();
  const [searchValue, setSearchValue] = useState(filters.search || '');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [stageOpen, setStageOpen] = useState(false);
  const [agentOpen, setAgentOpen] = useState(false);
  const [sourceOpen, setSourceOpen] = useState(false);
  const [priorityOpen, setPriorityOpen] = useState(false);
  const [mobileStageOpen, setMobileStageOpen] = useState(false);
  const [mobileAgentOpen, setMobileAgentOpen] = useState(false);
  const [mobileSourceOpen, setMobileSourceOpen] = useState(false);
  const [mobilePriorityOpen, setMobilePriorityOpen] = useState(false);

  const selectedStages = filters.stage || [];
  const selectedAgents = filters.assignedTo || [];
  const selectedSources = filters.source || [];
  const selectedPriorities = filters.priority || [];

  // Keep a ref to latest filters to avoid stale closure in debounce
  const filtersRef = useRef(filters);
  filtersRef.current = filters;

  // Debounce search by 300ms
  useEffect(() => {
    const timeoutId = setTimeout(() => {
      if (searchValue !== filtersRef.current.search) {
        onFiltersChange({ ...filtersRef.current, search: searchValue || undefined });
      }
    }, 300);
    return () => clearTimeout(timeoutId);
  }, [searchValue, onFiltersChange]);

  const hasActiveFilters = !!(
    filters.search ||
    (filters.stage && filters.stage.length > 0) ||
    (filters.assignedTo && filters.assignedTo.length > 0) ||
    (filters.source && filters.source.length > 0) ||
    (filters.priority && filters.priority.length > 0) ||
    filters.dateFrom ||
    filters.dateTo
  );

  const activeFilterCount = [
    filters.stage && filters.stage.length > 0,
    filters.assignedTo && filters.assignedTo.length > 0,
    filters.source && filters.source.length > 0,
    filters.priority && filters.priority.length > 0,
    filters.dateFrom || filters.dateTo,
  ].filter(Boolean).length;

  const clearFilters = () => {
    setSearchValue('');
    onFiltersChange({ showClosed: filters.showClosed });
  };

  // Toggle helpers
  const toggleStage = (value: string) => {
    const current = selectedStages;
    const next = current.includes(value) ? current.filter((v) => v !== value) : [...current, value];
    onFiltersChange({ ...filters, stage: next.length > 0 ? next : undefined });
  };

  const toggleAgent = (id: string) => {
    const current = selectedAgents;
    const next = current.includes(id) ? current.filter((v) => v !== id) : [...current, id];
    onFiltersChange({ ...filters, assignedTo: next.length > 0 ? next : undefined });
  };

  const toggleSource = (value: string) => {
    const current = selectedSources;
    const next = current.includes(value) ? current.filter((v) => v !== value) : [...current, value];
    onFiltersChange({ ...filters, source: next.length > 0 ? next : undefined });
  };

  const togglePriority = (value: string) => {
    const current = selectedPriorities;
    const next = current.includes(value) ? current.filter((v) => v !== value) : [...current, value];
    onFiltersChange({ ...filters, priority: next.length > 0 ? next : undefined });
  };

  // Labels
  const getStageLabel = () => {
    if (selectedStages.length === 0) return 'Etapă';
    if (selectedStages.length === 1)
      return PIPELINE_STAGES.find((s) => s.value === selectedStages[0])?.label || 'Etapă';
    return `${selectedStages.length} etape`;
  };

  const getAgentLabel = () => {
    if (selectedAgents.length === 0) return 'Agent';
    if (selectedAgents.length === 1) {
      const member = (teamMembers || []).find((m) => m.id === selectedAgents[0]);
      return member?.full_name || 'Agent';
    }
    return `${selectedAgents.length} agenți`;
  };

  const getSourceLabel = () => {
    if (selectedSources.length === 0) return 'Sursă';
    if (selectedSources.length === 1)
      return LEAD_SOURCES.find((s) => s.value === selectedSources[0])?.label || 'Sursă';
    return `${selectedSources.length} surse`;
  };

  const getPriorityLabel = () => {
    if (selectedPriorities.length === 0) return 'Prioritate';
    if (selectedPriorities.length === 1)
      return DEAL_PRIORITIES.find((p) => p.value === selectedPriorities[0])?.label || 'Prioritate';
    return `${selectedPriorities.length} priorități`;
  };

  const validMembers = (teamMembers || []).filter(
    (member) => member.id && typeof member.id === 'string' && member.id.trim() !== ''
  );

  // Desktop filter controls
  const desktopFilterControls = () => (
    <>
      <MultiSelectPopover
        open={stageOpen}
        onOpenChange={setStageOpen}
        label={getStageLabel()}
        items={PIPELINE_STAGES.map((s) => ({ value: s.value, label: s.label }))}
        selected={selectedStages}
        onToggle={toggleStage}
        onReset={() => onFiltersChange({ ...filters, stage: undefined })}
        width="sm:w-[140px]"
      />

      <MultiSelectPopover
        open={priorityOpen}
        onOpenChange={setPriorityOpen}
        label={getPriorityLabel()}
        items={DEAL_PRIORITIES.map((p) => ({ value: p.value, label: p.label }))}
        selected={selectedPriorities}
        onToggle={togglePriority}
        onReset={() => onFiltersChange({ ...filters, priority: undefined })}
        width="sm:w-[150px]"
      />

      <MultiSelectPopover
        open={agentOpen}
        onOpenChange={setAgentOpen}
        label={getAgentLabel()}
        items={validMembers.map((m) => ({ value: m.id, label: m.full_name }))}
        selected={selectedAgents}
        onToggle={toggleAgent}
        onReset={() => onFiltersChange({ ...filters, assignedTo: undefined })}
      />

      <MultiSelectPopover
        open={sourceOpen}
        onOpenChange={setSourceOpen}
        label={getSourceLabel()}
        items={LEAD_SOURCES.map((s) => ({ value: s.value, label: s.label }))}
        selected={selectedSources}
        onToggle={toggleSource}
        onReset={() => onFiltersChange({ ...filters, source: undefined })}
        width="sm:w-[140px]"
      />

      <div className="flex items-center gap-2">
        <Switch
          id="show-closed-desktop"
          checked={filters.showClosed || false}
          onCheckedChange={(checked) => onFiltersChange({ ...filters, showClosed: checked })}
        />
        <Label htmlFor="show-closed-desktop" className="text-xs cursor-pointer whitespace-nowrap">
          Închise
        </Label>
      </div>
    </>
  );

  // Mobile filter controls (inside Sheet)
  const mobileFilterControls = () => (
    <>
      <div className="space-y-1.5">
        <label className="text-xs font-medium text-muted-foreground">Etapă</label>
        <MultiSelectPopover
          open={mobileStageOpen}
          onOpenChange={setMobileStageOpen}
          label={getStageLabel()}
          items={PIPELINE_STAGES.map((s) => ({ value: s.value, label: s.label }))}
          selected={selectedStages}
          onToggle={toggleStage}
          onReset={() => onFiltersChange({ ...filters, stage: undefined })}
          mobileWidth="w-full"
        />
      </div>

      <div className="space-y-1.5">
        <label className="text-xs font-medium text-muted-foreground">Prioritate</label>
        <MultiSelectPopover
          open={mobilePriorityOpen}
          onOpenChange={setMobilePriorityOpen}
          label={getPriorityLabel()}
          items={DEAL_PRIORITIES.map((p) => ({ value: p.value, label: p.label }))}
          selected={selectedPriorities}
          onToggle={togglePriority}
          onReset={() => onFiltersChange({ ...filters, priority: undefined })}
          mobileWidth="w-full"
        />
      </div>

      <div className="space-y-1.5">
        <label className="text-xs font-medium text-muted-foreground">Agent</label>
        <MultiSelectPopover
          open={mobileAgentOpen}
          onOpenChange={setMobileAgentOpen}
          label={getAgentLabel()}
          items={validMembers.map((m) => ({ value: m.id, label: m.full_name }))}
          selected={selectedAgents}
          onToggle={toggleAgent}
          onReset={() => onFiltersChange({ ...filters, assignedTo: undefined })}
          mobileWidth="w-full"
        />
      </div>

      <div className="space-y-1.5">
        <label className="text-xs font-medium text-muted-foreground">Sursă</label>
        <MultiSelectPopover
          open={mobileSourceOpen}
          onOpenChange={setMobileSourceOpen}
          label={getSourceLabel()}
          items={LEAD_SOURCES.map((s) => ({ value: s.value, label: s.label }))}
          selected={selectedSources}
          onToggle={toggleSource}
          onReset={() => onFiltersChange({ ...filters, source: undefined })}
          mobileWidth="w-full"
        />
      </div>

      <div className="space-y-1.5">
        <label className="text-xs font-medium text-muted-foreground">Perioadă</label>
        <div className="flex items-center gap-2">
          <Input
            type="date"
            value={filters.dateFrom || ''}
            onChange={(e) => onFiltersChange({ ...filters, dateFrom: e.target.value || undefined })}
            className="flex-1"
          />
          <span className="text-xs text-muted-foreground">–</span>
          <Input
            type="date"
            value={filters.dateTo || ''}
            onChange={(e) => onFiltersChange({ ...filters, dateTo: e.target.value || undefined })}
            className="flex-1"
          />
        </div>
      </div>

      <div className="flex items-center gap-2 pt-2">
        <Switch
          id="show-closed-mobile"
          checked={filters.showClosed || false}
          onCheckedChange={(checked) => onFiltersChange({ ...filters, showClosed: checked })}
        />
        <Label htmlFor="show-closed-mobile" className="text-sm cursor-pointer">
          Afișează lead-uri închise
        </Label>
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
            placeholder="Caută lead..."
            value={searchValue}
            onChange={(e) => setSearchValue(e.target.value)}
            className="pl-9"
          />
        </div>
        <div className="space-y-2">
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
                  <Button variant="secondary" size="sm" onClick={clearFilters} className="w-full">
                    <X className="h-4 w-4 mr-1" />
                    Resetează toate filtrele
                  </Button>
                )}
              </div>
            </SheetContent>
          </Sheet>

          {selectedCount === 0 && onExport && (
            <Button variant="outline" className="w-full" size="sm" onClick={onExport}>
              <Download className="h-4 w-4 mr-1.5" />
              Export CSV
            </Button>
          )}
        </div>

        {/* Mobile batch actions — FAB bottom-right */}
        {selectedCount > 0 && (
          <div
            className="fixed right-4 z-30 flex flex-col items-end gap-2"
            style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 1.5rem)' }}
          >
            <div className="bg-background border rounded-lg shadow-lg p-1.5 flex flex-col gap-0.5 min-w-[170px] max-h-[60vh] overflow-auto overscroll-contain animate-in fade-in-0 zoom-in-95 slide-in-from-bottom-2">
              {onBatchStatusChange && (
                <>
                  <p className="px-3 pt-1.5 pb-1 text-xs font-medium text-muted-foreground">
                    Schimbă etapă
                  </p>
                  {PIPELINE_STAGES.map((s) => (
                    <button
                      key={s.value}
                      type="button"
                      className="flex items-center gap-2 px-3 py-1.5 text-sm hover:bg-muted rounded-md transition-colors text-left"
                      onClick={() => onBatchStatusChange(s.value)}
                    >
                      {s.label}
                    </button>
                  ))}
                  <div className="border-t my-1" />
                </>
              )}
              {onBatchDelete && (
                <button
                  type="button"
                  className="flex items-center gap-2 px-3 py-1.5 text-sm hover:bg-muted rounded-md transition-colors text-left text-destructive"
                  onClick={onBatchDelete}
                >
                  <Trash2 className="h-3.5 w-3.5" /> Șterge
                </button>
              )}
              <div className="border-t my-1" />
              {onClearSelection && (
                <button
                  type="button"
                  className="flex items-center gap-2 px-3 py-1.5 text-sm text-muted-foreground hover:bg-muted rounded-md transition-colors text-left"
                  onClick={onClearSelection}
                >
                  <X className="h-3.5 w-3.5" /> Deselectează
                </button>
              )}
            </div>
            <button
              type="button"
              className="h-14 w-14 rounded-full bg-primary text-primary-foreground shadow-lg flex items-center justify-center text-lg font-bold hover:bg-primary/90 transition-colors"
              onClick={() => {}}
            >
              {selectedCount}
            </button>
          </div>
        )}
      </div>

      {/* Desktop */}
      <div className="hidden lg:flex lg:flex-wrap gap-2 items-center">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            placeholder="Caută lead..."
            value={searchValue}
            onChange={(e) => setSearchValue(e.target.value)}
            className="pl-8 h-8 text-xs"
          />
        </div>

        {desktopFilterControls()}

        {hasActiveFilters && (
          <Button variant="ghost" size="sm" onClick={clearFilters}>
            <X className="h-4 w-4 mr-1" />
            Resetează
          </Button>
        )}

        {/* Export / Batch actions — pushed to the right */}
        {selectedCount > 0 ? (
          <div className="ml-auto flex items-center gap-2 shrink-0">
            <Badge variant="secondary" className="shrink-0 h-9 px-3 flex items-center text-xs">
              {selectedCount} selectați
            </Badge>
            {onBatchStatusChange && (
              <Select onValueChange={onBatchStatusChange}>
                <SelectTrigger className="h-8 w-[155px] text-xs">
                  <SelectValue placeholder="Schimbă etapă" />
                </SelectTrigger>
                <SelectContent>
                  {PIPELINE_STAGES.map((s) => (
                    <SelectItem key={s.value} value={s.value} className="text-xs">
                      {s.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            {onBatchDelete && (
              <Button variant="destructive" size="sm" onClick={onBatchDelete}>
                <Trash2 className="h-3.5 w-3.5 mr-1.5" />
                Șterge
              </Button>
            )}
            {onClearSelection && (
              <Button variant="ghost" size="sm" className="px-2" onClick={onClearSelection}>
                <X className="h-4 w-4" />
              </Button>
            )}
          </div>
        ) : (
          onExport && (
            <Button variant="outline" size="sm" onClick={onExport} className="ml-auto shrink-0">
              <Download className="h-4 w-4 mr-1.5" />
              Export CSV
            </Button>
          )
        )}
      </div>
    </div>
  );
};
