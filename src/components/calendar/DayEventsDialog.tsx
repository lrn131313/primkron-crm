import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { ArrowRight, Clock } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { type CalendarEvent, EVENT_LABELS } from '@/hooks/useCalendarEvents';
import { getSafeEventType, TYPE_HEX_COLORS, TYPE_ICONS } from './calendarConstants';

interface DayEventsDialogProps {
  selectedDay: Date | null;
  dayEvents: CalendarEvent[];
  onClose: () => void;
  onGoToDay: (date: Date) => void;
}

export function DayEventsDialog({
  selectedDay,
  dayEvents,
  onClose,
  onGoToDay,
}: DayEventsDialogProps) {
  const navigate = useNavigate();

  return (
    <Dialog open={!!selectedDay} onOpenChange={(open) => !open && onClose()}>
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
              className="gap-1 text-sm w-fit mt-1 h-8"
              onClick={() => onGoToDay(selectedDay)}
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
                const safeType = getSafeEventType(event.type);
                const isUnknown = safeType === 'unknown';
                const hexColor = isUnknown ? '#94a3b8' : TYPE_HEX_COLORS[safeType];
                const TypeIcon = isUnknown ? null : TYPE_ICONS[safeType];
                const open = () => {
                  onClose();
                  navigate(event.actionUrl);
                };

                return (
                  <div
                    key={event.id}
                    role="button"
                    tabIndex={0}
                    onClick={open}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        open();
                      }
                    }}
                    className="rounded-md p-2.5 border-l-3 cursor-pointer hover:bg-muted/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    style={{
                      borderLeftColor: hexColor,
                      backgroundColor: `${hexColor}10`,
                    }}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <div className="flex items-center gap-1">
                        {TypeIcon && <TypeIcon className="h-3 w-3" style={{ color: hexColor }} />}
                        <span
                          className="text-[10px] font-bold uppercase tracking-wide"
                          style={{ color: hexColor }}
                        >
                          {isUnknown ? 'Necunoscut' : EVENT_LABELS[safeType]}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 text-[11px] text-muted-foreground">
                        <Clock className="h-2.5 w-2.5" />
                        {format(event.date, 'HH:mm')}
                      </div>
                    </div>

                    <p className="text-[13px] font-semibold">{event.customerName || event.title}</p>

                    {event.carInfo && (
                      <div className="text-[11px] text-muted-foreground mt-0.5">
                        <span>{event.carInfo}</span>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </DialogContent>
      )}
    </Dialog>
  );
}
