import { Badge } from '@/components/ui/badge';
import { FINANCIAL_STATUSES } from '@/hooks/useSales';

interface FinancialBadgeProps {
  financial: string;
  className?: string;
}

/**
 * Pill showing the financial state of a sale (Achitat / Parțial / Neachitat).
 * V-U14 — split out of `SaleStatusBadge.tsx` so the file name reflects the
 * component inside.
 */
export function FinancialBadge({ financial, className }: FinancialBadgeProps) {
  const found = FINANCIAL_STATUSES.find((s) => s.value === financial);
  return (
    <Badge
      variant="outline"
      className={`rounded-md whitespace-nowrap ${found?.color || ''} ${className || ''}`}
    >
      {found?.label || financial}
    </Badge>
  );
}
