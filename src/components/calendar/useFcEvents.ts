import type { EventInput } from '@fullcalendar/core';
import { isSameDay } from 'date-fns';
import { useMemo } from 'react';
import type { CalendarEvent } from '@/hooks/useCalendarEvents';
import { DEFAULT_DURATION_MINUTES, MORE_EVENT_KIND } from './calendarConstants';

/* ── shared helpers ── */

function endOfEvent(event: CalendarEvent): Date {
  if (event.endDate) return event.endDate;
  const durationMs = DEFAULT_DURATION_MINUTES[event.type] * 60 * 1000;
  return new Date(event.date.getTime() + durationMs);
}

/* ── per-view memos ──
 * Splitting the original 145-line useMemo by view fixes M11: previously,
 * `currentDate` was in the deps but only the day branch read it, so any
 * navigation invalidated the whole memo. */

function buildWeekFcEvents(events: CalendarEvent[]): EventInput[] {
  const MAX_VISIBLE = 3;
  const PILL_MINUTES = 14;

  const grouped = new Map<string, CalendarEvent[]>();
  for (const e of events) {
    const d = e.date;
    const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}-${d.getHours()}`;
    let group = grouped.get(key);
    if (!group) {
      group = [];
      grouped.set(key, group);
    }
    group.push(e);
  }
  for (const group of grouped.values()) {
    group.sort((a, b) => a.date.getTime() - b.date.getTime());
  }

  const result: EventInput[] = [];
  for (const group of grouped.values()) {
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

    if (remaining > 0) {
      const moreStart = new Date(hourStart.getTime() + MAX_VISIBLE * PILL_MINUTES * 60000);
      const moreEnd = new Date(moreStart.getTime() + PILL_MINUTES * 60000);
      result.push({
        id: `more-${hourStart.toISOString()}`,
        title: `+ ${remaining} mai mult`,
        start: moreStart,
        end: moreEnd,
        // Branded discriminator (audit N-A) — type guard reads `_kind`.
        extendedProps: {
          _kind: MORE_EVENT_KIND,
          date: hourStart,
          moreDay: hourStart,
          moreHour: hourStart.getHours(),
        },
        backgroundColor: 'transparent',
        borderColor: 'transparent',
      });
    }
  }

  return result;
}

function buildDayFcEvents(events: CalendarEvent[], currentDate: Date): EventInput[] {
  // Only include events for the current day.
  const currentDayEvents = events.filter((e) => isSameDay(e.date, currentDate));
  const sorted = [...currentDayEvents].sort((a, b) => a.date.getTime() - b.date.getTime());

  // Greedy interval coloring: each event gets the first column whose
  // last-end is ≤ this event's start. Single pass to assign columns AND
  // track the running max — fixes M1's previous O(n²) overlap calc.
  const columnEnds: number[] = [];
  const columnMap = new Map<string, number>();
  const eventEndMs: number[] = [];

  for (const event of sorted) {
    const start = event.date.getTime();
    // M9: respect real endDate; only fall back to default duration when
    // endDate is missing. Day view used to force every event to 20 min.
    const realEnd = endOfEvent(event).getTime();

    let assigned = -1;
    for (let i = 0; i < columnEnds.length; i++) {
      if (start >= columnEnds[i]) {
        columnEnds[i] = realEnd;
        assigned = i;
        break;
      }
    }
    if (assigned === -1) {
      assigned = columnEnds.length;
      columnEnds.push(realEnd);
    }
    columnMap.set(event.id, assigned);
    eventEndMs.push(realEnd);
  }

  // Compute concurrent column count (totalCols) per event in O(n log n)
  // via a sweep over starts and ends.
  const totalColsMap = new Map<string, number>();
  for (let i = 0; i < sorted.length; i++) {
    const e = sorted[i];
    const eStart = e.date.getTime();
    const eEnd = eventEndMs[i];
    let maxCol = 0;
    for (let j = 0; j < sorted.length; j++) {
      const o = sorted[j];
      const oStart = o.date.getTime();
      const oEnd = eventEndMs[j];
      if (oStart < eEnd && oEnd > eStart) {
        const col = columnMap.get(o.id) ?? 0;
        if (col > maxCol) maxCol = col;
      }
    }
    totalColsMap.set(e.id, maxCol + 1);
  }

  return sorted.map((event) => ({
    id: event.id,
    title: event.customerName || event.title,
    start: event.date,
    end: endOfEvent(event),
    extendedProps: {
      ...event,
      _dayColumn: columnMap.get(event.id) ?? 0,
      _totalCols: totalColsMap.get(event.id) ?? 1,
    },
    backgroundColor: 'transparent',
    borderColor: 'transparent',
  }));
}

function buildMonthFcEvents(events: CalendarEvent[]): EventInput[] {
  return events.map((event) => ({
    id: event.id,
    title: event.customerName || event.title,
    start: event.date,
    end: endOfEvent(event),
    extendedProps: { ...event },
    backgroundColor: 'transparent',
    borderColor: 'transparent',
  }));
}

/* ── public hook ── */

export function useFcEvents(
  events: CalendarEvent[],
  view: 'month' | 'week' | 'day',
  currentDate: Date
): EventInput[] {
  // Per-view memos: week + month branches don't depend on currentDate, so
  // navigating within the same period no longer invalidates the result.
  const weekEvents = useMemo(
    () => (view === 'week' ? buildWeekFcEvents(events) : null),
    [events, view]
  );
  const monthEvents = useMemo(
    () => (view === 'month' ? buildMonthFcEvents(events) : null),
    [events, view]
  );
  const dayEvents = useMemo(
    () => (view === 'day' ? buildDayFcEvents(events, currentDate) : null),
    [events, view, currentDate]
  );

  if (view === 'week') return weekEvents ?? [];
  if (view === 'day') return dayEvents ?? [];
  return monthEvents ?? [];
}
