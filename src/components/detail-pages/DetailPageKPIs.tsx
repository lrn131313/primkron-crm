// src/components/detail-pages/DetailPageKPIs.tsx
import type { LucideIcon } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';

// ── Types ──────────────────────────────────────────────────────────

export interface KPICardConfig {
  label: string;
  value: string;
  icon: LucideIcon;
  iconBg: string; // e.g. 'bg-blue-100 dark:bg-blue-950'
  iconColor: string; // e.g. 'text-blue-600'
  onClick?: () => void;
}

interface DetailPageKPIsProps {
  activeTab: string;
  configs: Record<string, KPICardConfig[]>;
  className?: string;
}

// ── Color presets (shared across modules) ──────────────────────────

export const kpiColors = {
  blue: { bg: 'bg-blue-100 dark:bg-blue-950', text: 'text-blue-600' },
  rose: { bg: 'bg-rose-100 dark:bg-rose-950', text: 'text-rose-600' },
  emerald: { bg: 'bg-emerald-100 dark:bg-emerald-950', text: 'text-emerald-600' },
  amber: { bg: 'bg-amber-100 dark:bg-amber-950', text: 'text-amber-600' },
  green: { bg: 'bg-green-100 dark:bg-green-950', text: 'text-green-600' },
  purple: { bg: 'bg-purple-100 dark:bg-purple-950', text: 'text-purple-600' },
  red: { bg: 'bg-red-100 dark:bg-red-950', text: 'text-red-600' },
} as const;

// ── Component ──────────────────────────────────────────────────────

export function DetailPageKPIs({ activeTab, configs, className }: DetailPageKPIsProps) {
  const kpis = configs[activeTab] ?? configs.default ?? Object.values(configs)[0];
  if (!kpis || kpis.length === 0) return null;

  return (
    <div className={cn('grid gap-3 grid-cols-2 sm:grid-cols-4 px-4 pt-5 mb-5', className)}>
      {kpis.map((kpi) => {
        const Icon = kpi.icon;
        const isClickable = !!kpi.onClick;
        return (
          <Card
            key={kpi.label}
            className={
              isClickable ? 'cursor-pointer hover:shadow-md transition-shadow' : 'transition-shadow'
            }
            onClick={kpi.onClick}
          >
            <CardContent className="pt-4 pb-4 px-4">
              <div className="flex items-center gap-3">
                <div className={`rounded-md p-2 ${kpi.iconBg}`}>
                  <Icon className={`h-5 w-5 ${kpi.iconColor}`} />
                </div>
                <div>
                  <p className="text-base font-bold leading-tight tabular-nums">{kpi.value}</p>
                  <p className="text-xs text-muted-foreground leading-tight">{kpi.label}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
