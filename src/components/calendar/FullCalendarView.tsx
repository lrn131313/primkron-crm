import dayGridPlugin from '@fullcalendar/daygrid';
import interactionPlugin from '@fullcalendar/interaction';
import FullCalendar from '@fullcalendar/react';
import timeGridPlugin from '@fullcalendar/timegrid';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import '@/styles/fullcalendar-overrides.css';
import type { DatesSetArg, EventClickArg } from '@fullcalendar/core';
import type { DateClickArg } from '@fullcalendar/interaction';
import { format, isSameDay } from 'date-fns';
import { ro } from 'date-fns/locale';
import type { CalendarEvent } from '@/hooks/useCalendarEvents';
import { cn } from '@/lib/utils';
import { isMoreEvent, type MoreEventProps, VIEW_MAP } from './calendarConstants';
import { DayEventsDialog } from './DayEventsDialog';
import { EventDetailDialog } from './EventDetailDialog';
import { createDayCellContent, createDayHeaderContent, createEventContent } from './EventRenderer';
import { type HourSlotAnchor, HourSlotPopover } from './HourSlotPopover';
import { useFcEvents } from './useFcEvents';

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
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(null);
  const [selectedDay, setSelectedDay] = useState<Date | null>(null);
  const [hourSlotAnchor, setHourSlotAnchor] = useState<HourSlotAnchor | null>(null);

  // Replaces the previous skipDatesSetRef + 100/300ms setTimeout pattern
  // (audit M2/N-E). When we navigate FullCalendar programmatically we
  // record the target start; handleDatesSet ignores any matching event,
  // and any non-matching event (= user navigation) updates parent state.
  // Event-driven, no wall-clock dependence.
  const lastProgrammaticStartRef = useRef<number | null>(null);

  const fcEvents = useFcEvents(events, view, currentDate);

  // Day popup events (filtered subset) — kept lazy via useMemo.
  const dayEvents = useMemo(() => {
    if (!selectedDay) return [];
    return events
      .filter((e) => isSameDay(e.date, selectedDay))
      .sort((a, b) => a.date.getTime() - b.date.getTime());
  }, [events, selectedDay]);

  // Hour-slot popover events (filtered subset).
  const hourSlotEvents = useMemo(() => {
    if (!hourSlotAnchor) return [];
    return events
      .filter(
        (e) => isSameDay(e.date, hourSlotAnchor.day) && e.date.getHours() === hourSlotAnchor.hour
      )
      .sort((a, b) => a.date.getTime() - b.date.getTime());
  }, [events, hourSlotAnchor]);

  // Sync currentDate from parent → FullCalendar.
  useEffect(() => {
    const api = calendarRef.current?.getApi();
    if (!api) return;
    if (!isSameDay(api.getDate(), currentDate)) {
      lastProgrammaticStartRef.current = currentDate.getTime();
      api.gotoDate(currentDate);
    }
  }, [currentDate]);

  // Sync view from parent → FullCalendar.
  useEffect(() => {
    const api = calendarRef.current?.getApi();
    if (!api) return;
    const targetView = VIEW_MAP[view];
    if (api.view.type !== targetView) {
      lastProgrammaticStartRef.current = currentDate.getTime();
      // Defer changeView to avoid flushSync during React commit phase.
      queueMicrotask(() => {
        api.changeView(targetView, currentDate);
      });
    }
  }, [view, currentDate]);

  const handleDateClick = useCallback((info: DateClickArg) => {
    if (info.view.type === 'timeGridDay') return;
    setSelectedDay(info.date);
  }, []);

  const goToDay = useCallback(
    (date: Date) => {
      setSelectedDay(null);
      lastProgrammaticStartRef.current = date.getTime();
      onDateChange(date);
      onViewChange('day');
    },
    [onDateChange, onViewChange]
  );

  // Sync FC's internal navigation back to parent. lastProgrammaticStartRef
  // gates out programmatic events; user prev/next clicks fall through.
  const handleDatesSet = useCallback(
    (info: DatesSetArg) => {
      const programmaticTarget = lastProgrammaticStartRef.current;
      if (programmaticTarget !== null) {
        // Any datesSet event consumes the pending programmatic marker so a
        // subsequent user nav still propagates.
        lastProgrammaticStartRef.current = null;
        // If the new view contains the programmatic target, this IS the
        // expected sync — don't fire onDateChange.
        if (
          info.view.currentStart.getTime() <= programmaticTarget &&
          info.view.currentEnd.getTime() > programmaticTarget
        ) {
          return;
        }
      }
      const viewStart = info.view.currentStart;
      const viewEnd = info.view.currentEnd;
      if (currentDate >= viewStart && currentDate < viewEnd) return;
      if (!isSameDay(viewStart, currentDate)) {
        onDateChange(viewStart);
      }
    },
    [onDateChange, currentDate]
  );

  // Anchor the hour-slot popover from `info.el` directly (audit H5).
  // Previously we did `document.querySelector('.fc-timegrid-slot[data-time=..]')`
  // which is brittle to FullCalendar version bumps and breaks if multiple
  // calendars mount. Anchoring from the clicked element is FC-API-stable.
  const handleEventClick = useCallback(
    (info: EventClickArg) => {
      info.jsEvent.preventDefault();
      const extended = info.event.extendedProps;

      if (isMoreEvent(extended)) {
        const moreProps = extended as MoreEventProps;
        const isInDayView = info.view.type === 'timeGridDay';

        if (isInDayView) {
          setSelectedDay(moreProps.moreDay);
        } else {
          // Anchor at the actual click position. info.el is FullCalendar's
          // harness which can be larger than the visible "+ N mai mult"
          // text — using its bottom puts the popover too far down.
          const ev = info.jsEvent as MouseEvent;
          setHourSlotAnchor({
            day: moreProps.moreDay,
            hour: moreProps.moreHour,
            x: ev.clientX - 8,
            y: ev.clientY + 8,
            width: 0,
          });
        }
        return;
      }

      const calEvent = extended as CalendarEvent;
      if (onEventClick) {
        onEventClick(calEvent);
      } else {
        setSelectedEvent(calEvent);
      }
    },
    [onEventClick]
  );

  // Render callbacks (memoized factories — keep handler identities stable).
  const renderDayCellContent = useMemo(() => createDayCellContent(goToDay), [goToDay]);
  const renderDayHeaderContent = useMemo(() => createDayHeaderContent(goToDay), [goToDay]);
  const renderEventContent = useMemo(() => createEventContent({ isMobile }), [isMobile]);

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
            slotMaxTime="22:00:00"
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
            slotLabelFormat={{ hour: '2-digit', minute: '2-digit', hour12: false }}
            eventTimeFormat={{ hour: '2-digit', minute: '2-digit', hour12: false }}
          />
        </div>
      </div>

      <DayEventsDialog
        selectedDay={selectedDay}
        dayEvents={dayEvents}
        onClose={() => setSelectedDay(null)}
        onGoToDay={goToDay}
      />

      <HourSlotPopover
        anchor={hourSlotAnchor}
        events={hourSlotEvents}
        onClose={() => setHourSlotAnchor(null)}
      />

      <EventDetailDialog event={selectedEvent} onClose={() => setSelectedEvent(null)} />
    </>
  );
}
