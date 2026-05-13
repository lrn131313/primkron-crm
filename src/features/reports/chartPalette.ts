/**
 * Single source of truth for chart colors across the Rapoarte module.
 * Imported by every recharts component + every KPI sparkline.
 *
 * REPORT_CHART_PALETTE — categorical, used for any chart whose colors don't
 * carry semantic meaning (top-brands donut, by-source bar chart, etc.).
 * Cycled when there are more series than colors.
 *
 * REPORT_SEMANTIC — used ONLY when color carries meaning (win = green,
 * lost = red, stalled = amber, active = blue). Pipeline funnel charts and
 * win/loss surfaces consume this.
 */

export const REPORT_CHART_PALETTE = [
  '#3b82f6', // blue-500 — primary
  '#8b5cf6', // violet-500
  '#06b6d4', // cyan-500
  '#10b981', // emerald-500
  '#f59e0b', // amber-500
  '#ec4899', // pink-500
  '#6366f1', // indigo-500
] as const;

export type ReportChartColor = (typeof REPORT_CHART_PALETTE)[number];

export const REPORT_SEMANTIC = {
  won: '#16a34a', // green-600
  lost: '#dc2626', // red-600
  stalled: '#f59e0b', // amber-500
  active: '#3b82f6', // blue-500
  neutral: '#6b7280', // gray-500
} as const;

export type ReportSemantic = keyof typeof REPORT_SEMANTIC;

/** Returns palette[i % length] so chart consumers can pick deterministically. */
export const pickColor = (index: number): ReportChartColor =>
  REPORT_CHART_PALETTE[index % REPORT_CHART_PALETTE.length];
