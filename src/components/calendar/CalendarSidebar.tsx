import { format, isBefore, startOfDay } from 'date-fns';
import { ro } from 'date-fns/locale';
import { BarChart3, CarFront, CheckSquare, DollarSign, Plus, Wrench } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import {
  type CalendarEvent,
  type CalendarEventType,
  EVENT_COLORS,
  EVENT_LABELS,
} from '@/hooks/useCalendarEvents';
import { cn } from '@/lib/utils';

interface CalendarSidebarProps {
  events: CalendarEvent[];
  isMobile?: boolean;
}

const TYPE_ICONS: Record<CalendarEventType, React.ElementType> = {
  test_drive: CarFront,
  service: Wrench,
  sale: DollarSign,
  task: CheckSquare,
};

const ICON_BG: Record<CalendarEventType, string> = {
  test_drive: 'bg-blue-50 dark:bg-blue-950/50',
  service: 'bg-orange-50 dark:bg-orange-950/50',
  sale: 'bg-green-50 dark:bg-green-950/50',
  task: 'bg-purple-50 dark:bg-purple-950/50',
};

const ICON_COLOR: Record<CalendarEventType, string> = {
  test_drive: 'text-blue-500',
  service: 'text-orange-500',
  sale: 'text-green-500',
  task: 'text-purple-500',
};

function SidebarContent({ events, onAction }: { events: CalendarEvent[]; onAction?: () => void }) {
  const navigate = useNavigate();

  const summary = useMemo(() => {
    const counts: Record<CalendarEventType, number> = {
      test_drive: 0,
      service: 0,
      sale: 0,
      task: 0,
    };
    events.forEach((e) => {
      counts[e.type] = (counts[e.type] || 0) + 1;
    });
    return counts;
  }, [events]);

  const upcomingEvents = useMemo(() => {
    const now = new Date();
    return events
      .filter((e) => !isBefore(e.date, startOfDay(now)))
      .sort((a, b) => a.date.getTime() - b.date.getTime())
      .slice(0, 8);
  }, [events]);

  return (
    <>
      {/* Period Summary */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Sumar Perioadă</CardTitle>
        </CardHeader>
        <CardContent className="space-y-1.5">
          {(Object.keys(summary) as CalendarEventType[]).map((type) => {
            const Icon = TYPE_ICONS[type];
            const colors = EVENT_COLORS[type];
            const count = summary[type];
            return (
              <div
                key={type}
                className={cn(
                  'flex items-center justify-between px-3 py-2.5 rounded-md',
                  ICON_BG[type]
                )}
              >
                <div className="flex items-center gap-3">
                  <div
                    className={cn(
                      'h-8 w-8 rounded-full flex items-center justify-center bg-white dark:bg-background shadow-sm'
                    )}
                  >
                    <Icon className={cn('h-4 w-4', ICON_COLOR[type])} />
                  </div>
                  <span className="text-sm font-medium">{EVENT_LABELS[type]}</span>
                </div>
                <span className={cn('text-lg font-bold tabular-nums', colors.text)}>{count}</span>
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* Upcoming Events */}
      <Card className="md:min-h-[320px] flex flex-col">
        <CardHeader className="pb-2 shrink-0">
          <CardTitle className="text-base">Următoarele Evenimente</CardTitle>
        </CardHeader>
        <CardContent className="p-3 pt-0 flex-1 min-h-0">
          <div className="space-y-1.5 overflow-y-auto h-full md:max-h-[260px] max-h-[200px] pr-1">
            {upcomingEvents.length === 0 ? (
              <p className="text-xs text-muted-foreground text-center py-3">
                Niciun eveniment viitor
              </p>
            ) : (
              upcomingEvents.map((event) => {
                const colors = EVENT_COLORS[event.type];
                const Icon = TYPE_ICONS[event.type];
                return (
                  <div
                    key={event.id}
                    className={cn(
                      'flex items-center gap-2.5 px-2.5 py-2 rounded-md border-l-2 hover:bg-muted/50 transition-colors cursor-pointer',
                      colors.border
                    )}
                    onClick={() => {
                      onAction?.();
                      navigate(event.actionUrl);
                    }}
                  >
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-medium truncate">
                        {event.customerName || event.title}
                      </p>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        {format(event.date, 'd MMM', { locale: ro })} &bull;{' '}
                        {format(event.date, 'HH:mm')} &bull; {EVENT_LABELS[event.type]}
                      </p>
                    </div>
                    <Icon className={cn('h-3.5 w-3.5 shrink-0', ICON_COLOR[event.type])} />
                  </div>
                );
              })
            )}
          </div>
        </CardContent>
      </Card>

      {/* Quick Action Buttons */}
      <div className="space-y-2">
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            className="flex-1 gap-1.5 text-xs"
            onClick={() => {
              onAction?.();
              navigate('/test-drives/new');
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            Test Drive
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="flex-1 gap-1.5 text-xs"
            onClick={() => {
              onAction?.();
              navigate('/service/new');
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            Service
          </Button>
        </div>
        <Button
          variant="outline"
          size="sm"
          className="w-full gap-1.5 text-xs"
          onClick={() => {
            onAction?.();
            navigate('/tasks/new');
          }}
        >
          <Plus className="h-3.5 w-3.5" />
          Task
        </Button>
      </div>
    </>
  );
}

export function CalendarSidebar({ events, isMobile }: CalendarSidebarProps) {
  const [sheetOpen, setSheetOpen] = useState(false);

  // Mobile: FAB button + bottom Sheet
  if (isMobile) {
    return (
      <>
        <Button
          variant="outline"
          size="sm"
          className="fixed right-4 z-30 shadow-lg gap-1.5 rounded-full px-4 py-2 h-10 bg-background"
          style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 1.5rem)' }}
          onClick={() => setSheetOpen(true)}
        >
          <BarChart3 className="h-4 w-4" />
          Sumar
        </Button>
        <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
          <SheetContent side="right" className="w-[320px] sm:w-[380px] overflow-y-auto p-4 pt-6">
            <SheetHeader className="mb-4">
              <SheetTitle className="text-base">Sumar Calendar</SheetTitle>
              <SheetDescription className="sr-only">
                Sumar perioadă și evenimente viitoare
              </SheetDescription>
            </SheetHeader>
            <div className="space-y-4">
              <SidebarContent events={events} onAction={() => setSheetOpen(false)} />
            </div>
          </SheetContent>
        </Sheet>
      </>
    );
  }

  // Desktop: static sidebar
  return (
    <div className="hidden lg:flex flex-col gap-4 w-96 shrink-0 sticky top-0 self-start">
      <SidebarContent events={events} />
    </div>
  );
}
