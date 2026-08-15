import { useQuery } from '@tanstack/react-query';
import { differenceInCalendarDays, format, isValid, parseISO } from 'date-fns';
import { ro } from 'date-fns/locale';
import { AlertTriangle, CheckCircle2, ExternalLink, ShieldAlert } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';

/* ── types ── */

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

/* ── helpers ── */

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

/* ── component ── */

export function AlertsItpRcaCard() {
  const navigate = useNavigate();
  const { dealershipId } = useAuth();

  const { data: cars, isLoading } = useQuery({
    /* Cheia se ia din catalog, nu se scrie de mână: sincronizarea în timp
       real invalidează exact valoarea de acolo. Scrisă de mână, o literă în
       plus n-ar da nicio eroare — cardul ar rămâne doar vechi. */
    queryKey: queryKeys.itpRcaAlerts(dealershipId),
    queryFn: async () => {
      const thirtyDaysFromNow = new Date();
      thirtyDaysFromNow.setDate(thirtyDaysFromNow.getDate() + 30);
      const sixMonthsAgo = new Date();
      sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);
      const upper = format(thirtyDaysFromNow, 'yyyy-MM-dd');
      const lower = format(sixMonthsAgo, 'yyyy-MM-dd');

      // Match cars whose ITP or RCA falls in [-6 months, +30 days]:
      //   (itp BETWEEN lower AND upper) OR (rca BETWEEN lower AND upper)
      // Lower bound prevents pulling years-expired junk that getAlertLevel
      // would later discard client-side.
      const { data, error } = await supabase
        .from('cars')
        .select('id, make, model, stock_number, itp_expiry_date, rca_expiry_date')
        .eq('dealership_id', dealershipId!)
        .neq('status', 'sold')
        .is('deleted_at', null)
        .or(
          `and(itp_expiry_date.gte.${lower},itp_expiry_date.lte.${upper}),and(rca_expiry_date.gte.${lower},rca_expiry_date.lte.${upper})`
        )
        .order('itp_expiry_date', { ascending: true });

      if (error) throw error;
      return (data || []) as CarAlert[];
    },
    enabled: !!dealershipId,
    retry: 2,
  });

  // Build & sort alerts
  const alerts: AlertItem[] = [];
  if (!isLoading) {
    for (const car of cars || []) {
      if (car.itp_expiry_date) {
        const result = getAlertLevel(car.itp_expiry_date);
        if (result) alerts.push({ car, type: 'ITP', date: car.itp_expiry_date, ...result });
      }
      if (car.rca_expiry_date) {
        const result = getAlertLevel(car.rca_expiry_date);
        if (result) alerts.push({ car, type: 'RCA', date: car.rca_expiry_date, ...result });
      }
    }
    alerts.sort((a, b) => a.daysLeft - b.daysLeft);
  }

  const total = alerts.length;

  /* ── item click ── */
  const go = (carId: string) => navigate(`/masini?carId=${carId}`);
  const onKey = (e: React.KeyboardEvent, carId: string) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      go(carId);
    }
  };

  /* ── render ── */
  return (
    <Card className="h-full flex flex-col">
      {/* ── header ── */}
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="flex items-center gap-2 text-sm">
          <ShieldAlert className="h-4 w-4 text-[#FF4500]" />
          Alerte ITP / RCA
          {total > 0 && (
            <Badge variant="destructive" className="ml-auto rounded-md text-xs">
              {total}
            </Badge>
          )}
        </CardTitle>
        <Button
          size="icon"
          variant="outline"
          className="h-7 w-7"
          onClick={() => navigate('/alerte')}
        >
          <ExternalLink className="h-3.5 w-3.5" />
        </Button>
      </CardHeader>

      {/* ── body ── */}
      <CardContent className="flex-1 flex flex-col">
        {isLoading ? (
          /* ── loading ── */
          <div className="space-y-2">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-[52px] w-full rounded-md" />
            ))}
          </div>
        ) : total === 0 ? (
          /* ── empty ── */
          <div className="flex flex-col items-center justify-center py-6 text-center">
            <CheckCircle2 className="h-10 w-10 text-green-500/50 mb-3" />
            <p className="text-sm text-muted-foreground">Toate documentele sunt în regulă</p>
          </div>
        ) : (
          /* ── list ── */
          <>
            <div className="space-y-2">
              {alerts.slice(0, 5).map((alert) => {
                const alertBg =
                  alert.level === 'expired'
                    ? 'bg-red-50 dark:bg-red-950/30'
                    : alert.level === 'critical'
                      ? 'bg-orange-50 dark:bg-orange-950/30'
                      : 'bg-yellow-50 dark:bg-yellow-950/30';
                return (
                  <div
                    key={`${alert.car.id}-${alert.type}`}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => onKey(e, alert.car.id)}
                    onClick={() => go(alert.car.id)}
                    className={`flex items-center justify-between rounded-md p-2.5 cursor-pointer transition-all hover:ring-1 hover:ring-border ${alertBg}`}
                  >
                    {/* left: icon + text */}
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="min-w-0">
                        <p className="text-[13px] font-medium truncate">
                          {alert.car.make} {alert.car.model}
                        </p>
                        <p className="text-[11px] text-muted-foreground truncate">
                          {alert.type} —{' '}
                          {format(parseISO(alert.date), 'd MMM yyyy', { locale: ro })}
                        </p>
                      </div>
                    </div>

                    {/* right: badge */}
                    {alert.level === 'expired' ? (
                      <Badge
                        variant="destructive"
                        className="shrink-0 rounded-md text-xs px-1.5 py-0.5"
                      >
                        Expirat
                      </Badge>
                    ) : (
                      <Badge
                        variant="outline"
                        className="shrink-0 rounded-md text-xs px-1.5 py-0.5"
                      >
                        {alert.daysLeft} {alert.daysLeft === 1 ? 'zi' : 'zile'}
                      </Badge>
                    )}
                  </div>
                );
              })}
            </div>

            {/* ── footer ── */}
            <div className="flex-1 min-h-3" />
            <div className="flex items-center justify-between border-t pt-3 px-1">
              <button
                type="button"
                onClick={() => navigate('/alerte')}
                className="text-xs text-muted-foreground hover:text-foreground transition-colors"
              >
                Toate alertele →
              </button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
