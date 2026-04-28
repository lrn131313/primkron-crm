interface CompareIndicatorProps {
  value: number;
  avg: number;
  suffix?: string;
  inverse?: boolean;
}

/**
 * Small "value vs team average" arrow + percent delta.
 * `inverse` flips the good/bad colour for metrics where lower is better
 * (e.g. avgCloseDays).
 */
export const CompareIndicator = ({
  value,
  avg,
  suffix = '',
  inverse = false,
}: CompareIndicatorProps) => {
  if (avg === 0) return null;
  const diff = Math.round(((value - avg) / avg) * 100);
  if (diff === 0) return <span className="text-xs text-muted-foreground ml-1">= medie</span>;
  const isGood = inverse ? diff < 0 : diff > 0;
  return (
    <span className={`text-xs ml-1 ${isGood ? 'text-green-600' : 'text-red-500'}`}>
      {diff > 0 ? '↑' : '↓'} {Math.abs(diff)}%{suffix}
    </span>
  );
};
