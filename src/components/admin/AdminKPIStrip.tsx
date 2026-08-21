import { AlertTriangle, Building2, CheckCircle2, Clock, CreditCard, Users } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import type { AdminStats } from '@/hooks/useAdminData';

interface AdminKPIStripProps {
  stats: AdminStats;
  onAlertsClick?: () => void;
}

function formatEur(cents: number | null) {
  if (cents === null) return '—';
  return `€${(cents / 100).toFixed(0)}`;
}

/**
 * Admin dashboard KPI strip — uses the canonical CRM KPI card (icon box + value
 * + label, matching CustomersKpiCards / AdminDealersKpiCards). The Atenție card
 * stays clickable (scrolls to the alerts column) with an amber accent.
 */
export function AdminKPIStrip({ stats, onAlertsClick }: AdminKPIStripProps) {
  /* 🟥 Suma se face peste OBIECT, nu peste o listă scrisă de mână.
     Măsurat 21 aug 2026: lista enumera cinci feluri de alarmă, iar al şaselea
     („facturi de abonament neemise") tocmai apăruse. Cifra din capul paginii
     arăta 1, coloana de dedesubt arăta 2 — şi nimic nu se plângea.
     O listă scrisă de mână rămâne mereu în urmă; obiectul nu poate. */
  const alertTotal = Object.values(stats.alertCounts).reduce((a, n) => a + n, 0);

  const cards = [
    {
      label: 'Dealeri',
      value: stats.totalDealerships,
      icon: Building2,
      color: 'text-slate-700 dark:text-slate-300',
      bg: 'bg-slate-100 dark:bg-slate-950',
    },
    {
      label: 'Activi',
      value: stats.activeDealerships,
      icon: CheckCircle2,
      color: 'text-green-700 dark:text-green-300',
      bg: 'bg-green-100 dark:bg-green-950',
    },
    {
      // Planuri DATE de noi din panou, care încă merg. Eticheta zicea „Trial",
      // dar numărul se lua după o stare pe care baza n-o scrie niciodată — deci
      // arăta 0 oricâte probe dădeai.
      label: 'În probă',
      value: stats.trialDealerships,
      icon: Clock,
      color: 'text-blue-700 dark:text-blue-300',
      bg: 'bg-blue-100 dark:bg-blue-950',
    },
    {
      label: 'MRR',
      value: formatEur(stats.mrrCents),
      icon: CreditCard,
      color: 'text-purple-700 dark:text-purple-300',
      bg: 'bg-purple-100 dark:bg-purple-950',
    },
    {
      label: 'Utilizatori',
      value: stats.totalUsers,
      icon: Users,
      color: 'text-indigo-700 dark:text-indigo-300',
      bg: 'bg-indigo-100 dark:bg-indigo-950',
    },
  ];

  return (
    <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-6">
      {cards.map((card) => (
        <Card key={card.label}>
          <CardContent className="pt-4 pb-4 px-4">
            <div className="flex items-center gap-3">
              <div className={`rounded-md p-2 ${card.bg}`}>
                <card.icon className={`h-5 w-5 ${card.color}`} aria-hidden="true" />
              </div>
              <div>
                <p className="text-base font-bold leading-tight tabular-nums">{card.value}</p>
                <p className="text-xs text-muted-foreground leading-tight">{card.label}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      ))}

      {/* Atenție — clickable; scrolls to the alerts column */}
      <button type="button" onClick={onAlertsClick} className="w-full text-left">
        <Card className="border-amber-200 bg-amber-50 transition-opacity hover:opacity-90 dark:border-amber-900/50 dark:bg-amber-950/20">
          <CardContent className="pt-4 pb-4 px-4">
            <div className="flex items-center gap-3">
              <div className="rounded-md p-2 bg-amber-100 dark:bg-amber-950">
                <AlertTriangle
                  className="h-5 w-5 text-amber-700 dark:text-amber-300"
                  aria-hidden="true"
                />
              </div>
              <div>
                <p className="text-base font-bold leading-tight tabular-nums text-amber-900 dark:text-amber-200">
                  {alertTotal}
                </p>
                <p className="text-xs leading-tight text-amber-700 dark:text-amber-300">Atenție</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </button>
    </div>
  );
}
