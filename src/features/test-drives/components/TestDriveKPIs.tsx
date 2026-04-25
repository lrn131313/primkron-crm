import { CalendarCheck, Car, CheckCircle, UserX, XCircle } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import {
  type TestDriveKPIs as KPIData,
  useTestDriveKPIs,
} from '@/features/test-drives/hooks/useTestDriveKPIs';

const kpiConfig = [
  {
    key: 'total',
    label: 'Total Test Drive-uri',
    icon: Car,
    color: 'text-slate-700 dark:text-slate-300',
    bg: 'bg-slate-100 dark:bg-slate-950',
  },
  {
    key: 'scheduled',
    label: 'Programate',
    icon: CalendarCheck,
    color: 'text-blue-700 dark:text-blue-300',
    bg: 'bg-blue-100 dark:bg-blue-950',
  },
  {
    key: 'completed',
    label: 'Finalizate',
    icon: CheckCircle,
    color: 'text-green-700 dark:text-green-300',
    bg: 'bg-green-100 dark:bg-green-950',
  },
  {
    key: 'cancelled',
    label: 'Anulate',
    icon: XCircle,
    color: 'text-red-700 dark:text-red-300',
    bg: 'bg-red-100 dark:bg-red-950',
  },
  {
    key: 'no_show',
    label: 'Neprezentați',
    icon: UserX,
    color: 'text-orange-700 dark:text-orange-300',
    bg: 'bg-orange-100 dark:bg-orange-950',
  },
] as const;

/**
 * KPI cards for the test drives list. Self-fetches KPI counts via
 * `useTestDriveKPIs` (mirroring `CustomersKpiCards`) so the index page no
 * longer needs to pass the data down as a prop.
 */
export const TestDriveKPICards = () => {
  const { data: kpis } = useTestDriveKPIs();

  return (
    <div className="grid gap-3 grid-cols-2 md:grid-cols-3 lg:grid-cols-5 [&>*:last-child]:col-span-2 md:[&>*:last-child]:col-span-1">
      {kpiConfig.map((kpi) => {
        const value = kpis?.[kpi.key as keyof KPIData] ?? 0;
        return (
          <Card key={kpi.key}>
            <CardContent className="pt-4 pb-4 px-4">
              <div className="flex items-center gap-3">
                <div className={`rounded-md p-2 ${kpi.bg}`}>
                  <kpi.icon className={`h-5 w-5 ${kpi.color}`} />
                </div>
                <div>
                  <p className="text-base font-bold leading-tight">{value}</p>
                  <p className="text-xs text-muted-foreground leading-tight">{kpi.label}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
};
