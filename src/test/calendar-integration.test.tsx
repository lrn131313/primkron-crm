import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  getSafeEventType,
  isMoreEvent,
  MORE_EVENT_KIND,
} from '@/components/calendar/calendarConstants';
import { getDateRange } from '@/components/calendar/getDateRange';
import { useFcEvents } from '@/components/calendar/useFcEvents';
import type { CalendarEvent } from '@/hooks/useCalendarEvents';

// ---------------------------------------------------------------------------
// Real integration tests against production code (was: tests of copied
// helpers that drifted from source). Audit findings exercised:
//
// C1   getDateRange returns ISO UTC strings of local-tz boundaries
// L8   getSafeEventType returns 'unknown' for unrecognized types
// N-A  isMoreEvent uses a unique brand, not field-existence sniffing
// M11  useFcEvents memoization splits by view (week branch ignores date)
//
// Note: day view uses fixed 20-min pills (UX choice, not real durations).
// ---------------------------------------------------------------------------

function makeEvent(overrides: Partial<CalendarEvent> = {}): CalendarEvent {
  return {
    id: overrides.id ?? 'evt-1',
    type: overrides.type ?? 'task',
    title: overrides.title ?? 'Demo',
    date: overrides.date ?? new Date('2026-04-29T10:00:00Z'),
    actionUrl: overrides.actionUrl ?? '/sarcini/demo',
    ...overrides,
  };
}

describe('getDateRange (audit C1 — TZ correctness)', () => {
  it('returns ISO 8601 UTC strings, not naive timestamps', () => {
    const { startDate, endDate } = getDateRange('day', new Date('2026-04-29T10:00:00Z'));
    // ISO 8601 with millisecond precision and Z (UTC) suffix.
    expect(startDate).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    expect(endDate).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  });

  it('start ≤ end across all views', () => {
    const date = new Date('2026-04-29T10:00:00Z');
    for (const view of ['month', 'week', 'day'] as const) {
      const { startDate, endDate } = getDateRange(view, date);
      expect(new Date(startDate).getTime()).toBeLessThanOrEqual(new Date(endDate).getTime());
    }
  });

  it('day view spans roughly 24h (allowing for DST edge cases)', () => {
    const { startDate, endDate } = getDateRange('day', new Date('2026-04-29T10:00:00Z'));
    const spanMs = new Date(endDate).getTime() - new Date(startDate).getTime();
    // Local day length is 23h (spring fwd) to 25h (fall back); ~24h ± 1h.
    expect(spanMs).toBeGreaterThan(22 * 60 * 60 * 1000);
    expect(spanMs).toBeLessThan(26 * 60 * 60 * 1000);
  });

  it('week view spans ≥ 6 full days (Monday-anchored, allowing DST)', () => {
    const { startDate, endDate } = getDateRange('week', new Date('2026-04-29T10:00:00Z'));
    const spanMs = new Date(endDate).getTime() - new Date(startDate).getTime();
    // 7 days minus 1h DST tolerance.
    expect(spanMs).toBeGreaterThan(6 * 24 * 60 * 60 * 1000);
    expect(spanMs).toBeLessThan(8 * 24 * 60 * 60 * 1000);
  });
});

describe('getSafeEventType (audit L8)', () => {
  it.each([
    'test_drive',
    'service',
    'sale',
    'task',
  ] as const)('passes through known type %s', (t) => {
    expect(getSafeEventType(t)).toBe(t);
  });

  it.each([
    null,
    undefined,
    '',
    'inspection',
    'foo',
    42 as unknown as string,
  ])('returns "unknown" for unrecognized type %p (no silent task coercion)', (input) => {
    expect(getSafeEventType(input as never)).toBe('unknown');
  });
});

