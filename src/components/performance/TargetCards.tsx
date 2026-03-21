import { CheckCircle } from 'lucide-react';

import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';

interface MetricValues {
  sales_count: number;
  revenue: number;
  test_drives_completed: number;
  deals_won: number;
  new_customers: number;
  task_completion_rate: number;
}

interface TargetCardsProps {
  metrics: MetricValues;
  targets: Record<string, number> | null;
}

interface MetricConfig {
  label: string;
  color: string;
  suffix?: string;
  format?: (v: number) => string;
}

const METRIC_CONFIG: Record<string, MetricConfig> = {
  sales_count: { label: 'Vânzări', color: 'bg-blue-500' },
  revenue: {
    label: 'Venit',
    color: 'bg-amber-500',
    format: (v) => v.toLocaleString('ro-RO') + ' RON',
  },
  test_drives_completed: { label: 'Test Drive-uri', color: 'bg-emerald-500' },
  deals_won: { label: 'Deal-uri câștigate', color: 'bg-violet-500' },
  new_customers: { label: 'Clienți noi', color: 'bg-pink-500' },
  task_completion_rate: {
    label: 'Rata completare tasks',
    color: 'bg-teal-500',
    suffix: '%',
  },
};

const METRIC_KEYS = Object.keys(METRIC_CONFIG) as (keyof MetricValues)[];

function formatValue(key: string, value: number): string {
  const config = METRIC_CONFIG[key];
  if (config.format) return config.format(value);
  if (config.suffix) return `${value}${config.suffix}`;
  return String(value);
}

export default function TargetCards({ metrics, targets }: TargetCardsProps) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
      {METRIC_KEYS.map((key) => {
        const config = METRIC_CONFIG[key];
        const current = metrics[key] ?? 0;
        const target = targets?.[key] ?? null;

        const percentage =
          target != null && target > 0
            ? Math.min(Math.round((current / target) * 100), 100)
            : null;

        const isComplete = percentage != null && percentage >= 100;

        return (
          <Card key={key} className="rounded-md">
            <CardContent className="pt-5 pb-4 px-5">
              {/* Header row */}
              <div className="mb-3 flex items-center justify-between">
                <span className="text-sm font-medium text-muted-foreground">
                  {config.label}
                </span>
                {isComplete && (
                  <CheckCircle className="h-4 w-4 text-emerald-500" />
                )}
              </div>

              {/* Value row */}
              <div className="mb-3 flex items-baseline gap-1.5">
                <span className="text-2xl font-semibold leading-none tracking-tight">
                  {formatValue(key, current)}
                </span>
                {target != null && (
                  <span className="text-sm text-muted-foreground">
                    / {formatValue(key, target)}
                  </span>
                )}
              </div>

              {/* Progress bar */}
              {target != null ? (
                <>
                  <div className="relative h-2 w-full overflow-hidden rounded-full bg-secondary">
                    <div
                      className={cn(
                        'h-full transition-all',
                        config.color,
                      )}
                      style={{ width: `${percentage}%` }}
                    />
                  </div>
                  <p className="mt-1.5 text-xs text-muted-foreground">
                    {percentage}% din obiectiv
                  </p>
                </>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Niciun obiectiv setat
                </p>
              )}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
