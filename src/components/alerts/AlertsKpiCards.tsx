import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Car, Clock, ShieldAlert, XCircle } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';
import type { AlertsFiltersType } from '@/hooks/useAlertsPaginated';

interface AlertsKpiCardsProps {
  onKpiClick?: (severity: AlertsFiltersType['severity']) => void;
  activeSeverity?: AlertsFiltersType['severity'];
}

export const AlertsKpiCards = ({ onKpiClick, activeSeverity }: AlertsKpiCardsProps) => {
  const { dealershipId } = useAuth();

  const { data: counts } = useQuery({
    queryKey: queryKeys.alertsKpi(dealershipId),
    staleTime: 5 * 60 * 1000,
    enabled: !!dealershipId,
    queryFn: async () => {
      if (!dealershipId) return { total: 0, expired: 0, critical: 0, warning: 0, sold: 0 };

      const today = new Date().toISOString().split('T')[0];
      const in7 = new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0];
      const in30 = new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0];

      const base = (q: ReturnType<typeof supabase.from>) =>
        q.eq('dealership_id', dealershipId).is('deleted_at', null);

      const orExpiring = (q: ReturnType<typeof supabase.from>, cutoff: string) =>
        base(q).or(`itp_expiry_date.lte.${cutoff},rca_expiry_date.lte.${cutoff}`);

      const [totalRes, expiredRes, criticalRes, soldRes] = await Promise.all([
        // Total: any doc ≤30 days
        orExpiring(
          supabase.from('cars').select('*', { count: 'exact', head: true }),
          in30
        ),
        // Expired: any doc ≤ today
        orExpiring(
          supabase.from('cars').select('*', { count: 'exact', head: true }),
          today
        ),
        // Critical: any doc ≤7 days (includes expired)
        orExpiring(
          supabase.from('cars').select('*', { count: 'exact', head: true }),
          in7
        ),
        // Sold with alerts
        orExpiring(
          supabase.from('cars').select('*', { count: 'exact', head: true }),
          in30
        ).eq('status', 'sold'),
      ]);

      const total = totalRes.count ?? 0;
      const expired = expiredRes.count ?? 0;
      const critical = Math.max(0, (criticalRes.count ?? 0) - expired);
      const warning = Math.max(0, total - (criticalRes.count ?? 0));

      return {
        total,
        expired,
        critical,
        warning,
        sold: soldRes.count ?? 0,
      };
    },
  });

  const { total, expired, critical, warning, sold } = counts ?? {
    total: 0,
    expired: 0,
    critical: 0,
    warning: 0,
    sold: 0,
  };

  const cards: {
    label: string;
    value: number;
    icon: typeof ShieldAlert;
    color: string;
    bg: string;
    severity: AlertsFiltersType['severity'];
  }[] = [
    {
      label: 'Total Alerte',
      value: total,
      icon: ShieldAlert,
      color: 'text-slate-700 dark:text-slate-300',
      bg: 'bg-slate-100 dark:bg-slate-950',
      severity: undefined,
    },
    {
      label: 'Expirate',
      value: expired,
      icon: XCircle,
      color: 'text-red-700 dark:text-red-300',
      bg: 'bg-red-100 dark:bg-red-950',
      severity: 'expired',
    },
    {
      label: 'Critice (≤7 zile)',
      value: critical,
      icon: AlertTriangle,
      color: 'text-orange-700 dark:text-orange-300',
      bg: 'bg-orange-100 dark:bg-orange-950',
      severity: 'critical',
    },
    {
      label: 'Warning (≤30 zile)',
      value: warning,
      icon: Clock,
      color: 'text-yellow-700 dark:text-yellow-300',
      bg: 'bg-yellow-100 dark:bg-yellow-950',
      severity: 'warning',
    },
    {
      label: 'Mașini Vândute',
      value: sold,
      icon: Car,
      color: 'text-green-700 dark:text-green-300',
      bg: 'bg-green-100 dark:bg-green-950',
      severity: undefined,
    },
  ];

  return (
    <div className="grid gap-3 grid-cols-2 md:grid-cols-3 lg:grid-cols-5 [&>*:last-child]:col-span-2 md:[&>*:last-child]:col-span-1">
      {cards.map((card) => (
        <Card
          key={card.label}
          className={onKpiClick ? 'cursor-pointer transition-shadow hover:shadow-md' : ''}
          onClick={() => onKpiClick?.(activeSeverity === card.severity ? undefined : card.severity)}
        >
          <CardContent className="pt-4 pb-4 px-4">
            <div className="flex items-center gap-3">
              <div className={`rounded-md p-2 ${card.bg}`}>
                <card.icon className={`h-5 w-5 ${card.color}`} />
              </div>
              <div>
                <p className="text-base font-bold leading-tight">{card.value}</p>
                <p className="text-xs text-muted-foreground leading-tight">{card.label}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
};
