import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

type CarStatus =
  | 'available'
  | 'reserved'
  | 'sold'
  | 'sold_pending'
  | 'in_transit'
  | 'in_compliance';

interface CarStatusBadgeProps {
  status: CarStatus | string | null;
  className?: string;
}

const statusConfig: Record<CarStatus, { label: string; className: string }> = {
  available: {
    label: 'Disponibil',
    className:
      'rounded-md bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800',
  },
  reserved: {
    label: 'Rezervat',
    className:
      'rounded-md bg-yellow-100 text-yellow-700 border-yellow-200 dark:bg-yellow-950 dark:text-yellow-300 dark:border-yellow-800',
  },
  sold_pending: {
    label: 'Vânzare în curs',
    className:
      'rounded-md bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800',
  },
  sold: {
    label: 'Vândut',
    className:
      'rounded-md bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800',
  },
  in_transit: {
    label: 'Pe drum',
    className:
      'rounded-md bg-purple-100 text-purple-700 border-purple-200 dark:bg-purple-950 dark:text-purple-300 dark:border-purple-800',
  },
  in_compliance: {
    label: 'Conformizare',
    className:
      'rounded-md bg-sky-100 text-sky-700 border-sky-200 dark:bg-sky-950 dark:text-sky-300 dark:border-sky-800',
  },
};

export const CarStatusBadge = ({ status, className }: CarStatusBadgeProps) => {
  const normalizedStatus = (status || 'available') as CarStatus;
  const config = statusConfig[normalizedStatus] || statusConfig.available;

  return (
    <Badge variant="outline" className={cn(config.className, className)}>
      {config.label}
    </Badge>
  );
};
