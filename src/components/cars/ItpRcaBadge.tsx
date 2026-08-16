import { format, isValid, parseISO } from 'date-fns';
import { ro } from 'date-fns/locale';
import { ShieldAlert, ShieldCheck } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { stareaDocumentului } from '@/lib/documenteMasinii/expirare';
import { cn } from '@/lib/utils';

type AlertLevel = 'expired' | 'critical' | 'ok';

interface AlertInfo {
  level: AlertLevel;
  daysLeft: number;
}

/**
 * Eticheta nu-și mai numără singură zilele.
 *
 * Socotea cu `differenceInCalendarDays(data, new Date())` — deci pe fusul
 * laptopului, nu pe cel al României — și avea trei benzi: roșu sub 30 de zile,
 * GALBEN între 30 și 60, verde peste. Nicăieri altundeva nu exista banda de
 * 60, așa că aceeași mașină era „atenție" aici și „în regulă" pe celelalte
 * ecrane. Rămâne un singur prag: 30 de zile, ținut în `ZILE_PRAG_ALERTA`.
 */
function getAlertLevel(expiryDate: string | null): AlertInfo | null {
  const stare = stareaDocumentului(expiryDate);
  if (!stare) return null;
  if (stare.stare === 'expirat') return { level: 'expired', daysLeft: stare.zileRamase };
  if (stare.stare === 'expira_curand') return { level: 'critical', daysLeft: stare.zileRamase };
  return { level: 'ok', daysLeft: stare.zileRamase };
}

const levelConfig: Record<AlertLevel, { className: string }> = {
  expired: {
    className:
      'bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-400 dark:border-red-800',
  },
  critical: {
    className:
      'bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-400 dark:border-red-800',
  },
  ok: {
    className:
      'bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-400 dark:border-green-800',
  },
};

const textColorClass: Record<AlertLevel, string> = {
  expired: 'text-red-600 dark:text-red-400',
  critical: 'text-red-600 dark:text-red-400',
  ok: 'text-green-600 dark:text-green-400',
};

function formatDate(expiryDate: string | null): string {
  if (!expiryDate) return '';
  const parsed = parseISO(expiryDate);
  if (!isValid(parsed)) return '';
  return format(parsed, 'd MMM yyyy', { locale: ro });
}

function tooltipText(type: string, alert: AlertInfo, formattedDate: string): string {
  if (alert.level === 'expired') return `${type} a expirat la ${formattedDate}`;
  if (alert.level === 'ok') return `${type} valid până la ${formattedDate}`;
  return `${type} expiră la ${formattedDate} (${alert.daysLeft} zile)`;
}

interface ItpRcaBadgeProps {
  type: 'ITP' | 'RCA';
  expiryDate: string | null;
  compact?: boolean;
  inline?: boolean;
  hideOk?: boolean;
  className?: string;
}

/**
 * Renders ITP/RCA status in 3 modes:
 * - default: full badge with icon + date
 * - compact: badge with icon + short label (for mobile cards)
 * - inline: minimal colored text "ITP Xz" / "ITP exp." (for table cells)
 */
export function ItpRcaBadge({
  type,
  expiryDate,
  compact = false,
  inline = false,
  hideOk = false,
  className,
}: ItpRcaBadgeProps) {
  const alert = getAlertLevel(expiryDate);

  if (!alert) return null;
  if (hideOk && alert.level === 'ok') return null;

  const config = levelConfig[alert.level];
  const Icon = alert.level === 'ok' ? ShieldCheck : ShieldAlert;
  const formattedDate = formatDate(expiryDate);

  const shortLabel =
    alert.level === 'expired'
      ? `${type} exp.`
      : alert.level === 'ok'
        ? null // handled by ItpRcaAlerts checkmark
        : `${type} ${alert.daysLeft}z`;

  // Inline mode: minimal colored text for table cells
  if (inline) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <span
            className={cn(
              'inline-flex items-center gap-1 text-xs font-medium leading-tight cursor-default',
              textColorClass[alert.level],
              className
            )}
          >
            {shortLabel}
            <span className="sr-only">{tooltipText(type, alert, formattedDate)}</span>
          </span>
        </TooltipTrigger>
        <TooltipContent>
          <p className="text-xs">{tooltipText(type, alert, formattedDate)}</p>
        </TooltipContent>
      </Tooltip>
    );
  }

  const label =
    alert.level === 'expired'
      ? `${type} expirat`
      : alert.level === 'ok'
        ? `${type} OK`
        : `${type} ${alert.daysLeft}z`;

  // Compact mode: badge with icon + short text (mobile cards)
  if (compact) {
    return (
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
          <p>{tooltipText(type, alert, formattedDate)}</p>
        </TooltipContent>
      </Tooltip>
    );
  }

  // Default mode: full badge with date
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
  inline?: boolean;
  hideOk?: boolean;
  className?: string;
}

export function ItpRcaAlerts({
  itpExpiryDate,
  rcaExpiryDate,
  compact = false,
  inline = false,
  hideOk = false,
  className,
}: ItpRcaAlertsProps) {
  const hasItp = !!itpExpiryDate && !!itpExpiryDate.trim();
  const hasRca = !!rcaExpiryDate && !!rcaExpiryDate.trim();

  if (!hasItp && !hasRca) return <span className="text-muted-foreground">—</span>;

  // For inline mode: check if both are OK → show checkmarks
  if (inline && hideOk) {
    const itpAlert = getAlertLevel(itpExpiryDate);
    const rcaAlert = getAlertLevel(rcaExpiryDate);
    const itpOk = !itpAlert || itpAlert.level === 'ok';
    const rcaOk = !rcaAlert || rcaAlert.level === 'ok';

    if (itpOk && rcaOk) {
      return (
        <Tooltip>
          <TooltipTrigger asChild>
            <span className="inline-flex items-center gap-1 text-xs font-medium text-green-600 dark:text-green-400 cursor-default leading-tight">
              {hasItp && <span>ITP OK</span>}
              {hasItp && hasRca && <span className="text-muted-foreground">/</span>}
              {hasRca && <span>RCA OK</span>}
              <span className="sr-only">ITP și RCA valide</span>
            </span>
          </TooltipTrigger>
          <TooltipContent>
            <p className="text-xs">
              ITP valid{itpAlert ? ` (${itpAlert.daysLeft}z)` : ''} · RCA valid
              {rcaAlert ? ` (${rcaAlert.daysLeft}z)` : ''}
            </p>
          </TooltipContent>
        </Tooltip>
      );
    }
  }

  const itpBadge = hasItp ? (
    <ItpRcaBadge
      type="ITP"
      expiryDate={itpExpiryDate}
      compact={compact}
      inline={inline}
      hideOk={hideOk}
    />
  ) : null;
  const rcaBadge = hasRca ? (
    <ItpRcaBadge
      type="RCA"
      expiryDate={rcaExpiryDate}
      compact={compact}
      inline={inline}
      hideOk={hideOk}
    />
  ) : null;

  if (inline) {
    return (
      <span className={cn('inline-flex items-center gap-1 text-[11px]', className)}>
        {itpBadge}
        {itpBadge && rcaBadge && <span className="text-muted-foreground">/</span>}
        {rcaBadge}
      </span>
    );
  }

  return (
    <div className={cn('flex flex-wrap gap-1', className)}>
      {itpBadge}
      {rcaBadge}
    </div>
  );
}
