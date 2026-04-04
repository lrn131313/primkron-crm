import dayGridPlugin from '@fullcalendar/daygrid';
import interactionPlugin from '@fullcalendar/interaction';
import FullCalendar from '@fullcalendar/react';
import timeGridPlugin from '@fullcalendar/timegrid';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import '@/styles/fullcalendar-overrides.css';
import type {
  DateClickArg,
  DatesSetArg,
  DayCellContentArg,
  DayHeaderContentArg,
  EventClickArg,
  EventContentArg,
  EventInput,
} from '@fullcalendar/core';
import { format, isSameDay } from 'date-fns';
import { ro } from 'date-fns/locale';
import {
  ArrowRight,
  Car,
  CarFront,
  CheckSquare,
  Clock,
  DollarSign,
  ExternalLink,
  Tag,
  User,
  UserCheck,
  Wrench,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  type CalendarEvent,
  type CalendarEventType,
  EVENT_COLORS,
  EVENT_LABELS,
  TASK_SUBTYPE_LABELS,
} from '@/hooks/useCalendarEvents';
import { cn } from '@/lib/utils';

/** Extended props for "+X mai mult" pseudo-events in week/day views */
interface MoreEventProps {
  type: 'more';
  date: Date;
  _moreDay: Date;
  _moreHour: number;
  _dayColumn?: number;
  _totalCols?: number;
}

// Hex colors matching Tailwind classes used in EVENT_COLORS
const TYPE_HEX_COLORS: Record<CalendarEventType, string> = {
  test_drive: '#3b82f6',
  service: '#f97316',
  sale: '#22c55e',
  task: '#a855f7',
};

// Default event duration in minutes per type (used when endDate is missing)
const DEFAULT_DURATION_MINUTES: Record<CalendarEventType, number> = {
  test_drive: 45,
  service: 60,
  sale: 30,
  task: 30,
};

// Icons per event type
const TYPE_ICONS: Record<CalendarEventType, React.ElementType> = {
  test_drive: CarFront,
  service: Wrench,
  sale: DollarSign,
  task: CheckSquare,
};

const FALLBACK_EVENT_TYPE: CalendarEventType = 'task';

function getSafeEventType(
  type: CalendarEvent['type'] | string | null | undefined
): CalendarEventType {
  if (type === 'test_drive' || type === 'service' || type === 'sale' || type === 'task') {
    return type;
  }
  return FALLBACK_EVENT_TYPE;
}

// Map our view names to FullCalendar view names
const VIEW_MAP: Record<'month' | 'week' | 'day', string> = {
  month: 'dayGridMonth',
  week: 'timeGridWeek',
  day: 'timeGridDay',
};

interface FullCalendarViewProps {
  events: CalendarEvent[];
  currentDate: Date;
  view: 'month' | 'week' | 'day';
  onDateChange: (date: Date) => void;
  onViewChange: (view: 'month' | 'week' | 'day') => void;
  onEventClick?: (event: CalendarEvent) => void;
  isMobile?: boolean;
}