describe('isMoreEvent (audit N-A — branded discriminator)', () => {
  it('returns true for a real branded MoreEventProps shape', () => {
    const more = {
      _kind: MORE_EVENT_KIND,
      date: new Date(),
      moreDay: new Date(),
      moreHour: 10,
    };
    expect(isMoreEvent(more)).toBe(true);
  });

  it('returns false for a CalendarEvent that happens to set type:"more"', () => {
    const spoof = {
      id: 'spoof',
      type: 'more', // would have triggered the old `as unknown as MoreEventProps` cast
      title: 'Spoof',
      date: new Date(),
      actionUrl: '/spoof',
    };
    expect(isMoreEvent(spoof)).toBe(false);
  });

  it('returns false for null / non-objects', () => {
    expect(isMoreEvent(null)).toBe(false);
    expect(isMoreEvent(undefined)).toBe(false);
    expect(isMoreEvent('more')).toBe(false);
    expect(isMoreEvent(42)).toBe(false);
  });
});

describe('useFcEvents (audit M9 + M11)', () => {
  const events: CalendarEvent[] = [
    makeEvent({
      id: 'a',
      date: new Date('2026-04-29T09:00:00Z'),
      endDate: new Date('2026-04-29T10:00:00Z'),
    }),
    makeEvent({
      id: 'b',
      date: new Date('2026-04-29T09:30:00Z'),
      endDate: new Date('2026-04-29T11:00:00Z'),
    }),
  ];

  it('day view uses fixed 20-min pills regardless of event.endDate', () => {
    const { result } = renderHook(() =>
      useFcEvents(events, 'day', new Date('2026-04-29T09:00:00Z'))
    );
    const evA = result.current.find((e) => e.id === 'a');
    expect(evA).toBeDefined();
    const start = new Date(evA?.start as Date);
    const end = new Date(evA?.end as Date);
    // UX choice: every day-view event is a compact 20-min pill, even if
    // the real event spans 1h. Keeps the time-grid scannable.
    expect(end.getTime() - start.getTime()).toBe(20 * 60 * 1000);
  });

  it('week view memo does NOT depend on currentDate (M11)', () => {
    const { result, rerender } = renderHook(
      ({ date }: { date: Date }) => useFcEvents(events, 'week', date),
      { initialProps: { date: new Date('2026-04-29T09:00:00Z') } }
    );
    const first = result.current;
    // Same events, different currentDate — week branch shouldn't recompute.
    rerender({ date: new Date('2026-04-30T09:00:00Z') });
    expect(result.current).toBe(first);
  });

  it('day view memo DOES depend on currentDate (filter is date-scoped)', () => {
    const { result, rerender } = renderHook(
      ({ date }: { date: Date }) => useFcEvents(events, 'day', date),
      { initialProps: { date: new Date('2026-04-29T09:00:00Z') } }
    );
    const first = result.current;
    rerender({ date: new Date('2026-04-30T09:00:00Z') });
    // Events on Apr 29 are filtered out → result must change identity AND content.
    expect(result.current).not.toBe(first);
    expect(result.current).toHaveLength(0);
  });

  it('month view memo does NOT depend on currentDate', () => {
    const { result, rerender } = renderHook(
      ({ date }: { date: Date }) => useFcEvents(events, 'month', date),
      { initialProps: { date: new Date('2026-04-29T09:00:00Z') } }
    );
    const first = result.current;
    rerender({ date: new Date('2026-05-15T09:00:00Z') });
    expect(result.current).toBe(first);
  });

  it('week view stacks events into pills + emits "+more" for overflow', () => {
    // 5 events in the same hour → 3 visible + 1 "+2 mai mult" pseudo-event.
    const stacked: CalendarEvent[] = [1, 2, 3, 4, 5].map((i) =>
      makeEvent({ id: `x${i}`, date: new Date(`2026-04-29T10:0${i}:00Z`) })
    );
    const { result } = renderHook(() =>
      useFcEvents(stacked, 'week', new Date('2026-04-29T10:00:00Z'))
    );
    const more = result.current.find((e) => typeof e.id === 'string' && e.id.startsWith('more-'));
    expect(more).toBeDefined();
    expect((more as { extendedProps?: { _kind?: string } } | undefined)?.extendedProps?._kind).toBe(
      MORE_EVENT_KIND
    );
  });
});
