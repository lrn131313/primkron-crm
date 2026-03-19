import { Badge } from '@/components/ui/badge';
import { FINANCIAL_STATUSES, SALE_STATUSES } from '@/hooks/useSales';

interface SaleStatusBadgeProps {
  status: string;
  className?: string;
}

export function SaleStatusBadge({ status, className }: SaleStatusBadgeProps) {
  const found = SALE_STATUSES.find((s) => s.value === status);
  return (
    <Badge
      variant="outline"
      className={`rounded-md whitespace-nowrap ${found?.color || ''} ${className || ''}`}
    >
      {found?.label || status}
    </Badge>
  );
}

interface FinancialBadgeProps {
  financial: string;
  className?: string;
}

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
