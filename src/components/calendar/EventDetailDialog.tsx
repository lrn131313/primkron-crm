import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { Car, Clock, ExternalLink, Tag, User, UserCheck } from 'lucide-react';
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
  EVENT_COLORS,
  EVENT_LABELS,
  TASK_SUBTYPE_LABELS,
} from '@/hooks/useCalendarEvents';
import { cn } from '@/lib/utils';
import { getSafeEventType } from './calendarConstants';

interface EventDetailDialogProps {
  event: CalendarEvent | null;
  onClose: () => void;
}

export function EventDetailDialog({ event, onClose }: EventDetailDialogProps) {
  const navigate = useNavigate();

  if (!event) {
    return (
      <Dialog open={false} onOpenChange={(open) => !open && onClose()}>
        <DialogContent />
      </Dialog>
    );
  }

  const safeType = getSafeEventType(event.type);
  // Hoisted out of the JSX (audit N-C — replaces inline IIFE).
  const badgeLabel =
    safeType === 'task' && event.taskSubType
      ? TASK_SUBTYPE_LABELS[event.taskSubType]
      : safeType === 'unknown'
        ? 'Tip necunoscut'
        : EVENT_LABELS[safeType];
  const badgeClass =
    safeType === 'unknown' ? 'bg-muted text-muted-foreground' : EVENT_COLORS[safeType].bg;
  const badgeText = safeType === 'unknown' ? '' : EVENT_COLORS[safeType].text;

  return (
    <Dialog open={true} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            <Badge
              variant="outline"
              className={cn('rounded-md text-xs font-medium', badgeClass, badgeText)}
            >
              {badgeLabel}
            </Badge>
          </div>
          <DialogTitle className="text-base">{event.title}</DialogTitle>
          <DialogDescription className="sr-only">Detalii eveniment calendar</DialogDescription>
        </DialogHeader>

        <div className="space-y-3 text-sm">
          <div className="flex items-center gap-2 text-muted-foreground">
            <Clock className="h-3.5 w-3.5 shrink-0" />
            <span>{format(event.date, 'EEEE, d MMMM yyyy, HH:mm', { locale: ro })}</span>
          </div>

          {event.customerName && (
            <div className="flex items-center gap-2 text-muted-foreground">
              <User className="h-3.5 w-3.5 shrink-0" />
              <span>{event.customerName}</span>
            </div>
          )}

          {event.carInfo && (
            <div className="flex items-center gap-2 text-muted-foreground">
              <Car className="h-3.5 w-3.5 shrink-0" />
              <span>{event.carInfo}</span>
            </div>
          )}

          {event.assignedTo && (
            <div className="flex items-center gap-2 text-muted-foreground">
              <UserCheck className="h-3.5 w-3.5 shrink-0" />
              <span>{event.assignedTo}</span>
            </div>
          )}

          {event.priority && (
            <div className="flex items-center gap-2 text-muted-foreground">
              <Tag className="h-3.5 w-3.5 shrink-0" />
              <span className="capitalize">Prioritate: {event.priority}</span>
            </div>
          )}
        </div>

        <div className="border-t pt-3 mt-2">
          <Button
            variant="ghost"
            size="sm"
            className="w-full justify-between text-sm"
            onClick={() => {
              navigate(event.actionUrl);
              onClose();
            }}
          >
            Deschide pagina
            <ExternalLink className="h-3.5 w-3.5" />
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
