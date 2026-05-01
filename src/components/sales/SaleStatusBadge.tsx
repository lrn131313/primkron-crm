import { Badge } from '@/components/ui/badge';
import { SALE_STATUSES } from '@/hooks/useSales';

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
