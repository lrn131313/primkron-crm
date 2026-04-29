import { endOfDay, endOfMonth, endOfWeek, startOfDay, startOfMonth, startOfWeek } from 'date-fns';

export type CalendarViewType = 'month' | 'week' | 'day';

/**
 * Returns ISO 8601 UTC strings representing the *local* day boundaries.
 *
 * Crucial for TIMESTAMPTZ columns (test_drives.test_drive_date,
 * tasks.due_date, service_orders.reception_date). Sending naked
 * 'yyyy-MM-ddT23:59:59' lets PostgREST parse as UTC, which drifts day
 * boundaries by the local TZ offset (3h in Romania). startOfDay/endOfDay
 * compute based on host TZ; .toISOString() serializes the equivalent UTC
 * instant — stable across DST.
 */
export function getDateRange(
  view: CalendarViewType,
  date: Date
): { startDate: string; endDate: string } {
  let start: Date;
  let end: Date;

  switch (view) {
    case 'month': {
      const monthStart = startOfMonth(date);
      const monthEnd = endOfMonth(date);
      start = startOfWeek(monthStart, { weekStartsOn: 1 });
      end = endOfWeek(monthEnd, { weekStartsOn: 1 });
      break;
    }
    case 'week': {
      start = startOfWeek(date, { weekStartsOn: 1 });
      end = endOfWeek(date, { weekStartsOn: 1 });
      break;
    }
    case 'day': {
      start = date;
      end = date;
      break;
    }
  }

  return {
    startDate: startOfDay(start).toISOString(),
    endDate: endOfDay(end).toISOString(),
  };
}
