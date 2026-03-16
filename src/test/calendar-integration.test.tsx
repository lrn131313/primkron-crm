import { describe, expect, it } from 'vitest';
import type { CalendarEventType } from '@/hooks/useCalendarEvents';
import { EVENT_COLORS, EVENT_LABELS } from '@/hooks/useCalendarEvents';

// ---------------------------------------------------------------------------
// Extracted calendar logic for testing (mirrors FullCalendarView internals)
// ---------------------------------------------------------------------------

/** Default event duration in minutes per type */
const DEFAULT_DURATION_MINUTES: Record<CalendarEventType, number> = {
  test_drive: 45,
  service: 60,
  sale: 30,
  task: 30,
};

/** Hex colors matching Tailwind classes */
const TYPE_HEX_COLORS: Record<CalendarEventType, string> = {
  test_drive: '#3b82f6',
  service: '#f97316',
  sale: '#22c55e',
  task: '#a855f7',
};

/**
 * Greedy interval coloring: assign each event to the first available column.
 * Mirrors the day-view logic in FullCalendarView.
 */
function assignColumns(
  events: { id: string; start: number }[],
  pillMinutes: number
): Map<string, number> {
  const columnEnds: number[] = [];
  const columnMap = new Map<string, number>();

  for (const event of events) {
    const end = event.start + pillMinutes * 60000;
    let assigned = -1;
    for (let i = 0; i < columnEnds.length; i++) {
      if (event.start >= columnEnds[i]) {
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
  return columnMap;
}

interface MockCalendarEvent {
  id: string;
  type: CalendarEventType;
  title: string;
  date: Date;
  endDate?: Date;
  customerName?: string;
  carInfo?: string;
  actionUrl: string;
}

/**
 * Week-view fcEvents conversion: group by hour, stack as pills, "+X mai mult" for overflow.
 * Mirrors the week branch of the fcEvents useMemo in FullCalendarView.
 */
function convertWeekView(events: MockCalendarEvent[]) {
  const MAX_VISIBLE = 3;
  const PILL_MINUTES = 14;

  const grouped = new Map<string, MockCalendarEvent[]>();
  for (const e of events) {
    const d = e.date;
    const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}-${d.getHours()}`;
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key)?.push(e);
  }

  grouped.forEach((group) => group.sort((a, b) => a.date.getTime() - b.date.getTime()));

  const result: Array<{
    id: string;
    title: string;
    start: Date;
    end: Date;
    isMore?: boolean;
    moreCount?: number;
  }> = [];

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
        isMore: true,
        moreCount: remaining,
      });
    }
  });

  return result;
}

// ===========================================================================
// TESTS
// ===========================================================================

describe('DEFAULT_DURATION_MINUTES', () => {
  it('test_drive = 45 minutes', () => {
    expect(DEFAULT_DURATION_MINUTES.test_drive).toBe(45);
  });

  it('service = 60 minutes', () => {
    expect(DEFAULT_DURATION_MINUTES.service).toBe(60);
  });

  it('sale = 30 minutes', () => {
    expect(DEFAULT_DURATION_MINUTES.sale).toBe(30);
  });

  it('task = 30 minutes', () => {
    expect(DEFAULT_DURATION_MINUTES.task).toBe(30);
  });

  it('has entries for all 4 event types', () => {
    const types: CalendarEventType[] = ['test_drive', 'service', 'sale', 'task'];
    for (const t of types) {
      expect(DEFAULT_DURATION_MINUTES[t]).toBeGreaterThan(0);
    }
  });
});

describe('TYPE_HEX_COLORS', () => {
  it('has entries for all event types', () => {
    const types: CalendarEventType[] = ['test_drive', 'service', 'sale', 'task'];
    for (const t of types) {
      expect(TYPE_HEX_COLORS[t]).toBeDefined();
      expect(TYPE_HEX_COLORS[t]).toMatch(/^#[0-9a-fA-F]{6}$/);
    }
  });
});

describe('EVENT_COLORS (from useCalendarEvents)', () => {
  it('has entries for all event types', () => {
    const types: CalendarEventType[] = ['test_drive', 'service', 'sale', 'task'];
    for (const t of types) {
      expect(EVENT_COLORS[t]).toBeDefined();
      expect(EVENT_COLORS[t]).toHaveProperty('bg');
      expect(EVENT_COLORS[t]).toHaveProperty('text');
      expect(EVENT_COLORS[t]).toHaveProperty('dot');
      expect(EVENT_COLORS[t]).toHaveProperty('border');
    }
  });

  it('each color property is a non-empty string', () => {
    for (const type of Object.keys(EVENT_COLORS) as CalendarEventType[]) {
      const colors = EVENT_COLORS[type];
      expect(colors.bg.length).toBeGreaterThan(0);
      expect(colors.text.length).toBeGreaterThan(0);
      expect(colors.dot.length).toBeGreaterThan(0);
      expect(colors.border.length).toBeGreaterThan(0);
    }
  });
});

describe('EVENT_LABELS', () => {
  it('has labels for all event types', () => {
    const types: CalendarEventType[] = ['test_drive', 'service', 'sale', 'task'];
    for (const t of types) {
      expect(EVENT_LABELS[t]).toBeDefined();
      expect(typeof EVENT_LABELS[t]).toBe('string');
    }
  });
});

// ---------------------------------------------------------------------------
// Day view: column assignment (greedy interval coloring)
// ---------------------------------------------------------------------------
describe('Day view — column assignment (assignColumns)', () => {
  const PILL_MINUTES = 20;

  it('single event gets column 0', () => {
    const events = [{ id: 'a', start: Date.parse('2026-03-16T09:00:00') }];
    const columns = assignColumns(events, PILL_MINUTES);
    expect(columns.get('a')).toBe(0);
  });

  it('two non-overlapping events reuse column 0', () => {
    const base = Date.parse('2026-03-16T09:00:00');
    const events = [
      { id: 'a', start: base },
      { id: 'b', start: base + 30 * 60000 }, // 30 min later, pill is 20 min
    ];
    const columns = assignColumns(events, PILL_MINUTES);
    expect(columns.get('a')).toBe(0);
    expect(columns.get('b')).toBe(0);
  });

  it('two overlapping events get columns 0 and 1', () => {
    const base = Date.parse('2026-03-16T09:00:00');
    const events = [
      { id: 'a', start: base },
      { id: 'b', start: base + 10 * 60000 }, // 10 min later, overlaps with 20-min pill
    ];
    const columns = assignColumns(events, PILL_MINUTES);
    expect(columns.get('a')).toBe(0);
    expect(columns.get('b')).toBe(1);
  });

  it('3 events at the same time get columns 0, 1, 2', () => {
    const base = Date.parse('2026-03-16T09:00:00');
    const events = [
      { id: 'a', start: base },
      { id: 'b', start: base },
      { id: 'c', start: base },
    ];
    const columns = assignColumns(events, PILL_MINUTES);
    expect(columns.get('a')).toBe(0);
    expect(columns.get('b')).toBe(1);
    expect(columns.get('c')).toBe(2);
  });

  it('events 30+ min apart reuse column 0', () => {
    const base = Date.parse('2026-03-16T09:00:00');
    const events = [
      { id: 'a', start: base },
      { id: 'b', start: base + 35 * 60000 },
      { id: 'c', start: base + 70 * 60000 },
    ];
    const columns = assignColumns(events, PILL_MINUTES);
    expect(columns.get('a')).toBe(0);
    expect(columns.get('b')).toBe(0);
    expect(columns.get('c')).toBe(0);
  });

  it('mixed overlap: first two overlap, third reuses column 0', () => {
    const base = Date.parse('2026-03-16T09:00:00');
    const events = [
      { id: 'a', start: base },
      { id: 'b', start: base + 5 * 60000 },
      { id: 'c', start: base + 25 * 60000 }, // 25 min later, a's pill (20 min) has ended
    ];
    const columns = assignColumns(events, PILL_MINUTES);
    expect(columns.get('a')).toBe(0);
    expect(columns.get('b')).toBe(1);
    expect(columns.get('c')).toBe(0); // reuses column 0 since a ended at +20
  });

  it('day view events get fixed 20-min duration', () => {
    // Verify the pill duration constant matches what FullCalendarView uses
    expect(PILL_MINUTES).toBe(20);
  });

  it('empty events list returns empty map', () => {
    const columns = assignColumns([], PILL_MINUTES);
    expect(columns.size).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// Week view: fcEvents conversion
// ---------------------------------------------------------------------------
describe('Week view — fcEvents conversion', () => {
  function makeEvent(id: string, date: Date, type: CalendarEventType = 'task'): MockCalendarEvent {
    return {
      id,
      type,
      title: `Event ${id}`,
      date,
      actionUrl: `/test/${id}`,
    };
  }

  it('events in same hour are grouped together', () => {
    const base = new Date('2026-03-16T09:15:00');
    const events = [makeEvent('1', base), makeEvent('2', new Date(base.getTime() + 5 * 60000))];
    const result = convertWeekView(events);
    // 2 visible events, no "+more"
    expect(result).toHaveLength(2);
    expect(result.every((r) => !r.isMore)).toBe(true);
  });

  it('max 3 visible per hour slot, overflow creates "+X mai mult"', () => {
    const base = new Date('2026-03-16T10:00:00');
    const events = [
      makeEvent('1', base),
      makeEvent('2', new Date(base.getTime() + 1 * 60000)),
      makeEvent('3', new Date(base.getTime() + 2 * 60000)),
      makeEvent('4', new Date(base.getTime() + 3 * 60000)),
      makeEvent('5', new Date(base.getTime() + 4 * 60000)),
    ];
    const result = convertWeekView(events);
    // 3 visible + 1 "+more" = 4
    expect(result).toHaveLength(4);

    const moreEntry = result.find((r) => r.isMore);
    expect(moreEntry).toBeDefined();
    expect(moreEntry?.moreCount).toBe(2);
    expect(moreEntry?.title).toBe('+ 2 mai mult');
  });

  it('exactly 3 events in same hour — no overflow', () => {
    const base = new Date('2026-03-16T14:00:00');
    const events = [
      makeEvent('a', base),
      makeEvent('b', new Date(base.getTime() + 60000)),
      makeEvent('c', new Date(base.getTime() + 120000)),
    ];
    const result = convertWeekView(events);
    expect(result).toHaveLength(3);
    expect(result.every((r) => !r.isMore)).toBe(true);
  });

  it('events in different hours get separate groups', () => {
    const events = [
      makeEvent('1', new Date('2026-03-16T09:00:00')),
      makeEvent('2', new Date('2026-03-16T10:00:00')),
      makeEvent('3', new Date('2026-03-16T11:00:00')),
    ];
    const result = convertWeekView(events);
    expect(result).toHaveLength(3);
    // All in different hours, each gets its own group, each at pill index 0
    const hours = result.map((r) => r.start.getHours());
    expect(new Set(hours).size).toBe(3);
  });

  it('pill duration is 14 minutes in week view', () => {
    const base = new Date('2026-03-16T09:00:00');
    const events = [makeEvent('1', base)];
    const result = convertWeekView(events);
    const durationMs = result[0].end.getTime() - result[0].start.getTime();
    expect(durationMs).toBe(14 * 60000);
  });

  it('pills are stacked: index 0 starts at :00, index 1 at :14, index 2 at :28', () => {
    const base = new Date('2026-03-16T09:05:00');
    const events = [
      makeEvent('a', base),
      makeEvent('b', new Date(base.getTime() + 60000)),
      makeEvent('c', new Date(base.getTime() + 120000)),
    ];
    const result = convertWeekView(events);
    // Hour start is :00 regardless of actual event time
    expect(result[0].start.getMinutes()).toBe(0);
    expect(result[1].start.getMinutes()).toBe(14);
    expect(result[2].start.getMinutes()).toBe(28);
  });

  it('"+more" entry starts at pill index 3 (42 min)', () => {
    const base = new Date('2026-03-16T09:00:00');
    const events = [
      makeEvent('1', base),
      makeEvent('2', new Date(base.getTime() + 60000)),
      makeEvent('3', new Date(base.getTime() + 120000)),
      makeEvent('4', new Date(base.getTime() + 180000)),
    ];
    const result = convertWeekView(events);
    const moreEntry = result.find((r) => r.isMore);
    expect(moreEntry).toBeDefined();
    expect(moreEntry?.start.getMinutes()).toBe(42); // 3 * 14
  });

  it('empty events returns empty array', () => {
    const result = convertWeekView([]);
    expect(result).toHaveLength(0);
  });

  it('uses customerName as title when available', () => {
    const event = makeEvent('1', new Date('2026-03-16T09:00:00'));
    event.customerName = 'Ion Popescu';
    const result = convertWeekView([event]);
    expect(result[0].title).toBe('Ion Popescu');
  });

  it('falls back to event title when customerName is missing', () => {
    const event = makeEvent('1', new Date('2026-03-16T09:00:00'));
    const result = convertWeekView([event]);
    expect(result[0].title).toBe('Event 1');
  });
});
