import { Card, CardContent } from '@/components/ui/card';

export interface KpiTrendCardProps {
  label: string;
  value: string | number;
  deltaPct: number | null;
  sparkline: number[];
  sparkColor?: string;
}

const DEFAULT_SPARK = '#3b82f6';

/**
 * Larger KPI card with title row (label + delta), big value, and a 40px
 * inline-SVG sparkline. Used in the "trend" layer below the snapshot strip.
 * Sparkline is plain SVG (not recharts) — no library overhead for a 40px chart.
 */
export const KpiTrendCard = ({
  label,
  value,
  deltaPct,
  sparkline,
  sparkColor = DEFAULT_SPARK,
}: KpiTrendCardProps) => {
  const deltaSign = deltaPct === null ? null : deltaPct >= 0 ? '↑' : '↓';
  const deltaColor =
    deltaPct === null
      ? ''
      : deltaPct >= 0
        ? 'text-green-600 dark:text-green-400'
        : 'text-red-600 dark:text-red-400';

  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center justify-between mb-1">
          <p className="text-sm font-medium text-foreground">{label}</p>
          {deltaPct !== null && (
            <span className={`text-xs font-semibold ${deltaColor}`}>
              {deltaSign} {Math.abs(deltaPct)}%
            </span>
          )}
        </div>
        <p className="text-2xl font-semibold tabular-nums tracking-tight">{value}</p>
        {sparkline.length >= 2 && <Sparkline data={sparkline} color={sparkColor} />}
      </CardContent>
    </Card>
  );
};

const Sparkline = ({ data, color }: { data: number[]; color: string }) => {
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  const points = data
    .map((v, i) => {
      const x = (i / (data.length - 1)) * 200;
      const y = 36 - ((v - min) / range) * 30;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  return (
    <svg className="mt-2 w-full" viewBox="0 0 200 40" preserveAspectRatio="none" aria-hidden="true">
      <polyline points={points} fill="none" stroke={color} strokeWidth={2} />
    </svg>
  );
};
