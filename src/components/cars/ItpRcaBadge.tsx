import { differenceInDays, format, parseISO } from 'date-fns';
import { ro } from 'date-fns/locale';
import { ShieldAlert, ShieldCheck } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

type AlertLevel = 'expired' | 'critical' | 'warning' | 'ok';

interface AlertInfo {
  level: AlertLevel;
  daysLeft: number;
}

function getAlertLevel(expiryDate: string | null): AlertInfo | null {
  if (!expiryDate) return null;
  const days = differenceInDays(parseISO(expiryDate), new Date());
  if (days < 0) return { level: 'expired', daysLeft: days };
  if (days <= 30) return { level: 'critical', daysLeft: days };
  if (days <= 60) return { level: 'warning', daysLeft: days };
  return { level: 'ok', daysLeft: days };
}

const levelConfig: Record<AlertLevel, { className: string; label: string }> = {
  expired: {
    className:
      'bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-400 dark:border-red-800',
    label: 'Expirat',
  },
  critical: {
    className:
      'bg-orange-100 text-orange-700 border-orange-200 dark:bg-orange-950 dark:text-orange-400 dark:border-orange-800',
    label: '< 30 zile',
  },
  warning: {
    className:
      'bg-yellow-100 text-yellow-700 border-yellow-200 dark:bg-yellow-950 dark:text-yellow-400 dark:border-yellow-800',
    label: '< 60 zile',
  },
  ok: {
    className:
      'bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-400 dark:border-green-800',
    label: 'OK',
  },
};

interface ItpRcaBadgeProps {
  type: 'ITP' | 'RCA';
  expiryDate: string | null;
  compact?: boolean;
  className?: string;
}

export function ItpRcaBadge({ type, expiryDate, compact = false, className }: ItpRcaBadgeProps) {
  const alert = getAlertLevel(expiryDate);

  if (!alert) return null;

  const config = levelConfig[alert.level];
  const Icon = alert.level === 'ok' ? ShieldCheck : ShieldAlert;

  const formattedDate = expiryDate
    ? format(parseISO(expiryDate), 'd MMM yyyy', { locale: ro })
    : '';

  const label =
    alert.level === 'expired'
      ? `${type} expirat`
      : alert.level === 'ok'
        ? `${type} OK`
        : `${type} ${alert.daysLeft}z`;

  if (compact) {
    return (
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            <span className="inline-flex">
              <Badge
                variant="outline"
                className={cn(config.className, 'rounded-md text-xs gap-1', className)}
              >
                <Icon className="h-3 w-3" />
                {label}
              </Badge>
            </span>
          </TooltipTrigger>
          <TooltipContent>
            <p>
              {type} expiră: {formattedDate}
            </p>
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    );
  }

  return (
    <Badge variant="outline" className={cn(config.className, 'rounded-md gap-1', className)}>
      <Icon className="h-3.5 w-3.5" />
      <span>
        {type}: {formattedDate}
      </span>
      {alert.level !== 'ok' && (
        <span className="font-bold ml-1">
          ({alert.level === 'expired' ? 'Expirat' : `${alert.daysLeft} zile`})
        </span>
      )}
    </Badge>
  );
}

interface ItpRcaAlertsProps {
  itpExpiryDate: string | null;
  rcaExpiryDate: string | null;
  compact?: boolean;
  className?: string;
}

export function ItpRcaAlerts({
  itpExpiryDate,
  rcaExpiryDate,
  compact = false,
  className,
}: ItpRcaAlertsProps) {
  const hasItp = !!itpExpiryDate;
  const hasRca = !!rcaExpiryDate;

  if (!hasItp && !hasRca) return <span className="text-muted-foreground">—</span>;

  return (
    <div className={cn('flex flex-wrap gap-1', className)}>
      {hasItp && <ItpRcaBadge type="ITP" expiryDate={itpExpiryDate} compact={compact} />}
      {hasRca && <ItpRcaBadge type="RCA" expiryDate={rcaExpiryDate} compact={compact} />}
    </div>
  );
}
