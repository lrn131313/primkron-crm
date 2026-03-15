import { CalendarCheck, Car, CheckCircle, UserX, XCircle } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import type { TestDriveKPIs as KPIData } from '@/hooks/useAllTestDrives';

interface TestDriveKPIsProps {
  kpis: KPIData | undefined;
  isLoading: boolean;
}

const kpiConfig = [
  { key: 'total', label: 'Total', icon: Car, color: 'text-primary', bg: 'bg-primary/10' },
  {
    key: 'scheduled',
    label: 'Programate',
    icon: CalendarCheck,
    color: 'text-blue-600 dark:text-blue-400',
    bg: 'bg-blue-100 dark:bg-blue-900/30',
  },
  {
    key: 'completed',
    label: 'Finalizate',
    icon: CheckCircle,
    color: 'text-green-600 dark:text-green-400',
    bg: 'bg-green-100 dark:bg-green-900/30',
  },
  {
    key: 'cancelled',
    label: 'Anulate',
    icon: XCircle,
    color: 'text-red-600 dark:text-red-400',
    bg: 'bg-red-100 dark:bg-red-900/30',
  },
  {
    key: 'no_show',
    label: 'Neprezentați',
    icon: UserX,
    color: 'text-orange-600 dark:text-orange-400',
    bg: 'bg-orange-100 dark:bg-orange-900/30',
  },
] as const;

export const TestDriveKPICards = ({ kpis, isLoading }: TestDriveKPIsProps) => {
  if (isLoading) {
    return (
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {[1, 2, 3, 4, 5].map((i) => (
          <Card key={i}>
            <CardContent className="pt-4 pb-4 px-4">
              <div className="flex items-center gap-3">
                <Skeleton className="h-9 w-9 rounded-md" />
                <div>
                  <Skeleton className="h-6 w-10 mb-1" />
                  <Skeleton className="h-4 w-16" />
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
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
                  <p className="text-lg font-bold">{value}</p>
                  <p className="text-xs text-muted-foreground">{kpi.label}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
};
