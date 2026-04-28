/**
 * Horizontal proportional bar used inside report sections (Sales-detail
 * by-status, payments by method) to show a value's share of the row max
 * without needing a chart library. Colour is supplied by the caller as a
 * Tailwind background class so the consumer owns the palette.
 */
interface DataBarProps {
  value: number;
  max: number;
  color: string;
  label: string;
  subLabel: string;
}

export const DataBar = ({ value, max, color, label, subLabel }: DataBarProps) => {
  const pct = max > 0 ? Math.round((value / max) * 100) : 0;
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-sm">
        <span className="font-medium truncate">{label}</span>
        <span className="text-muted-foreground ml-2 whitespace-nowrap">{subLabel}</span>
      </div>
      <div className="h-3 w-full rounded-md bg-muted overflow-hidden">
        <div
          className={`h-full rounded-md transition-all ${color}`}
          style={{ width: `${Math.max(pct, 2)}%` }}
        />
      </div>
    </div>
  );
};