export function FullCalendarView({
  events,
  currentDate,
  view,
  onDateChange,
  onViewChange,
  onEventClick,
  isMobile,
}: FullCalendarViewProps) {
  const calendarRef = useRef<FullCalendar>(null);
  const navigate = useNavigate();
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(null);
  const [selectedDay, setSelectedDay] = useState<Date | null>(null);
  // For week view: hour-slot inline popover (day + specific hour + anchor position)
  const [selectedHourSlot, setSelectedHourSlot] = useState<{
    day: Date;
    hour: number;
    x: number;
    y: number;
    width: number;
  } | null>(null);
  const hourSlotRef = useRef<HTMLDivElement>(null);
  const skipDatesSetRef = useRef(false);

  // Events for the selected day popup (month view / date click)
  const dayEvents = useMemo(() => {
    if (!selectedDay) return [];
    return events
      .filter((e) => isSameDay(e.date, selectedDay))
      .sort((a, b) => a.date.getTime() - b.date.getTime());
  }, [events, selectedDay]);

  // Events for the selected hour-slot popup (week view "+more")
  const hourSlotEvents = useMemo(() => {
    if (!selectedHourSlot) return [];
    return events
      .filter(
        (e) =>
          isSameDay(e.date, selectedHourSlot.day) && e.date.getHours() === selectedHourSlot.hour
      )
      .sort((a, b) => a.date.getTime() - b.date.getTime());
  }, [events, selectedHourSlot]);

  // Convert CalendarEvent[] to FullCalendar EventInput[]
  const fcEvents: EventInput[] = useMemo(() => {
    // Week view: group by hour, stack as pills, "+X mai mult" for overflow
    if (view === 'week') {
      const MAX_VISIBLE = 3;
      const PILL_MINUTES = 14;

      // Group events by day+hour
      const grouped = new Map<string, CalendarEvent[]>();
      events.forEach((e) => {
        const d = e.date;
        const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}-${d.getHours()}`;
        if (!grouped.has(key)) grouped.set(key, []);
        grouped.get(key)?.push(e);
      });

      // Sort each group by time
      grouped.forEach((group) => group.sort((a, b) => a.date.getTime() - b.date.getTime()));

      const result: EventInput[] = [];

      grouped.forEach((group) => {
        const hourStart = new Date(group[0].date);
        hourStart.setMinutes(0, 0, 0);

        const visible = group.slice(0, MAX_VISIBLE);
        const remaining = group.length - MAX_VISIBLE;

        visible.forEach((event, index) => {
          const start = new Date(hourStart.getTime() + index * PILL_MINUTES * 60000);
          const end = new Date(start.getTime() + PILL_MINUTES * 60000);
          result.push({
            id: event.id,
            title: event.customerName || event.title,
            start,
            end,
            extendedProps: { ...event },
            backgroundColor: 'transparent',
            borderColor: 'transparent',
          });
        });

        // Add "+X mai mult" pseudo-event
        if (remaining > 0) {
          const moreStart = new Date(hourStart.getTime() + MAX_VISIBLE * PILL_MINUTES * 60000);
          const moreEnd = new Date(moreStart.getTime() + PILL_MINUTES * 60000);
          result.push({
            id: `more-${hourStart.toISOString()}`,
            title: `+ ${remaining} mai mult`,
            start: moreStart,
            end: moreEnd,
            extendedProps: {
              type: 'more',
              date: hourStart,
              _moreDay: hourStart,
              _moreHour: hourStart.getHours(),
            },
            backgroundColor: 'transparent',
            borderColor: 'transparent',
          });
        }
      });

      return result;
    }

    // Day view: compact pills with fixed 20-min duration + greedy column assignment
    if (view === 'day') {
      const DAY_PILL_MINUTES = 20;

      // Only include events for the current day
      const currentDayEvents = events.filter((e) => isSameDay(e.date, currentDate));
      const sorted = [...currentDayEvents].sort((a, b) => a.date.getTime() - b.date.getTime());

      // Greedy interval coloring: assign each event to the first available column
      const columnEnds: number[] = []; // tracks end-time of last event in each column
      const columnMap = new Map<string, number>();

      for (const event of sorted) {
        const start = event.date.getTime();
        const end = start + DAY_PILL_MINUTES * 60000;

        let assigned = -1;
        for (let i = 0; i < columnEnds.length; i++) {
          if (start >= columnEnds[i]) {
            columnEnds[i] = end;
            assigned = i;
            break;
          }
        }
        if (assigned === -1) {
          assigned = columnEnds.length;
          columnEnds.push(end);
        }
        columnMap.set(event.id, assigned);
      }

      // Compute concurrent column count per event (for dynamic width on mobile)
      const totalColsMap = new Map<string, number>();
      for (const event of sorted) {
        const eStart = event.date.getTime();
        const eEnd = eStart + DAY_PILL_MINUTES * 60000;
        let maxCol = 0;
        for (const other of sorted) {
          const oStart = other.date.getTime();
          const oEnd = oStart + DAY_PILL_MINUTES * 60000;
          if (oStart < eEnd && oEnd > eStart) {
            maxCol = Math.max(maxCol, columnMap.get(other.id) ?? 0);
          }
        }
        totalColsMap.set(event.id, maxCol + 1);
      }

      return sorted.map((event) => {
        const col = columnMap.get(event.id) ?? 0;
        const end = new Date(event.date.getTime() + DAY_PILL_MINUTES * 60000);
        return {
          id: event.id,
          title: event.customerName || event.title,
          start: event.date,
          end,
          extendedProps: { ...event, _dayColumn: col, _totalCols: totalColsMap.get(event.id) ?? 1 },
          backgroundColor: 'transparent',
          borderColor: 'transparent',
        };
      });
    }

    // Month view: normal behavior with real durations
    return events.map((event) => {
      let end = event.endDate;
      if (!end) {
        const durationMs = DEFAULT_DURATION_MINUTES[event.type] * 60 * 1000;
        end = new Date(event.date.getTime() + durationMs);
      }
      return {
        id: event.id,
        title: event.customerName || event.title,
        start: event.date,
        end,
        extendedProps: { ...event },
        backgroundColor: 'transparent',
        borderColor: 'transparent',
      };
    });
  }, [events, view, currentDate]);

  // Close hour-slot popover on scroll (prevents detached floating popover)
  // Skip scroll events originating inside the popover itself
  useEffect(() => {
    if (!selectedHourSlot) return;
    const handleScroll = (e: Event) => {
      if (hourSlotRef.current?.contains(e.target as Node)) return;
      setSelectedHourSlot(null);
    };
    window.addEventListener('scroll', handleScroll, true);
    return () => window.removeEventListener('scroll', handleScroll, true);
  }, [selectedHourSlot]);

  // Sync currentDate from parent to FullCalendar
  useEffect(() => {
    const api = calendarRef.current?.getApi();
    if (!api) return;
    if (!isSameDay(api.getDate(), currentDate)) {
      api.gotoDate(currentDate);
    }
  }, [currentDate]);

  // Sync view from parent to FullCalendar
  useEffect(() => {
    const api = calendarRef.current?.getApi();
    if (!api) return;
    const targetView = VIEW_MAP[view];
    if (api.view.type !== targetView) {
      skipDatesSetRef.current = true;
      // Defer changeView to avoid flushSync during React commit phase
      queueMicrotask(() => {
        api.changeView(targetView, currentDate);
        setTimeout(() => {
          skipDatesSetRef.current = false;
        }, 300);
      });
    }
  }, [view, currentDate]);

  // Handle date click — in month/week view: open day popup; in day view: do nothing
  const handleDateClick = useCallback((info: DateClickArg) => {
    const isTimeGrid = info.view.type === 'timeGridDay';
    if (isTimeGrid) return; // already in day view, no action needed

    // Open the day events popup
    setSelectedDay(info.date);
  }, []);

  // Navigate to day view (used by the "go to day" button)
  const goToDay = useCallback(
    (date: Date) => {
      setSelectedDay(null);
      skipDatesSetRef.current = true;
      setTimeout(() => {
        skipDatesSetRef.current = false;
      }, 100);
      onDateChange(date);
      onViewChange('day');
    },
    [onDateChange, onViewChange]
  );

  // Handle event click - close FC popover first, then open detail dialog
  const handleEventClick = useCallback(
    (info: EventClickArg) => {
      info.jsEvent.preventDefault();
      const calEvent = info.event.extendedProps as CalendarEvent;

      // Close FullCalendar's built-in "+more" popover if open
      const popoverClose = document.querySelector('.fc-popover-close') as HTMLElement;
      if (popoverClose) popoverClose.click();

      // "+X mai mult" pseudo-event → open hour-slot popover (week) or day popup (month)
      const moreProps = calEvent as unknown as MoreEventProps;
      if (moreProps.type === 'more' && moreProps._moreDay) {
        const moreDay = new Date(moreProps._moreDay);
        if (moreProps._moreHour !== undefined) {
          const hour = moreProps._moreHour;
          const eventEl = info.el;
          const isInDayView = info.view.type === 'timeGridDay';

          let anchorX: number, anchorY: number, anchorW: number;

          if (isInDayView) {
            // Day view: anchor to the clicked element directly
            const rect = eventEl.getBoundingClientRect();
            anchorX = rect.left;
            anchorY = rect.top;
            anchorW = rect.width;
          } else {
            // Week view: anchor to the slot row + column
            const hourStr = `${String(hour).padStart(2, '0')}:00:00`;
            const slotRow = document.querySelector(
              `.fc-timegrid-slot[data-time="${hourStr}"]`
            ) as HTMLElement;
            const colEl = eventEl.closest('.fc-timegrid-col') as HTMLElement;
            anchorY = slotRow
              ? slotRow.getBoundingClientRect().top
              : eventEl.getBoundingClientRect().top;
            anchorX = colEl
              ? colEl.getBoundingClientRect().left
              : eventEl.getBoundingClientRect().left;
            anchorW = colEl ? colEl.getBoundingClientRect().width : 260;
          }

          setSelectedHourSlot({
            day: moreDay,
            hour,
            x: anchorX,
            y: anchorY,
            width: anchorW,
          });
        } else {
          setSelectedDay(moreDay);
        }
        return;
      }

      if (onEventClick) {
        onEventClick(calEvent);
      } else {
        setSelectedEvent(calEvent);
      }
    },
    [onEventClick]
  );

  // Sync FullCalendar internal navigation back to parent
  // Only update currentDate when the user navigates via FC's own prev/next buttons.
  // If currentDate is already within the visible range, don't overwrite it
  // (avoids resetting "today" to "monday of this week" when switching views).
  const handleDatesSet = useCallback(
    (info: DatesSetArg) => {
      if (skipDatesSetRef.current) {
        skipDatesSetRef.current = false;
        return;
      }
      const viewStart = info.view.currentStart;
      const viewEnd = info.view.currentEnd;
      // If currentDate is already inside the visible range, keep it
      if (currentDate >= viewStart && currentDate < viewEnd) {
        return;
      }
      // User navigated outside current range (prev/next) — sync to new start
      if (!isSameDay(viewStart, currentDate)) {
        onDateChange(viewStart);
      }
    },
    [onDateChange, currentDate]
  );

  // Custom day cell content for month view — adds "go to day" button
  const renderDayCellContent = useCallback(
    (arg: DayCellContentArg) => {
      return (
        <div className="fc-day-header-custom flex items-center justify-between w-full px-1">
          <span className="fc-daygrid-day-number">{arg.dayNumberText}</span>
          <button
            className="fc-goto-day-btn opacity-0 focus-visible:opacity-100 transition-opacity h-5 w-5 rounded flex items-center justify-center hover:bg-muted text-muted-foreground hover:text-foreground"
            title="Vezi ziua"
            onClick={(e) => {
              e.stopPropagation();
              e.preventDefault();
              goToDay(arg.date);
            }}
          >
            <ArrowRight className="h-3 w-3" />
          </button>
        </div>
      );
    },
    [goToDay]
  );

  // Custom day header — month view: weekday only; week view: adds "go to day" button
  const renderDayHeaderContent = useCallback(
    (arg: DayHeaderContentArg) => {
      // Month view: show only weekday name without number
      if (arg.view.type === 'dayGridMonth') {
        const dayName = arg.date.toLocaleDateString('ro-RO', { weekday: 'short' }).toUpperCase();
        return <span>{dayName}</span>;
      }
      // Day view: just show the text as-is
      if (arg.view.type !== 'timeGridWeek') {
        return <span>{arg.text}</span>;
      }
      return (
        <div className="fc-week-header-custom flex items-center justify-between w-full gap-0.5 leading-none">
          <span>{arg.text}</span>
          <button
            className="fc-goto-day-btn opacity-0 focus-visible:opacity-100 transition-opacity h-3.5 w-3.5 rounded flex items-center justify-center hover:bg-muted text-muted-foreground hover:text-foreground"
            title="Vezi ziua"
            onClick={(e) => {
              e.stopPropagation();
              e.preventDefault();
              goToDay(arg.date);
            }}
          >
            <ArrowRight className="h-2.5 w-2.5" />
          </button>
        </div>
      );
    },
    [goToDay]
  );

  // Get the display label per event type
  const getEventLabel = useCallback((event: CalendarEvent) => {
    switch (event.type) {
      case 'service':
        return event.carInfo || event.title;
      case 'test_drive':
      case 'sale':
        return event.customerName || event.title;
      default:
        return event.title;
    }
  }, []);

  // Custom event content renderer
  const renderEventContent = useCallback(
    (arg: EventContentArg) => {
      const event = arg.event.extendedProps as CalendarEvent;
      const isWeek = arg.view.type === 'timeGridWeek';
      const isDay = arg.view.type === 'timeGridDay';

      // Week view: "+X mai mult" pseudo-event (check BEFORE accessing type colors)
      if (isWeek && (event as unknown as MoreEventProps).type === 'more') {
        return (
          <div className="text-xs text-muted-foreground cursor-pointer hover:text-foreground px-2 py-0.5 font-medium">
            {arg.event.title}
          </div>
        );
      }

      const type = getSafeEventType(event.type);
      const hexColor = TYPE_HEX_COLORS[type];
      const TypeIcon = TYPE_ICONS[type];
      const label = getEventLabel(event);

      // Day view: compact pill with border-left, time + label
      // Callback ref tags the parent harness with column data so CSS !important
      // overrides FC's inline positioning — runs on every render, not just mount.
      if (isDay) {
        const col = (event as unknown as MoreEventProps)._dayColumn ?? 0;
        const totalCols = (event as unknown as MoreEventProps)._totalCols ?? 1;
        const startTime = format(event.date, 'HH:mm');
        return (
          <div
            ref={(el) => {
              if (!el) return;
              const harness = el.closest('.fc-timegrid-event-harness') as HTMLElement;
              if (!harness) return;
              harness.setAttribute('data-day-col', '');
              if (isMobile) {
                // Percentage-based side-by-side for mobile
                harness.style.setProperty('--day-col-idx', String(col));
                harness.style.setProperty('--day-col-total', String(totalCols));
              } else {
                harness.style.setProperty('--day-col-left', `${col * 227}px`);
              }
            }}
            className="flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xs w-full overflow-hidden cursor-pointer transition-colors hover:bg-muted/50"
            style={{
              borderLeft: `3px solid ${hexColor}`,
              backgroundColor: `${hexColor}18`,
            }}
          >
            <TypeIcon className="h-3 w-3 shrink-0" style={{ color: hexColor }} />
            <span className="font-medium truncate" style={{ color: hexColor }}>
              {startTime} {label}
            </span>
          </div>
        );
      }

      // Week view: compact pill with original time
      if (isWeek) {
        const startTime = format(event.date, 'HH:mm');
        return (
          <div
            className="flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xs w-full overflow-hidden cursor-pointer"
            style={{ backgroundColor: `${hexColor}22` }}
          >
            <TypeIcon className="h-3 w-3 shrink-0" style={{ color: hexColor }} />
            <span className="truncate font-medium" style={{ color: hexColor }}>
              {startTime} {label}
            </span>
          </div>
        );
      }

      // Month view: pill with time + label
      return (
        <div
          className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] w-full overflow-hidden cursor-pointer"
          style={{ backgroundColor: `${hexColor}22` }}
        >
          <TypeIcon className="h-2.5 w-2.5 shrink-0" style={{ color: hexColor }} />
          <span className="truncate font-medium" style={{ color: hexColor }}>
            {arg.timeText && `${arg.timeText} `}
            {label}
          </span>
        </div>
      );
    },
    [getEventLabel, isMobile]
  );

  // Day view: count events for the current date
  const dayEventCount = useMemo(() => {
    if (view !== 'day') return 0;
    return events.filter((e) => isSameDay(e.date, currentDate)).length;
  }, [events, currentDate, view]);

  return (
    <>
      <div className={cn(isMobile && view !== 'day' && 'overflow-x-auto')}>
        <div
          className={cn(
            'fc-wrapper',
            view === 'day' && 'fc-wrapper--day',
            isMobile && view !== 'day' && 'min-w-[700px]'
          )}
        >
          {/* Day view: custom date + event count bar (replaces hidden FC header) — hidden on mobile, CalendarHeader already shows the date */}
          {view === 'day' && !isMobile && (
            <div className="flex items-center justify-between px-3 py-[0.5rem] bg-muted border border-border border-b-0 rounded-t-md">
              <span className="text-[0.65rem] font-medium text-muted-foreground uppercase tracking-[0.05em]">
                {format(currentDate, 'EEEE, d MMMM yyyy', { locale: ro })}
              </span>
              <span className="text-[0.65rem] text-muted-foreground">
                {dayEventCount} {dayEventCount === 1 ? 'eveniment' : 'evenimente'}
              </span>
            </div>
          )}
          <FullCalendar
            ref={calendarRef}
            plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin]}
            initialView={VIEW_MAP[view]}
            initialDate={currentDate}
            headerToolbar={false}
            locale="ro"
            firstDay={1}
            slotMinTime="06:00:00"
            slotMaxTime="23:00:00"
            slotDuration={view === 'week' ? '01:00:00' : '00:30:00'}
            height="auto"
            allDaySlot={false}
            nowIndicator={true}
            editable={false}
            selectable={false}
            dayMaxEvents={3}
            moreLinkText={(n) => `+ ${n} mai mult`}
            slotEventOverlap={view === 'day'}
            events={fcEvents}
            eventContent={renderEventContent}
            dayCellContent={renderDayCellContent}
            dayHeaderContent={renderDayHeaderContent}
            dateClick={handleDateClick}
            eventClick={handleEventClick}
            datesSet={handleDatesSet}
            dayHeaderFormat={{ weekday: 'short', day: 'numeric', omitCommas: true }}
            slotLabelFormat={{
              hour: '2-digit',
              minute: '2-digit',
              hour12: false,
            }}
            eventTimeFormat={{
              hour: '2-digit',
              minute: '2-digit',
              hour12: false,
            }}
          />
        </div>
      </div>

      {/* Day events popup — shown when clicking a day in month/week view */}
      <Dialog
        open={!!selectedDay}
        onOpenChange={(open) => {
          if (!open) setSelectedDay(null);
        }}
      >
        {selectedDay && (
          <DialogContent className="sm:max-w-md max-h-[60vh] flex flex-col">
            <DialogHeader className="shrink-0">
              <DialogTitle className="text-sm font-bold capitalize">
                {format(selectedDay, 'EEEE, d MMMM', { locale: ro })}
              </DialogTitle>
              <DialogDescription className="sr-only">
                Evenimente pentru {format(selectedDay, 'd MMMM yyyy', { locale: ro })}
              </DialogDescription>
              <Button
                variant="outline"
                size="sm"
                className="gap-1 text-[11px] w-fit mt-1 h-7"
                onClick={() => goToDay(selectedDay)}
              >
                Vezi ziua
                <ArrowRight className="h-3 w-3" />
              </Button>
            </DialogHeader>

            <div className="flex-1 overflow-y-auto space-y-2 pr-1 min-h-0">
              {dayEvents.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-6">
                  Niciun eveniment în această zi
                </p>
              ) : (
                dayEvents.map((event) => {
                  const eventType = getSafeEventType(event.type);
                  const hexColor = TYPE_HEX_COLORS[eventType];
                  const TypeIcon = TYPE_ICONS[eventType];

                  return (
                    <div
                      key={event.id}
                      className="rounded-md p-2.5 border-l-3 cursor-pointer hover:bg-muted/50 transition-colors"
                      style={{
                        borderLeftColor: hexColor,
                        backgroundColor: `${hexColor}10`,
                      }}
                      onClick={() => {
                        setSelectedDay(null);
                        navigate(event.actionUrl);
                      }}
                    >
                      {/* Header: type badge + time */}
                      <div className="flex items-center justify-between mb-1">
                        <div className="flex items-center gap-1">
                          <TypeIcon className="h-3 w-3" style={{ color: hexColor }} />
                          <span
                            className="text-[10px] font-bold uppercase tracking-wide"
                            style={{ color: hexColor }}
                          >
                            {eventType === 'task' && event.taskSubType
                              ? TASK_SUBTYPE_LABELS[event.taskSubType]
                              : EVENT_LABELS[eventType]}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 text-[11px] text-muted-foreground">
                          <Clock className="h-2.5 w-2.5" />
                          {format(event.date, 'HH:mm')}
                        </div>
                      </div>

                      {/* Customer name */}
                      <p className="text-[13px] font-semibold">
                        {event.customerName || event.title}
                      </p>

                      {/* Details */}
                      <div className="text-[11px] text-muted-foreground mt-0.5">
                        {event.carInfo && <span>{event.carInfo}</span>}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </DialogContent>
        )}
      </Dialog>

      {/* Hour-slot inline popover — shown when clicking "+more" in week view */}
      {selectedHourSlot && (
        <>
          {/* Backdrop to close on outside click */}
          <div className="fixed inset-0 z-40" onClick={() => setSelectedHourSlot(null)} />
          <div
            ref={hourSlotRef}
            className="fixed z-50 bg-card border border-border rounded-md shadow-lg max-h-[50vh] flex flex-col overflow-hidden"
            style={{
              minWidth: 220,
              maxWidth: 320,
              left: Math.min(selectedHourSlot.x, window.innerWidth - 328),
              top: Math.min(selectedHourSlot.y, window.innerHeight - 300),
            }}
          >
            {/* Header */}
            <div className="flex items-center justify-between px-3 pt-2.5 pb-2 border-b bg-muted/50">
              <span className="text-xs font-semibold text-foreground">
                {format(selectedHourSlot.day, 'd MMMM yyyy', { locale: ro })}
              </span>
              <button
                className="h-5 w-5 rounded flex items-center justify-center hover:bg-muted text-muted-foreground hover:text-foreground"
                onClick={() => setSelectedHourSlot(null)}
              >
                ×
              </button>
            </div>
            <div className="text-[10px] text-muted-foreground px-3 py-1 border-b">
              {String(selectedHourSlot.hour).padStart(2, '0')}:00 –{' '}
              {String(selectedHourSlot.hour + 1).padStart(2, '0')}:00
            </div>

            {/* Event list */}
            <div className="flex-1 overflow-y-auto py-1">
              {hourSlotEvents.map((event) => {
                const eventType = getSafeEventType(event.type);
                const hexColor = TYPE_HEX_COLORS[eventType];
                const TypeIcon = TYPE_ICONS[eventType];
                const label = event.customerName || event.carInfo || event.title;

                return (
                  <div
                    key={event.id}
                    className="px-2 py-1 cursor-pointer hover:bg-accent/50 transition-colors"
                    onClick={() => {
                      setSelectedHourSlot(null);
                      navigate(event.actionUrl);
                    }}
                  >
                    <div
                      className="flex items-center gap-1.5 rounded-md px-2 py-1"
                      style={{ backgroundColor: `${hexColor}18` }}
                    >
                      <TypeIcon className="h-3 w-3 shrink-0" style={{ color: hexColor }} />
                      <span className="text-xs font-medium truncate" style={{ color: hexColor }}>
                        {format(event.date, 'HH:mm')} {label}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}

      {/* Single event detail dialog */}
      <Dialog
        open={!!selectedEvent}
        onOpenChange={(open) => {
          if (!open) setSelectedEvent(null);
        }}
      >
        {selectedEvent && (
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              {(() => {
                const eventType = getSafeEventType(selectedEvent.type);
                return (
                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                    <Badge
                      variant="outline"
                      className={cn(
                        'rounded-md text-xs font-medium',
                        EVENT_COLORS[eventType].bg,
                        EVENT_COLORS[eventType].text
                      )}
                    >
                      {eventType === 'task' && selectedEvent.taskSubType
                        ? TASK_SUBTYPE_LABELS[selectedEvent.taskSubType]
                        : EVENT_LABELS[eventType]}
                    </Badge>
                  </div>
                );
              })()}
              <DialogTitle className="text-base">{selectedEvent.title}</DialogTitle>
              <DialogDescription className="sr-only">Detalii eveniment calendar</DialogDescription>
            </DialogHeader>

            <div className="space-y-3 text-sm">
              <div className="flex items-center gap-2 text-muted-foreground">
                <Clock className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {format(selectedEvent.date, 'EEEE, d MMMM yyyy, HH:mm', {
                    locale: ro,
                  })}
                </span>
              </div>

              {selectedEvent.customerName && (
                <div className="flex items-center gap-2 text-muted-foreground">
                  <User className="h-3.5 w-3.5 shrink-0" />
                  <span>{selectedEvent.customerName}</span>
                </div>
              )}

              {selectedEvent.carInfo && (
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Car className="h-3.5 w-3.5 shrink-0" />
                  <span>{selectedEvent.carInfo}</span>
                </div>
              )}

              {selectedEvent.assignedTo && (
                <div className="flex items-center gap-2 text-muted-foreground">
                  <UserCheck className="h-3.5 w-3.5 shrink-0" />
                  <span>{selectedEvent.assignedTo}</span>
                </div>
              )}

              {selectedEvent.priority && (
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Tag className="h-3.5 w-3.5 shrink-0" />
                  <span className="capitalize">Prioritate: {selectedEvent.priority}</span>
                </div>
              )}
            </div>

            <div className="border-t pt-3 mt-2">
              <Button
                variant="ghost"
                size="sm"
                className="w-full justify-between text-sm"
                onClick={() => {
                  navigate(selectedEvent.actionUrl);
                  setSelectedEvent(null);
                }}
              >
                Deschide pagina
                <ExternalLink className="h-3.5 w-3.5" />
              </Button>
            </div>
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}
