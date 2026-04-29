import { Car, CheckSquare, DollarSign, Wrench } from 'lucide-react';
import type { CalendarEventType } from '@/hooks/useCalendarEvents';

// Hex colors matching Tailwind classes used in EVENT_COLORS — used for
// inline style attrs (FullCalendar harness, custom popovers).
export const TYPE_HEX_COLORS: Record<CalendarEventType, string> = {
  test_drive: '#3b82f6',
  service: '#f97316',
  sale: '#22c55e',
  task: '#a855f7',
};

// Default event duration in minutes per type (used when endDate is missing).
export const DEFAULT_DURATION_MINUTES: Record<CalendarEventType, number> = {
  test_drive: 45,
  service: 60,
  sale: 30,
  task: 30,
};

// Icons per event type.
export const TYPE_ICONS: Record<CalendarEventType, React.ElementType> = {
  test_drive: Car,
  service: Wrench,
  sale: DollarSign,
  task: CheckSquare,
};

// Map our view names to FullCalendar view names.
export const VIEW_MAP: Record<'month' | 'week' | 'day', string> = {
  month: 'dayGridMonth',
  week: 'timeGridWeek',
  day: 'timeGridDay',
};

// Discriminator brand on synthesized "+X mai mult" pseudo-events. Using
// a unique string prevents accidental collision with any future
// CalendarEvent.type expansion (audit finding N-A).
export const MORE_EVENT_KIND = '__calendar_more_pseudo__';

export interface MoreEventProps {
  _kind: typeof MORE_EVENT_KIND;
  date: Date;
  moreDay: Date;
  moreHour: number;
  dayColumn?: number;
  totalCols?: number;
}

// Runtime guard — checks the brand, not just the existence of fields.
// Replaces `as unknown as MoreEventProps` double casts (audit finding N-A).
export function isMoreEvent(value: unknown): value is MoreEventProps {
  return (
    typeof value === 'object' &&
    value !== null &&
    '_kind' in value &&
    (value as { _kind?: unknown })._kind === MORE_EVENT_KIND
  );
}

// Whitelist-narrowing helper. Falls back to a neutral string so we can
// render a visible "Necunoscut" badge instead of mis-attributing as 'task'
// (audit finding L8).
export function getSafeEventType(
  type: CalendarEventType | string | null | undefined
): CalendarEventType | 'unknown' {
  if (type === 'test_drive' || type === 'service' || type === 'sale' || type === 'task') {
    return type;
  }
  return 'unknown';
}
