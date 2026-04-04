import { Badge } from '@/components/ui/badge';
import { type ContractStatus, getContractStatusInfo } from '@/hooks/useContracts';
import { cn } from '@/lib/utils';

interface ContractStatusBadgeProps {
  status: ContractStatus;
  className?: string;
}

const statusStyles: Record<string, string> = {
  draft:
    'bg-gray-100 text-gray-700 border-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-700',
  generated:
    'bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800',
  trimis:
    'bg-cyan-100 text-cyan-700 border-cyan-200 dark:bg-cyan-950 dark:text-cyan-300 dark:border-cyan-800',
  signed:
    'bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800',
  cancelled:
    'bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800',
  reziliat:
    'bg-orange-100 text-orange-700 border-orange-200 dark:bg-orange-950 dark:text-orange-300 dark:border-orange-800',
};

export const ContractStatusBadge = ({ status, className }: ContractStatusBadgeProps) => {
  const statusInfo = getContractStatusInfo(status);

  return (
    <Badge
      variant="outline"
      className={cn('rounded-md', statusStyles[status] || statusStyles.draft, className)}
    >
      {statusInfo.label}
    </Badge>
  );
};
