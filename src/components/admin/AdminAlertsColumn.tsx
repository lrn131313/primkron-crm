import { AlertCircle, Clock, CreditCard, FileText, MessageSquare, UserCheck } from 'lucide-react';
import type { AlertCategory } from '@/hooks/useAdminAlerts';

interface AlertCardData {
  category: AlertCategory;
  count: number;
  label: (n: number) => string;
  icon: React.ReactNode;
  severity: 'critical' | 'warning' | 'info';
}

interface AdminAlertsColumnProps {
  counts: Record<AlertCategory, number>;
  onCardClick?: (category: AlertCategory) => void;
}

const SEVERITY_STYLES = {
  critical: 'bg-destructive/10 border-destructive/30 text-destructive',
  warning:
    'bg-amber-50 border-amber-200 text-amber-900 dark:bg-amber-950/20 dark:border-amber-900/50 dark:text-amber-200',
  info: 'bg-blue-50 border-blue-200 text-blue-900 dark:bg-blue-950/20 dark:border-blue-900/50 dark:text-blue-200',
} as const;

export function AdminAlertsColumn({ counts, onCardClick }: AdminAlertsColumnProps) {
  const cards: AlertCardData[] = [
    {
      category: 'emailsBounced',
      count: counts.emailsBounced,
      label: (n) => `${n} emails respinse`,
      icon: <AlertCircle aria-hidden="true" className="h-4 w-4" />,
      severity: 'critical',
    },
    {
      category: 'trialExpiringSoon',
      count: counts.trialExpiringSoon,
      label: (n) => `${n} trial expiră în <7 zile`,
      icon: <Clock aria-hidden="true" className="h-4 w-4" />,
      severity: 'warning',
    },
    {
      category: 'pendingApproval',
      count: counts.pendingApproval,
      label: (n) => `${n} dealeri în așteptare`,
      icon: <UserCheck aria-hidden="true" className="h-4 w-4" />,
      severity: 'info',
    },
    {
      category: 'templatesPending',
      count: counts.templatesPending,
      label: (n) => `${n} template-uri de procesat`,
      icon: <FileText aria-hidden="true" className="h-4 w-4" />,
      severity: 'info',
    },
  ];

  return (
    <div className="rounded-md border bg-card p-3">
      <div className="text-sm font-semibold mb-3 flex items-center gap-2">
        <span aria-hidden="true">⚠</span> Atenție · acum
      </div>
      <div className="flex flex-col gap-2">
        {cards
          .filter((c) => c.count > 0)
          .map((c) => (
            <button
              key={c.category}
              type="button"
              onClick={() => onCardClick?.(c.category)}
              className={`text-left rounded-md border px-3 py-2 text-sm flex items-center gap-2 transition-opacity hover:opacity-80 ${SEVERITY_STYLES[c.severity]}`}
            >
              {c.icon}
              <span className="flex-1 font-medium">{c.label(c.count)}</span>
            </button>
          ))}

        {/* Reserved: Plăți eșuate (Stripe) */}
        <div className="rounded-md border border-dashed bg-muted/30 px-3 py-2 text-sm flex items-center justify-between opacity-60">
          <div className="flex items-center gap-2">
            <CreditCard aria-hidden="true" className="h-4 w-4" />
            <span>Plăți eșuate</span>
          </div>
          <span className="text-[10px] uppercase tracking-wide bg-muted px-2 py-0.5 rounded">
            Soon
          </span>
        </div>

        {/* Reserved: Mesaje suport */}
        <div className="rounded-md border border-dashed bg-muted/30 px-3 py-2 text-sm flex items-center justify-between opacity-60">
          <div className="flex items-center gap-2">
            <MessageSquare aria-hidden="true" className="h-4 w-4" />
            <span>Mesaje suport noi</span>
          </div>
          <span className="text-[10px] uppercase tracking-wide bg-muted px-2 py-0.5 rounded">
            Phase 2
          </span>
        </div>
      </div>
    </div>
  );
}
