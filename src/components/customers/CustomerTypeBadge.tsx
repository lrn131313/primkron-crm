import { Building2, User } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

type CustomerType = 'individual' | 'business';

interface CustomerTypeBadgeProps {
  type: CustomerType | string;
  className?: string;
  showIcon?: boolean;
  showFullText?: boolean;
}

const typeConfig: Record<
  CustomerType,
  { label: string; fullLabel: string; className: string; icon: typeof User }
> = {
  individual: {
    label: 'PF',
    fullLabel: 'Persoană Fizică',
    className:
      'bg-blue-100 text-blue-700 hover:bg-blue-100 border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800',
    icon: User,
  },
  business: {
    label: 'PJ',
    fullLabel: 'Persoană Juridică',
    className:
      'bg-amber-100 text-amber-700 hover:bg-amber-100 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800',
    icon: Building2,
  },
};

export const CustomerTypeBadge = ({
  type,
  className,
  showIcon = true,
  showFullText = false,
}: CustomerTypeBadgeProps) => {
  const normalizedType = (type || 'individual') as CustomerType;
  const config = typeConfig[normalizedType] || typeConfig.individual;
  const Icon = config.icon;

  return (
    <Badge
      variant="outline"
      className={cn(
        'rounded-md gap-0.5 min-w-[42px] justify-center text-[10px] px-1.5 py-0',
        config.className,
        className
      )}
    >
      {showIcon && <Icon className="h-2.5 w-2.5" />}
      <span className="sm:hidden">{config.label}</span>
      {showFullText ? (
        <span className="hidden sm:inline">{config.fullLabel}</span>
      ) : (
        <span className="hidden sm:inline">{config.label}</span>
      )}
    </Badge>
  );
};
