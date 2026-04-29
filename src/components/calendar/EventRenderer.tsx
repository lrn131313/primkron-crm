import type { DayCellContentArg, DayHeaderContentArg, EventContentArg } from '@fullcalendar/core';
import { format } from 'date-fns';
import { ArrowRight } from 'lucide-react';
import type { CalendarEvent } from '@/hooks/useCalendarEvents';
import { getSafeEventType, isMoreEvent, TYPE_HEX_COLORS, TYPE_ICONS } from './calendarConstants';

/* ── shared label fallback (audit N-D) ── */

function eventLabel(event: CalendarEvent): string {
  switch (event.type) {
    case 'service':
      return (event.carInfo || event.title || '').trim() || 'Eveniment fără titlu';
    case 'test_drive':
    case 'sale':
      return (event.customerName || event.title || '').trim() || 'Eveniment fără titlu';
    default:
      return (event.title || '').trim() || 'Eveniment fără titlu';
  }
}

/* ── factories returning FullCalendar render callbacks ── */

export function createDayCellContent(goToDay: (date: Date) => void) {
  return (arg: DayCellContentArg) => (
    <div className="fc-day-header-custom flex items-center justify-between w-full px-1">
      <span className="fc-daygrid-day-number">{arg.dayNumberText}</span>
      <button
        type="button"
        aria-label="Vezi ziua"
        title="Vezi ziua"
        className="fc-goto-day-btn opacity-0 focus-visible:opacity-100 transition-opacity h-5 w-5 rounded flex items-center justify-center hover:bg-muted text-muted-foreground hover:text-foreground"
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
}

export function createDayHeaderContent(goToDay: (date: Date) => void) {
  return (arg: DayHeaderContentArg) => {
    if (arg.view.type === 'dayGridMonth') {
      const dayName = arg.date.toLocaleDateString('ro-RO', { weekday: 'short' }).toUpperCase();
      return <span>{dayName}</span>;
    }
    if (arg.view.type !== 'timeGridWeek') {
      return <span>{arg.text}</span>;
    }
    return (
      <div className="fc-week-header-custom flex items-center justify-between w-full gap-0.5 leading-none">
        <span>{arg.text}</span>
        <button
          type="button"
          aria-label="Vezi ziua"
          title="Vezi ziua"
          className="fc-goto-day-btn opacity-0 focus-visible:opacity-100 transition-opacity h-3.5 w-3.5 rounded flex items-center justify-center hover:bg-muted text-muted-foreground hover:text-foreground"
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
  };
}

interface EventContentRendererOptions {
  isMobile?: boolean;
}

export function createEventContent({ isMobile }: EventContentRendererOptions) {
  return (arg: EventContentArg) => {
    const extended = arg.event.extendedProps;
    const isWeek = arg.view.type === 'timeGridWeek';
    const isDay = arg.view.type === 'timeGridDay';

    // "+X mai mult" pseudo-event uses the runtime brand check (audit N-A).
    if (isWeek && isMoreEvent(extended)) {
      return (
        <div className="text-xs text-muted-foreground cursor-pointer hover:text-foreground px-2 py-0.5 font-medium">
          {arg.event.title}
        </div>
      );
    }

    const event = extended as CalendarEvent;
    const safeType = getSafeEventType(event.type);
    const isUnknown = safeType === 'unknown';
    const hexColor = isUnknown ? '#94a3b8' : TYPE_HEX_COLORS[safeType];
    const TypeIcon = isUnknown ? null : TYPE_ICONS[safeType];
    const label = isUnknown ? 'Necunoscut' : eventLabel(event);

    if (isDay) {
      const col = (event as CalendarEvent & { _dayColumn?: number })._dayColumn ?? 0;
      const totalCols = (event as CalendarEvent & { _totalCols?: number })._totalCols ?? 1;
      const startTime = format(event.date, 'HH:mm');
      return (
        <div
          ref={(el) => {
            if (!el) return;
            const harness = el.closest('.fc-timegrid-event-harness') as HTMLElement | null;
            if (!harness) return;
            harness.setAttribute('data-day-col', '');
            if (isMobile) {
              harness.style.setProperty('--day-col-idx', String(col));
              harness.style.setProperty('--day-col-total', String(totalCols));
            } else {
              // M7 fix: read column width at runtime instead of the hardcoded
              // 227px. Falls back to 227 only as a last resort if the FC
              // column hasn't been measured yet.
              const colEl = harness.closest('.fc-timegrid-col') as HTMLElement | null;
              const colWidth = colEl?.getBoundingClientRect().width || 227;
              harness.style.setProperty('--day-col-left', `${col * colWidth}px`);
            }
          }}
          className="flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xs w-full overflow-hidden cursor-pointer transition-colors hover:bg-muted/50"
          style={{
            borderLeft: `3px solid ${hexColor}`,
            backgroundColor: `${hexColor}18`,
          }}
        >
          {TypeIcon && <TypeIcon className="h-3 w-3 shrink-0" style={{ color: hexColor }} />}
          <span className="font-medium truncate" style={{ color: hexColor }}>
            {startTime} {label}
          </span>
        </div>
      );
    }

    if (isWeek) {
      const startTime = format(event.date, 'HH:mm');
      return (
        <div
          className="flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xs w-full overflow-hidden cursor-pointer"
          style={{ backgroundColor: `${hexColor}22` }}
        >
          {TypeIcon && <TypeIcon className="h-3 w-3 shrink-0" style={{ color: hexColor }} />}
          <span className="truncate font-medium" style={{ color: hexColor }}>
            {startTime} {label}
          </span>
        </div>
      );
    }

    return (
      <div
        className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] w-full overflow-hidden cursor-pointer"
        style={{ backgroundColor: `${hexColor}22` }}
      >
        {TypeIcon && <TypeIcon className="h-2.5 w-2.5 shrink-0" style={{ color: hexColor }} />}
        <span className="truncate font-medium" style={{ color: hexColor }}>
          {arg.timeText && `${arg.timeText} `}
          {label}
        </span>
      </div>
    );
  };
}
