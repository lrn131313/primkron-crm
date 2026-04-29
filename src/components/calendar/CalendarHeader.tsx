import { endOfWeek, format, startOfWeek } from 'date-fns';
import { ro } from 'date-fns/locale';
import { ChevronLeft, ChevronRight, ChevronsUpDown, X } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { type CalendarEventType, EVENT_COLORS, EVENT_LABELS } from '@/hooks/useCalendarEvents';
import { cn } from '@/lib/utils';

export type CalendarViewType = 'month' | 'week' | 'day';
export type EventTypeFilter = CalendarEventType;

export interface AgentOption {
  id: string;
  fullName: string;
}

interface CalendarHeaderProps {
  view: CalendarViewType;
  onViewChange: (view: CalendarViewType) => void;
  currentDate: Date;
  onNavigate: (direction: 'prev' | 'next' | 'today') => void;
  activeFilters: EventTypeFilter[];
  onToggleFilter: (filter: EventTypeFilter) => void;
  onClearFilters: () => void;
  selectedAgent: string;
  onAgentChange: (value: string) => void;
  agents: AgentOption[];
  canFilterAgents?: boolean;
  isMobile?: boolean;
}

const VIEW_OPTIONS: { value: CalendarViewType; label: string }[] = [
  { value: 'month', label: 'Lună' },
  { value: 'week', label: 'Săpt.' },
  { value: 'day', label: 'Zi' },
];

const MOBILE_VIEW_OPTIONS: { value: CalendarViewType; label: string }[] = [
  { value: 'month', label: 'Lună' },
  { value: 'day', label: 'Zi' },
];

const FILTER_OPTIONS: EventTypeFilter[] = ['test_drive', 'service', 'sale', 'task'];

function getPeriodLabel(view: CalendarViewType, date: Date): string {
  switch (view) {
    case 'month':
      return format(date, 'LLLL yyyy', { locale: ro });
    case 'week': {
      const weekStart = startOfWeek(date, { weekStartsOn: 1 });
      const weekEnd = endOfWeek(date, { weekStartsOn: 1 });
      const startStr = format(weekStart, 'd', { locale: ro });
      const endStr = format(weekEnd, 'd MMM yyyy', { locale: ro });
      if (weekStart.getMonth() !== weekEnd.getMonth()) {
        return `${format(weekStart, 'd MMM', { locale: ro })} - ${endStr}`;
      }
      return `${startStr} - ${endStr}`;
    }
    case 'day':
      return format(date, 'EEEE, d MMMM yyyy', { locale: ro });
    default:
      return '';
  }
}

function getViewLabel(view: CalendarViewType): string {
  return VIEW_OPTIONS.find((o) => o.value === view)?.label ?? 'Lună';
}

function getFilterLabel(activeFilters: EventTypeFilter[]): string {
  if (activeFilters.length === 0 || activeFilters.length === FILTER_OPTIONS.length)
    return 'Tip eveniment';
  if (activeFilters.length === 1) return EVENT_LABELS[activeFilters[0]];
  return `${activeFilters.length} tipuri`;
}

