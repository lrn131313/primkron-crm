import { Badge } from '@/components/ui/badge';
import { type ContractType, getContractTypeInfo } from '@/hooks/useContracts';
import { cn } from '@/lib/utils';

interface ContractTypeBadgeProps {
  type: ContractType;
  className?: string;
  showIcon?: boolean;
}

const typeStyles: Record<ContractType, string> = {
  oferta:
    'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800',
  cvc_cadru:
    'bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800',
  anexa_spec:
    'bg-cyan-100 text-cyan-700 border-cyan-200 dark:bg-cyan-950 dark:text-cyan-300 dark:border-cyan-800',
  gdpr: 'bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-800',
  pvr: 'bg-teal-100 text-teal-700 border-teal-200 dark:bg-teal-950 dark:text-teal-300 dark:border-teal-800',
  cvc_national:
    'bg-indigo-100 text-indigo-700 border-indigo-200 dark:bg-indigo-950 dark:text-indigo-300 dark:border-indigo-800',
  test_drive:
    'bg-purple-100 text-purple-700 border-purple-200 dark:bg-purple-950 dark:text-purple-300 dark:border-purple-800',
};

// Runtime fallback: contract rows created before the 2026-06 type reseed
// (or per-dealer custom slugs) can carry document_type values outside the
// compile-time union — render those neutrally instead of unstyled.
const FALLBACK_TYPE_STYLE = 'bg-muted text-muted-foreground border-border';

export const ContractTypeBadge = ({
  type,
  className,
  showIcon = false,
}: ContractTypeBadgeProps) => {
  const typeInfo = getContractTypeInfo(type);
  const Icon = typeInfo.icon;

  return (
    <Badge
      variant="outline"
      className={cn('rounded-md', typeStyles[type] ?? FALLBACK_TYPE_STYLE, 'gap-1', className)}
    >
      {showIcon && <Icon className="h-3 w-3" />}
      {typeInfo.label}
    </Badge>
  );
};
