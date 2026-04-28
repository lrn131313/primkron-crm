import type { RiskLevel } from '@/hooks/useReportData';

export const COLORS = [
  '#3b82f6',
  '#22c55e',
  '#f59e0b',
  '#ef4444',
  '#8b5cf6',
  '#6b7280',
  '#ec4899',
  '#14b8a6',
  '#f97316',
  '#64748b',
  '#a855f7',
  '#06b6d4',
  '#84cc16',
  '#e11d48',
  '#0ea5e9',
];

export const AGE_CHART_CONFIG = { count: { label: 'Mașini', color: '#3b82f6' } };

export const ROTATION_CHART_CONFIG = {
  sold: { label: 'Vândute', color: '#22c55e' },
  avgDays: { label: 'Zile medii', color: '#f59e0b' },
};

export const COST_BREAKDOWN_CHART_CONFIG = { value: { label: 'Cost' } };

export const RISK_BADGE_STYLES: Record<RiskLevel, string> = {
  critical:
    'bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800',
  high: 'bg-orange-100 text-orange-700 border-orange-200 dark:bg-orange-950 dark:text-orange-300 dark:border-orange-800',
  medium:
    'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800',
  low: 'bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800',
};

export const RISK_LABELS: Record<RiskLevel, string> = {
  critical: 'Critic',
  high: 'Ridicat',
  medium: 'Mediu',
  low: 'Scăzut',
};
