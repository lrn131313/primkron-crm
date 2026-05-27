import type { AdminStats } from '@/hooks/useAdminData';

interface AdminKPIStripProps {
  stats: AdminStats;
  onAlertsClick?: () => void;
}

function formatEur(cents: number | null) {
  if (cents === null) return '—';
  return `€${(cents / 100).toFixed(0)}`;
}

export function AdminKPIStrip({ stats, onAlertsClick }: AdminKPIStripProps) {
  const alertTotal =
    stats.alertCounts.emailsBounced +
    stats.alertCounts.trialExpiringSoon +
    stats.alertCounts.pendingApproval +
    stats.alertCounts.templatesPending;
  const activePct = stats.totalDealerships
    ? Math.round((stats.activeDealerships / stats.totalDealerships) * 100)
    : 0;

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
      <KPICard
        label="Dealeri"
        value={stats.totalDealerships}
        sub={`+${stats.newDealershipsThisMonth} luna asta`}
        subTone="positive"
      />
      <KPICard label="Activi" value={stats.activeDealerships} sub={`${activePct}% din total`} />
      <KPICard
        label="Trial"
        value={stats.trialDealerships}
        sub={
          stats.alertCounts.trialExpiringSoon
            ? `${stats.alertCounts.trialExpiringSoon} expiră curând`
            : ''
        }
        subTone={stats.alertCounts.trialExpiringSoon ? 'warning' : undefined}
      />
      <KPICard
        label="MRR"
        value={formatEur(stats.mrrCents)}
        sub={stats.mrrCents === null ? 'Stripe în curând' : ''}
      />
      <KPICard
        label="Utilizatori"
        value={stats.totalUsers}
        sub={
          stats.totalDealerships
            ? `~${Math.round(stats.totalUsers / stats.totalDealerships)} / dealer`
            : ''
        }
      />
      <button
        type="button"
        onClick={onAlertsClick}
        className="rounded-md border bg-amber-50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900/50 px-3 py-2 text-left hover:opacity-90"
      >
        <div className="text-[10px] uppercase tracking-wide text-amber-700 dark:text-amber-300">
          <span aria-hidden="true">⚠</span> Atenție
        </div>
        <div className="text-xl font-bold leading-tight text-amber-900 dark:text-amber-200">
          {alertTotal}
        </div>
        <div className="text-[10px] text-amber-700 dark:text-amber-300">Vezi →</div>
      </button>
    </div>
  );
}

function KPICard({
  label,
  value,
  sub,
  subTone,
}: {
  label: string;
  value: number | string;
  sub?: string;
  subTone?: 'positive' | 'warning';
}) {
  return (
    <div className="rounded-md border bg-card px-3 py-2">
      <div className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className="text-xl font-bold leading-tight">{value}</div>
      {sub && (
        <div
          className={`text-[10px] ${
            subTone === 'positive'
              ? 'text-emerald-600 dark:text-emerald-400'
              : subTone === 'warning'
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-muted-foreground'
          }`}
        >
          {sub}
        </div>
      )}
    </div>
  );
}