export function CalendarHeader({
  view,
  onViewChange,
  currentDate,
  onNavigate,
  activeFilters,
  onToggleFilter,
  onClearFilters,
  selectedAgent,
  onAgentChange,
  agents,
  canFilterAgents = true,
  isMobile,
}: CalendarHeaderProps) {
  const viewOptions = isMobile ? MOBILE_VIEW_OPTIONS : VIEW_OPTIONS;
  const [filterOpen, setFilterOpen] = useState(false);
  const hasTypeFilter = activeFilters.length > 0 && activeFilters.length < FILTER_OPTIONS.length;

  return (
    <div className="flex flex-col gap-2.5">
      {isMobile ? (
        <>
          {/* Row 1: title left + navigation right */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex-1 min-w-0 select-none">
              <h2 className="text-sm font-bold capitalize truncate">
                {getPeriodLabel(view, currentDate)}
              </h2>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                Azi: {format(new Date(), 'EEEE, d MMMM', { locale: ro })}
              </p>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                onClick={() => onNavigate('prev')}
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="text-sm px-2.5 h-8"
                onClick={() => onNavigate('today')}
              >
                Azi
              </Button>
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                onClick={() => onNavigate('next')}
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
          {/* Row 2: filters */}
          <div className="flex items-center gap-2">
            <Select value={view} onValueChange={(v) => onViewChange(v as CalendarViewType)}>
              <SelectTrigger className="h-8 w-[75px] text-sm shrink-0">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {viewOptions.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Popover open={filterOpen} onOpenChange={setFilterOpen}>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  role="combobox"
                  className={cn(
                    'flex-1 justify-between font-normal text-sm h-8 min-w-0',
                    hasTypeFilter && 'border-primary/50'
                  )}
                >
                  <span className="truncate">{getFilterLabel(activeFilters)}</span>
                  <ChevronsUpDown className="ml-1.5 h-3.5 w-3.5 shrink-0 opacity-50" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[180px] p-0" align="start">
                <div className="flex flex-col">
                  {FILTER_OPTIONS.map((filter) => {
                    const isActive = activeFilters.includes(filter);
                    return (
                      <label
                        key={filter}
                        className="flex items-center gap-2 px-2.5 py-1.5 text-sm hover:bg-muted transition-colors cursor-pointer"
                      >
                        <Checkbox
                          checked={isActive}
                          onCheckedChange={() => onToggleFilter(filter)}
                          className="h-3.5 w-3.5"
                        />
                        {EVENT_LABELS[filter]}
                      </label>
                    );
                  })}
                  {hasTypeFilter && (
                    <>
                      <div className="border-t" />
                      <button
                        type="button"
                        className="flex items-center gap-2 px-2.5 py-1.5 text-sm text-muted-foreground hover:bg-muted transition-colors"
                        onClick={() => {
                          onClearFilters();
                          setFilterOpen(false);
                        }}
                      >
                        <X className="h-3 w-3" /> Resetează
                      </button>
                    </>
                  )}
                </div>
              </PopoverContent>
            </Popover>
            {canFilterAgents && (
              <Select value={selectedAgent} onValueChange={onAgentChange}>
                <SelectTrigger className="h-8 flex-1 text-sm min-w-0">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Toți agenții</SelectItem>
                  <SelectItem value="mine">Ale mele</SelectItem>
                  {agents.map((a) => (
                    <SelectItem key={a.id} value={a.id}>
                      {a.fullName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
        </>
      ) : (
        <>
          {/* Row 1: toggle left + period label centered (counterweight right) */}
          <div className="grid grid-cols-[auto_1fr_auto] items-center">
            <ToggleGroup
              type="single"
              value={view}
              onValueChange={(val) => val && onViewChange(val as CalendarViewType)}
              className="bg-muted rounded-md p-0.5 shrink-0"
            >
              {viewOptions.map((opt) => (
                <ToggleGroupItem
                  key={opt.value}
                  value={opt.value}
                  className="text-sm px-2.5 h-7 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground data-[state=on]:shadow-sm rounded-md"
                >
                  {opt.label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            <div className="text-center select-none">
              <h2 className="text-base font-bold capitalize">
                {getPeriodLabel(view, currentDate)}
              </h2>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                Azi: {format(new Date(), 'EEEE, d MMMM yyyy', { locale: ro })}
              </p>
            </div>
            {/* Invisible counterweight — width-only mirror of the ToggleGroup
                to keep the period label centered. aria-hidden + inert prevent
                the duplicate controls from leaking into the a11y tree. */}
            <div aria-hidden="true" className="invisible pointer-events-none" {...{ inert: '' }}>
              <ToggleGroup type="single" value="" className="bg-muted rounded-md p-0.5">
                {viewOptions.map((opt) => (
                  <ToggleGroupItem
                    key={opt.value}
                    value={opt.value}
                    className="text-sm px-2.5 py-1"
                    tabIndex={-1}
                  >
                    {opt.label}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </div>
          </div>

          {/* Row 2: filters left + navigation right */}
          <div className="flex items-center gap-2">
            {/* Event type filter */}
            <Popover open={filterOpen} onOpenChange={setFilterOpen}>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  role="combobox"
                  className={cn(
                    'sm:w-[140px] justify-between font-normal text-sm h-8',
                    hasTypeFilter && 'border-primary/50'
                  )}
                >
                  {getFilterLabel(activeFilters)}
                  <ChevronsUpDown className="ml-1.5 h-3.5 w-3.5 shrink-0 opacity-50" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[180px] p-0" align="start">
                <div className="flex flex-col">
                  {FILTER_OPTIONS.map((filter) => {
                    const isActive = activeFilters.includes(filter);
                    return (
                      <label
                        key={filter}
                        className="flex items-center gap-2 px-2.5 py-1.5 text-sm hover:bg-muted transition-colors cursor-pointer"
                      >
                        <Checkbox
                          checked={isActive}
                          onCheckedChange={() => onToggleFilter(filter)}
                          className="h-3.5 w-3.5"
                        />
                        {EVENT_LABELS[filter]}
                      </label>
                    );
                  })}
                  {hasTypeFilter && (
                    <>
                      <div className="border-t" />
                      <button
                        type="button"
                        className="flex items-center gap-2 px-2.5 py-1.5 text-sm text-muted-foreground hover:bg-muted transition-colors"
                        onClick={() => {
                          onClearFilters();
                          setFilterOpen(false);
                        }}
                      >
                        <X className="h-3 w-3" /> Resetează
                      </button>
                    </>
                  )}
                </div>
              </PopoverContent>
            </Popover>

            {/* Agent filter */}
            {canFilterAgents && (
              <Select value={selectedAgent} onValueChange={onAgentChange}>
                <SelectTrigger className="sm:w-[140px] text-sm md:text-sm h-8">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Toți agenții</SelectItem>
                  <SelectItem value="mine">Doar ale mele</SelectItem>
                  {agents.map((a) => (
                    <SelectItem key={a.id} value={a.id}>
                      {a.fullName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}

            <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
              <span className="h-0.5 w-3 bg-red-500 rounded-full" />
              Ora curentă
            </span>

            {/* Navigation — right side */}
            <div className="flex items-center gap-1.5 ml-auto shrink-0">
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                onClick={() => onNavigate('prev')}
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="text-sm px-3 h-8"
                onClick={() => onNavigate('today')}
              >
                Azi
              </Button>
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                onClick={() => onNavigate('next')}
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
