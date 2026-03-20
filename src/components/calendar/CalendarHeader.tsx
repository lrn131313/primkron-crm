import { endOfWeek, format, startOfWeek } from 'date-fns';
import { ro } from 'date-fns/locale';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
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

export function CalendarHeader({
  view,
  onViewChange,
  currentDate,
  onNavigate,
  activeFilters,
  onToggleFilter,
  selectedAgent,
  onAgentChange,
  agents,
  canFilterAgents = true,
  isMobile,
}: CalendarHeaderProps) {
  const viewOptions = isMobile ? MOBILE_VIEW_OPTIONS : VIEW_OPTIONS;

  return (
    <div className="flex flex-col gap-3 sm:gap-4">
      {/* Top row: view toggle + period label + navigation */}
      {/* Mobile: stacked in 2 rows */}
      {isMobile ? (
        <>
          {/* Mobile row 1: period label centered */}
          <div className="text-center select-none">
            <h2 className="text-base font-bold capitalize">{getPeriodLabel(view, currentDate)}</h2>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              Azi: {format(new Date(), 'EEEE, d MMMM', { locale: ro })}
            </p>
          </div>
          {/* Mobile row 2: view toggle + nav + doar ale mele */}
          <div className="flex items-center justify-between gap-2">
            <ToggleGroup
              type="single"
              value={view}
              onValueChange={(val) => val && onViewChange(val as CalendarViewType)}
              className="bg-muted rounded-md p-1 shrink-0"
            >
              {viewOptions.map((opt) => (
                <ToggleGroupItem
                  key={opt.value}
                  value={opt.value}
                  className="text-xs px-3 py-1.5 data-[state=on]:bg-background data-[state=on]:shadow-sm rounded-md"
                >
                  {opt.label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            <div className="flex items-center gap-1.5">
              {canFilterAgents && (
                <Select value={selectedAgent} onValueChange={onAgentChange}>
                  <SelectTrigger className="h-10 w-[120px] text-xs">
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
              <Button
                variant="outline"
                size="icon"
                className="h-10 w-10"
                onClick={() => onNavigate('prev')}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="text-xs px-3 h-10"
                onClick={() => onNavigate('today')}
              >
                Azi
              </Button>
              <Button
                variant="outline"
                size="icon"
                className="h-10 w-10"
                onClick={() => onNavigate('next')}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </>
      ) : (
        /* Desktop: single row */
        <div className="flex items-center justify-between gap-4">
          <ToggleGroup
            type="single"
            value={view}
            onValueChange={(val) => val && onViewChange(val as CalendarViewType)}
            className="bg-muted rounded-md p-1 shrink-0"
          >
            {viewOptions.map((opt) => (
              <ToggleGroupItem
                key={opt.value}
                value={opt.value}
                className="text-xs sm:text-sm px-3 py-1.5 data-[state=on]:bg-background data-[state=on]:shadow-sm rounded-md"
              >
                {opt.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>

          <div className="text-center min-w-[280px] select-none">
            <h2 className="text-lg sm:text-xl font-bold capitalize">
              {getPeriodLabel(view, currentDate)}
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Azi: {format(new Date(), 'EEEE, d MMMM yyyy', { locale: ro })}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="outline"
              size="icon"
              className="h-9 w-9"
              onClick={() => onNavigate('prev')}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="text-sm px-4"
              onClick={() => onNavigate('today')}
            >
              Azi
            </Button>
            <Button
              variant="outline"
              size="icon"
              className="h-9 w-9"
              onClick={() => onNavigate('next')}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {/* Filter badges — scrollable on mobile */}
      <div
        className={cn(
          'flex items-center gap-2',
          isMobile ? 'overflow-x-auto pb-1 -mx-1 px-1 scrollbar-none' : 'flex-wrap'
        )}
      >
        {FILTER_OPTIONS.map((filter) => {
          const colors = EVENT_COLORS[filter];
          const isActive = activeFilters.includes(filter);
          return (
            <button
              key={filter}
              onClick={() => onToggleFilter(filter)}
              className={cn(
                'inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium transition-colors border whitespace-nowrap shrink-0',
                isActive
                  ? cn(colors.bg, colors.text, colors.border)
                  : 'bg-muted text-muted-foreground border-transparent opacity-50 hover:opacity-75'
              )}
            >
              <span className={cn('h-2 w-2 rounded-full', colors.dot)} />
              {EVENT_LABELS[filter]}
            </button>
          );
        })}
        {!isMobile && (
          <div className="flex items-center gap-2 shrink-0 ml-auto">
            {canFilterAgents && (
              <Select value={selectedAgent} onValueChange={onAgentChange}>
                <SelectTrigger className="h-7 w-[160px] text-xs">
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
            <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              <span className="h-0.5 w-4 bg-red-500 rounded-full" />
              Ora curentă
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
