import {
  addDays,
  addMonths,
  addWeeks,
  endOfDay,
  endOfMonth,
  endOfWeek,
  format,
  isValid,
  parseISO,
  startOfDay,
  startOfMonth,
  startOfWeek,
  subDays,
  subMonths,
  subWeeks,
} from 'date-fns';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  type AgentOption,
  CalendarHeader,
  type CalendarViewType,
  type EventTypeFilter,
} from '@/components/calendar/CalendarHeader';
import { CalendarSidebar } from '@/components/calendar/CalendarSidebar';
import { FullCalendarView } from '@/components/calendar/FullCalendarView';
import { useIsMobile } from '@/hooks/use-mobile';
import { useAuth } from '@/hooks/useAuth';
import { useCalendarEvents } from '@/hooks/useCalendarEvents';
import { useTeamMembers } from '@/hooks/useTeamMembers';

const ALL_FILTERS: EventTypeFilter[] = ['test_drive', 'service', 'sale', 'task'];
const VALID_VIEWS: CalendarViewType[] = ['month', 'week', 'day'];

const LS_KEY_VIEW = 'calendar-view';
const LS_KEY_FILTERS = 'calendar-filters';
const LS_KEY_AGENT = 'calendar-agent';

// Tiny safe-storage helper. localStorage.setItem throws in Safari private
// mode + iOS WebView + quota-exceeded. We never want a render path to
// fail because we couldn't persist a UI preference — best-effort write.
function safeWrite(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Persistence is best-effort — fall through silently.
  }
}

function loadFilters(): EventTypeFilter[] {
  try {
    const raw = localStorage.getItem(LS_KEY_FILTERS);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as string[];
    const valid = parsed.filter((f) =>
      ALL_FILTERS.includes(f as EventTypeFilter)
    ) as EventTypeFilter[];
    // All selected = same as none (show all)
    return valid.length === ALL_FILTERS.length ? [] : valid;
  } catch {
    return [];
  }
}

function loadAgent(): string {
  try {
    return localStorage.getItem(LS_KEY_AGENT) || 'all';
  } catch {
    return 'all';
  }
}

function loadView(urlView: string | null): CalendarViewType {
  // URL takes priority, then localStorage, then default
  if (VALID_VIEWS.includes(urlView as CalendarViewType)) return urlView as CalendarViewType;
  try {
    const stored = localStorage.getItem(LS_KEY_VIEW);
    if (VALID_VIEWS.includes(stored as CalendarViewType)) return stored as CalendarViewType;
  } catch {}
  return 'month';
}

