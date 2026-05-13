import { AlertCircle, CalendarClock, Clock, PhoneOff } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent } from '@/components/ui/card';
import { useAgentActionItems } from '@/features/reports/hooks/useAgentActionItems';

export const ActionItemsSection = () => {
  const navigate = useNavigate();
  const { overdueTasks, staleDeals, coldLeads, todaysTestDrives, isLoading } =
    useAgentActionItems();

  const items = [
    {
      icon: AlertCircle,
      iconBg: 'bg-red-100 dark:bg-red-950',
      iconColor: 'text-red-700 dark:text-red-300',
      label: 'Sarcini cu termen depășit',
      count: overdueTasks.length,
      onClick: () => navigate('/sarcini?filter=overdue'),
    },
    {
      icon: Clock,
      iconBg: 'bg-amber-100 dark:bg-amber-950',
      iconColor: 'text-amber-700 dark:text-amber-300',
      label: 'Deal-uri blocate > 14 zile',
      count: staleDeals.length,
      onClick: () => navigate('/pipeline?filter=stale'),
    },
    {
      icon: PhoneOff,
      iconBg: 'bg-orange-100 dark:bg-orange-950',
      iconColor: 'text-orange-700 dark:text-orange-300',
      label: 'Lead-uri de recontactat (> 7 zile)',
      count: coldLeads.length,
      onClick: () => navigate('/clienti?status=de_recontactat'),
    },
    {
      icon: CalendarClock,
      iconBg: 'bg-blue-100 dark:bg-blue-950',
      iconColor: 'text-blue-700 dark:text-blue-300',
      label: 'Test drive-uri programate azi',
      count: todaysTestDrives.length,
      onClick: () => navigate('/test-drives?date=today'),
    },
  ];

  return (
    <section className="mb-8">
      <h2 className="text-sm font-semibold mb-3">De făcut acum</h2>
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        {items.map((it) => (
          <Card
            key={it.label}
            className="cursor-pointer hover:bg-muted/50 transition-colors"
            onClick={it.onClick}
          >
            <CardContent className="pt-4 pb-4 px-4">
              <div className="flex items-center gap-3">
                <div className={`rounded-md p-2 ${it.iconBg}`}>
                  <it.icon className={`h-5 w-5 ${it.iconColor}`} aria-hidden="true" />
                </div>
                <div>
                  <p className="text-lg font-bold tabular-nums">{isLoading ? '—' : it.count}</p>
                  <p className="text-xs text-muted-foreground leading-tight">{it.label}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </section>
  );
};
