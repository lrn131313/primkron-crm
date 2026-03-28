import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

type CustomerStatus = 'nou' | 'activ' | 'client' | 'inactiv' | 'de_recontactat' | 'refuzat';

interface CustomerStatusBadgeProps {
  status: CustomerStatus | string | null;
  className?: string;
}

const statusConfig: Record<string, { label: string; className: string }> = {
  nou: {
    label: 'Nou',
    className:
      'bg-slate-100 text-slate-700 hover:bg-slate-100 border-slate-200 dark:bg-slate-950 dark:text-slate-300 dark:border-slate-800',
  },
  activ: {
    label: 'Activ',
    className:
      'bg-blue-100 text-blue-700 hover:bg-blue-100 border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800',
  },
  client: {
    label: 'Client',
    className:
      'bg-green-100 text-green-700 hover:bg-green-100 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800',
  },
  inactiv: {
    label: 'Inactiv',
    className:
      'bg-gray-100 text-gray-700 hover:bg-gray-100 border-gray-200 dark:bg-gray-950 dark:text-gray-300 dark:border-gray-800',
  },
  de_recontactat: {
    label: 'De recontactat',
    className:
      'bg-amber-100 text-amber-700 hover:bg-amber-100 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800',
  },
  refuzat: {
    label: 'Refuzat',
    className:
      'bg-red-100 text-red-700 hover:bg-red-100 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800',
  },
};

export const CustomerStatusBadge = ({ status, className }: CustomerStatusBadgeProps) => {
  const normalizedStatus = status || 'nou';
  const config = statusConfig[normalizedStatus] || statusConfig.nou;

  return (
    <Badge
      variant="outline"
      className={cn('rounded-md whitespace-nowrap', config.className, className)}
    >
      {config.label}
    </Badge>
  );
};

/** @deprecated Use CustomerStatusBadge instead */
export const LeadStatusBadge = CustomerStatusBadge;
