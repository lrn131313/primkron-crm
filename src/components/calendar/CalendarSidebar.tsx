import { format, isBefore, startOfDay } from 'date-fns';
import { ro } from 'date-fns/locale';
import { BarChart3, Car, CheckSquare, DollarSign, Plus, Wrench } from 'lucide-react';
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

const TYPE_VISUALS: Record<
  CalendarEventType,
  { icon: React.ElementType; iconBg: string; iconColor: string }
> = {
  test_drive: {
    icon: Car,
    iconBg: 'bg-blue-50 dark:bg-blue-950/50',
    iconColor: 'text-blue-500',
  },
  service: {
    icon: Wrench,
    iconBg: 'bg-orange-50 dark:bg-orange-950/50',
    iconColor: 'text-orange-500',
  },
  sale: {
    icon: DollarSign,
    iconBg: 'bg-green-50 dark:bg-green-950/50',
    iconColor: 'text-green-500',
  },
  task: {
    icon: CheckSquare,
    iconBg: 'bg-purple-50 dark:bg-purple-950/50',
    iconColor: 'text-purple-500',
  },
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
    for (const e of events) counts[e.type]++;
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
        <CardHeader className="pb-2 pt-3 px-3">
          <CardTitle className="text-sm">Sumar Perioadă</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 px-3 pb-3">
          {(Object.keys(summary) as CalendarEventType[]).map((type) => {
            const visuals = TYPE_VISUALS[type];
            const Icon = visuals.icon;
            const colors = EVENT_COLORS[type];
            const count = summary[type];
            return (
              <div
                key={type}
                className={cn(
                  'flex items-center justify-between px-2.5 py-2 rounded-md',
                  visuals.iconBg
                )}
              >
                <div className="flex items-center gap-2">
                  <Icon className={cn('h-3.5 w-3.5', visuals.iconColor)} />
                  <span className="text-[13px] font-medium">{EVENT_LABELS[type]}</span>
                </div>
                <span className={cn('text-sm font-bold tabular-nums', colors.text)}>{count}</span>
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* Upcoming Events */}
      <Card className="md:min-h-[280px] flex flex-col">
        <CardHeader className="pb-2 pt-3 px-3 shrink-0">
          <CardTitle className="text-sm">Următoarele Evenimente</CardTitle>
        </CardHeader>
        <CardContent className="px-3 pb-3 pt-0 flex-1 min-h-0">
          <div className="space-y-1.5 overflow-y-auto h-full md:max-h-[260px] max-h-[200px] pr-1">
            {upcomingEvents.length === 0 ? (
              <p className="text-xs text-muted-foreground text-center py-3">
                Niciun eveniment viitor
              </p>
            ) : (
              upcomingEvents.map((event) => {
                const colors = EVENT_COLORS[event.type];
                const visuals = TYPE_VISUALS[event.type];
                const Icon = visuals.icon;
                const open = () => {
                  onAction?.();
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
                    className={cn(
                      'flex items-center gap-2.5 px-2.5 py-2 rounded-md border-l-2 hover:bg-muted/50 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      colors.border
                    )}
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
                    <Icon className={cn('h-3.5 w-3.5 shrink-0', visuals.iconColor)} />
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
            className="flex-1 gap-1.5 h-8 text-sm"
            onClick={() => {
              onAction?.();
              navigate('/test-drive/nou');
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            Test Drive
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="flex-1 gap-1.5 h-8 text-sm"
            onClick={() => {
              onAction?.();
              navigate('/service/nou');
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            Service
          </Button>
        </div>
        <Button
          variant="outline"
          size="sm"
          className="w-full gap-1.5 h-8 text-sm"
          onClick={() => {
            onAction?.();
            navigate('/sarcini/nou');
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
          aria-label="Deschide sumarul calendarului"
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
    <div className="hidden lg:flex flex-col gap-3 w-72 shrink-0 sticky top-0 self-start">
      <SidebarContent events={events} />
    </div>
  );
}
