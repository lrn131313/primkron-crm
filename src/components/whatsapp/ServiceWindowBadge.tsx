import { Clock, Lock } from 'lucide-react';
import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';
import { evaluateServiceWindow, formatRemaining } from '@/lib/whatsapp/serviceWindow';

interface ServiceWindowBadgeProps {
  windowExpiresAt: string | null;
  className?: string;
}

/**
 * Shows the Meta 24h customer-service window state.
 * Updates every 30s while the window is open.
 */
export const ServiceWindowBadge = ({ windowExpiresAt, className }: ServiceWindowBadgeProps) => {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    if (!windowExpiresAt) return;
    const id = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(id);
  }, [windowExpiresAt]);

  const state = evaluateServiceWindow(windowExpiresAt, now);

  if (state.open) {
    return (
      <span
        className={cn(
          'inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-400',
          className
        )}
      >
        <Clock className="h-3 w-3" />
        Răspuns liber {formatRemaining(state.remainingMs)}
      </span>
    );
  }

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground',
        className
      )}
    >
      <Lock className="h-3 w-3" />
      Doar template
    </span>
  );
};
