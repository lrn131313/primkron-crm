import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { ShieldAlert, CheckCircle2, AlertTriangle } from 'lucide-react';
import { differenceInCalendarDays, format, parseISO, isValid } from 'date-fns';
import { ro } from 'date-fns/locale';

interface CarAlert {
  id: string;
  make: string;
  model: string;
  stock_number: string;
  itp_expiry_date: string | null;
  rca_expiry_date: string | null;
}

type AlertLevel = 'expired' | 'critical' | 'warning';

interface AlertItem {
  car: CarAlert;
  type: 'ITP' | 'RCA';
  date: string;
  level: AlertLevel;
  daysLeft: number;
}

function getAlertLevel(expiryDate: string): { level: AlertLevel; daysLeft: number } | null {
  const parsed = parseISO(expiryDate);
  if (!isValid(parsed)) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = differenceInCalendarDays(parsed, today);
  if (days < 0) return { level: 'expired', daysLeft: days };
  if (days <= 7) return { level: 'critical', daysLeft: days };
  if (days <= 30) return { level: 'warning', daysLeft: days };
  return null;
}

const levelConfig: Record<AlertLevel, { bg: string; text: string; label: string }> = {
  expired: { bg: 'bg-red-100 dark:bg-red-950', text: 'text-red-700 dark:text-red-400', label: 'Expirat' },
  critical: { bg: 'bg-orange-100 dark:bg-orange-950', text: 'text-orange-700 dark:text-orange-400', label: '< 7 zile' },
  warning: { bg: 'bg-yellow-100 dark:bg-yellow-950', text: 'text-yellow-700 dark:text-yellow-400', label: '< 30 zile' },
};

export function AlertsItpRcaCard() {
  const navigate = useNavigate();
  const { dealershipId } = useAuth();

  const { data: cars, isLoading } = useQuery({
    queryKey: ['itp-rca-alerts', dealershipId],
    queryFn: async () => {
      const thirtyDaysFromNow = new Date();
      thirtyDaysFromNow.setDate(thirtyDaysFromNow.getDate() + 30);
      const cutoff = format(thirtyDaysFromNow, 'yyyy-MM-dd');

      const { data, error } = await supabase
        .from('cars')
        .select('id, make, model, stock_number, itp_expiry_date, rca_expiry_date')
        .eq('dealership_id', dealershipId!)
        .neq('status', 'sold')
        .is('deleted_at', null)
        .or(`itp_expiry_date.lte.${cutoff},rca_expiry_date.lte.${cutoff}`)
        .order('itp_expiry_date', { ascending: true });

      if (error) throw error;
      return (data || []) as CarAlert[];
    },
    enabled: !!dealershipId,
    retry: 2,
  });

  if (isLoading) {
    return (
      <Card className="h-full flex flex-col">
        <CardHeader className="shrink-0">
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldAlert className="h-5 w-5 text-[#FF4500]" />
            Alerte ITP / RCA
          </CardTitle>
        </CardHeader>
        <CardContent className="flex-1">
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  // Build alerts list
  const alerts: AlertItem[] = [];
  for (const car of cars || []) {
    if (car.itp_expiry_date) {
      const result = getAlertLevel(car.itp_expiry_date);
      if (result) {
        alerts.push({ car, type: 'ITP', date: car.itp_expiry_date, ...result });
      }
    }
    if (car.rca_expiry_date) {
      const result = getAlertLevel(car.rca_expiry_date);
      if (result) {
        alerts.push({ car, type: 'RCA', date: car.rca_expiry_date, ...result });
      }
    }
  }

  // Sort: expired first, then by days left ascending
  alerts.sort((a, b) => a.daysLeft - b.daysLeft);

  return (
    <Card className="h-full flex flex-col">
      <CardHeader className="shrink-0">
        <CardTitle className="flex items-center gap-2 text-base">
          <ShieldAlert className="h-5 w-5 text-[#FF4500]" />
          Alerte ITP / RCA
          {alerts.length > 0 && (
            <Badge variant="destructive" className="ml-auto rounded-md text-xs">
              {alerts.length}
            </Badge>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex-1 overflow-hidden">
        {alerts.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-muted-foreground">
            <CheckCircle2 className="h-10 w-10 mb-2 text-green-500" />
            <p className="text-sm">Toate documentele sunt în regulă</p>
          </div>
        ) : (
          <div className="space-y-2 h-full overflow-y-auto pr-1">
            {alerts.map((alert) => {
              const config = levelConfig[alert.level];
              return (
                <div
                  key={`${alert.car.id}-${alert.type}`}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') navigate(`/cars?carId=${alert.car.id}`); }}
                  className={`flex items-center justify-between rounded-md p-2.5 cursor-pointer hover:opacity-80 transition-opacity ${config.bg}`}
                  onClick={() => navigate(`/cars?carId=${alert.car.id}`)}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <AlertTriangle className={`h-4 w-4 shrink-0 ${config.text}`} />
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">
                        {alert.car.make} {alert.car.model}
                        <span className="text-muted-foreground font-normal ml-1">
                          #{alert.car.stock_number}
                        </span>
                      </p>
                      <p className={`text-xs ${config.text}`}>
                        {alert.type} — {format(parseISO(alert.date), 'd MMM yyyy', { locale: ro })}
                      </p>
                    </div>
                  </div>
                  <Badge variant="outline" className={`shrink-0 rounded-md ${config.text} border-current text-xs`}>
                    {alert.level === 'expired'
                      ? config.label
                      : `${alert.daysLeft} ${alert.daysLeft === 1 ? 'zi' : 'zile'}`}
                  </Badge>
                </div>
              );
            })}
          </div>
        )}
        <div className="shrink-0 flex items-center justify-between border-t pt-3 mt-2 px-1">
          <button onClick={() => navigate('/cars')} className="text-xs text-muted-foreground hover:text-foreground transition-colors">
            Toate alertele →
          </button>
          <button onClick={() => navigate('/reports')} className="text-xs text-muted-foreground hover:text-foreground transition-colors">
            Rapoarte →
          </button>
        </div>
      </CardContent>
    </Card>
  );
}