// Returns ISO 8601 UTC strings representing the *local* day boundaries.
// startOfDay/endOfDay compute based on host TZ; .toISOString() serializes as
// the equivalent UTC instant. Crucial for TIMESTAMPTZ columns
// (test_drives.test_drive_date, tasks.due_date, service_orders.reception_date)
// — sending naked 'yyyy-MM-ddT23:59:59' lets PostgREST parse as UTC, which
// drifts day boundaries by the local TZ offset (3h in Romania).
function getDateRange(view: CalendarViewType, date: Date): { startDate: string; endDate: string } {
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

function parseUrlDate(dateStr: string | null): Date {
  if (!dateStr) return new Date();
  const parsed = parseISO(dateStr);
  return isValid(parsed) ? parsed : new Date();
}

const CalendarTestIndex = () => {
  const { dealershipId, profile, role } = useAuth();
  const canFilterAgents = role === 'owner' || role === 'saas_admin';
  const [searchParams, setSearchParams] = useSearchParams();
  const isMobile = useIsMobile();

  const [view, setViewRaw] = useState<CalendarViewType>(() => loadView(searchParams.get('view')));
  const [currentDate, setCurrentDate] = useState<Date>(() =>
    parseUrlDate(searchParams.get('date'))
  );
  const [activeFilters, setActiveFilters] = useState<EventTypeFilter[]>(loadFilters);
  const [selectedAgent, setSelectedAgent] = useState(loadAgent);
  // Only owner / saas_admin sees the per-agent dropdown — skip the team query
  // entirely for agents to avoid wasted bandwidth and a minor team-roster leak.
  const { members } = useTeamMembers(false, { enabled: canFilterAgents });

  const agents: AgentOption[] = useMemo(
    () => members.map((m) => ({ id: m.id, fullName: m.full_name })),
    [members]
  );

  // On mobile, force week view to day view (week not available on mobile)
  useEffect(() => {
    if (isMobile && view === 'week') {
      setViewRaw('day');
    }
  }, [isMobile, view]);

  // Sync state → URL + localStorage
  useEffect(() => {
    setSearchParams({ view, date: format(currentDate, 'yyyy-MM-dd') }, { replace: true });
    safeWrite(LS_KEY_VIEW, view);
  }, [view, currentDate, setSearchParams]);

  // Persist filters to localStorage
  useEffect(() => {
    safeWrite(LS_KEY_FILTERS, JSON.stringify(activeFilters));
  }, [activeFilters]);

  // Persist selected agent to localStorage
  useEffect(() => {
    safeWrite(LS_KEY_AGENT, selectedAgent);
  }, [selectedAgent]);

  // Switching view preserves current date (no reset to today)
  const setView = useCallback((newView: CalendarViewType) => {
    setViewRaw(newView);
  }, []);

  const { startDate, endDate } = useMemo(
    () => getDateRange(view, currentDate),
    [view, currentDate]
  );

  const agentUserId = useMemo(() => {
    if (!canFilterAgents) return profile?.id ?? null;
    if (selectedAgent === 'all') return null;
    if (selectedAgent === 'mine') return profile?.id ?? null;
    return selectedAgent;
  }, [selectedAgent, profile?.id, canFilterAgents]);

  // Non-admin users MUST wait for profile to load before querying — otherwise
  // agentUserId === null briefly leaks dealership-wide events to an agent.
  // Owners / saas_admin and the explicit "all" selection are always allowed.
  const queryEnabled = canFilterAgents || selectedAgent === 'all' || !!profile?.id;

  const { events, isLoading } = useCalendarEvents(dealershipId, startDate, endDate, agentUserId, {
    enabled: queryEnabled,
  });

  const filteredEvents = useMemo(
    () =>
      activeFilters.length === 0 ? events : events.filter((e) => activeFilters.includes(e.type)),
    [events, activeFilters]
  );

  const handleNavigate = useCallback(
    (direction: 'prev' | 'next' | 'today') => {
      if (direction === 'today') {
        setCurrentDate(new Date());
        return;
      }

      setCurrentDate((prev) => {
        switch (view) {
          case 'month':
            return direction === 'next' ? addMonths(prev, 1) : subMonths(prev, 1);
          case 'week':
            return direction === 'next' ? addWeeks(prev, 1) : subWeeks(prev, 1);
          case 'day':
            return direction === 'next' ? addDays(prev, 1) : subDays(prev, 1);
        }
      });
    },
    [view]
  );

  const handleToggleFilter = useCallback((filter: EventTypeFilter) => {
    setActiveFilters((prev) => {
      if (prev.includes(filter)) {
        return prev.filter((f) => f !== filter);
      }
      return [...prev, filter];
    });
  }, []);

  const handleClearFilters = useCallback(() => {
    setActiveFilters([]);
  }, []);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold">Calendar</h1>
        <p className="text-sm text-muted-foreground">
          {isLoading ? 'Se încarcă...' : `${filteredEvents.length} evenimente`}
        </p>
      </div>

      <CalendarHeader
        view={view}
        onViewChange={setView}
        currentDate={currentDate}
        onNavigate={handleNavigate}
        activeFilters={activeFilters}
        onToggleFilter={handleToggleFilter}
        onClearFilters={handleClearFilters}
        selectedAgent={canFilterAgents ? selectedAgent : 'mine'}
        onAgentChange={setSelectedAgent}
        agents={canFilterAgents ? agents : []}
        canFilterAgents={canFilterAgents}
        isMobile={isMobile}
      />

      <div className="flex gap-4">
        <div className="flex-1 min-w-0">
          <FullCalendarView
            events={filteredEvents}
            currentDate={currentDate}
            view={view}
            onDateChange={setCurrentDate}
            onViewChange={setViewRaw}
            isMobile={isMobile}
          />
        </div>
        <CalendarSidebar events={filteredEvents} isMobile={isMobile} />
      </div>
    </div>
  );
};

export default CalendarTestIndex;
