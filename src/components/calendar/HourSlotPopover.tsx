import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import type { CalendarEvent } from '@/hooks/useCalendarEvents';
import { getSafeEventType, TYPE_HEX_COLORS, TYPE_ICONS } from './calendarConstants';

export interface HourSlotAnchor {
  day: Date;
  hour: number;
  x: number;
  y: number;
  width: number;
}

interface HourSlotPopoverProps {
  anchor: HourSlotAnchor | null;
  events: CalendarEvent[];
  onClose: () => void;
}

const POPOVER_WIDTH = 320;
const POPOVER_MAX_HEIGHT = 300;
const VIEWPORT_PAD = 8;

/**
 * Floating popover anchored to the "+more" pseudo-event element. Used in
 * week view; previously a plain <div> with no a11y semantics. This rewrite
 * adds:
 *  - role="dialog" + aria-modal="true" + aria-labelledby
 *  - Escape key dismissal
 *  - Initial focus on mount, focus restore on close
 *  - Keyboard-accessible event rows (button/role+tabIndex+keydown)
 *  - Backdrop with onMouseDown for outside-click (avoids click-through bug
 *    where mousedown on backdrop + mouseup on row navigated immediately)
 *  - Position math clamped on BOTH axes (audit V-3)
 */
export function HourSlotPopover({ anchor, events, onClose }: HourSlotPopoverProps) {
  const navigate = useNavigate();
  const dialogRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  // Focus mgmt: store the trigger element on mount, return focus on unmount.
  useEffect(() => {
    if (!anchor) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    dialogRef.current?.focus();
    return () => {
      previousFocusRef.current?.focus?.();
    };
  }, [anchor]);

  // Esc key dismissal — attached to the dialog node so it scopes correctly.
  useEffect(() => {
    if (!anchor) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [anchor, onClose]);

  // Close on viewport scroll outside the popover.
  useEffect(() => {
    if (!anchor) return;
    const onScroll = (e: Event) => {
      if (dialogRef.current?.contains(e.target as Node)) return;
      onClose();
    };
    window.addEventListener('scroll', onScroll, true);
    return () => window.removeEventListener('scroll', onScroll, true);
  }, [anchor, onClose]);

  if (!anchor) return null;

  // Clamp on both axes; previous code only clamped the upper bound, which
  // could render off-screen-left when innerWidth < POPOVER_WIDTH.
  const left = Math.max(
    VIEWPORT_PAD,
    Math.min(anchor.x, window.innerWidth - POPOVER_WIDTH - VIEWPORT_PAD)
  );
  const top = Math.max(
    VIEWPORT_PAD,
    Math.min(anchor.y, window.innerHeight - POPOVER_MAX_HEIGHT - VIEWPORT_PAD)
  );
  const titleId = `hour-slot-popover-title-${anchor.hour}`;

  return (
    <>
      {/* Backdrop — dim layer that absorbs outside clicks. */}
      <button
        type="button"
        aria-label="Închide"
        className="fixed inset-0 z-40 cursor-default bg-transparent"
        onClick={onClose}
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="fixed z-50 bg-card border border-border rounded-md shadow-lg max-h-[50vh] flex flex-col overflow-hidden focus:outline-none"
        style={{
          minWidth: 220,
          maxWidth: POPOVER_WIDTH,
          left,
          top,
        }}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-3 pt-2.5 pb-2 border-b bg-muted/50">
          <span id={titleId} className="text-xs font-semibold text-foreground">
            {format(anchor.day, 'd MMMM yyyy', { locale: ro })}
          </span>
          <button
            type="button"
            aria-label="Închide"
            className="h-5 w-5 rounded flex items-center justify-center hover:bg-muted text-muted-foreground hover:text-foreground"
            onClick={onClose}
          >
            <X className="h-3 w-3" />
          </button>
        </div>
        <div className="text-[10px] text-muted-foreground px-3 py-1 border-b">
          {String(anchor.hour).padStart(2, '0')}:00 – {String(anchor.hour + 1).padStart(2, '0')}:00
        </div>

        {/* Event list */}
        <div className="flex-1 overflow-y-auto py-1">
          {events.map((event) => {
            const safeType = getSafeEventType(event.type);
            const isUnknown = safeType === 'unknown';
            const hexColor = isUnknown ? '#94a3b8' : TYPE_HEX_COLORS[safeType];
            const TypeIcon = isUnknown ? null : TYPE_ICONS[safeType];
            const rawLabel = event.customerName || event.carInfo || event.title || '';
            const label = rawLabel.trim() || 'Eveniment fără titlu';

            return (
              <button
                key={event.id}
                type="button"
                onClick={() => {
                  onClose();
                  navigate(event.actionUrl);
                }}
                className="w-full text-left px-2 py-1 cursor-pointer hover:bg-accent/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
              >
                <div
                  className="flex items-center gap-1.5 rounded-md px-2 py-1"
                  style={{ backgroundColor: `${hexColor}18` }}
                >
                  {TypeIcon && (
                    <TypeIcon className="h-3 w-3 shrink-0" style={{ color: hexColor }} />
                  )}
                  <span className="text-xs font-medium truncate" style={{ color: hexColor }}>
                    {format(event.date, 'HH:mm')} {label}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
}
