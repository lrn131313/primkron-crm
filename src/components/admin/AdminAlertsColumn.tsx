import {
  AlertCircle,
  Clock,
  CreditCard,
  FileText,
  MessageSquare,
  Receipt,
  UserCheck,
} from 'lucide-react';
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
  /** New support tickets (status='new'). Rendered as a dedicated card —
   *  NOT folded into the AlertCategory union (the Suport inbox is its own
   *  destination, not a dealer-list filter). */
  supportNewCount?: number;
  onSupportClick?: () => void;
}

const SEVERITY_STYLES = {
  critical: 'bg-destructive/10 border-destructive/30 text-destructive',
  warning:
    'bg-amber-50 border-amber-200 text-amber-900 dark:bg-amber-950/20 dark:border-amber-900/50 dark:text-amber-200',
  info: 'bg-blue-50 border-blue-200 text-blue-900 dark:bg-blue-950/20 dark:border-blue-900/50 dark:text-blue-200',
} as const;

export function AdminAlertsColumn({
  counts,
  onCardClick,
  supportNewCount = 0,
  onSupportClick,
}: AdminAlertsColumnProps) {
  const cards: AlertCardData[] = [
    /* Primul, dinadins: e singura alarmă în care am ÎNCASAT bani şi n-am dat
       factura. Termenul de e-Factura curge de la emitere, iar un rând lipsă
       din listă nu sare în ochi nimănui. */
    {
      category: 'invoicesFailed',
      count: counts.invoicesFailed,
      label: (n) => `${n} facturi de abonament neemise`,
      icon: <Receipt aria-hidden="true" className="h-4 w-4" />,
      severity: 'critical',
    },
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
      /* „1 probe” nu se citeşte în română. Restul cardurilor au aceeaşi
         scăpare, de mai demult („1 facturi”, „1 dealeri”) — se repară
         separat, nu în lotul ăsta. */
      label: (n) => `${n} ${n === 1 ? 'probă dată' : 'probe date'} de noi expiră în <7 zile`,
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
    <div className="rounded-md border bg-card p-5">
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

        {/* Support tickets — live dedicated card (its own destination). */}
        {supportNewCount > 0 && (
          <button
            type="button"
            onClick={() => onSupportClick?.()}
            className={`text-left rounded-md border px-3 py-2 text-sm flex items-center gap-2 transition-opacity hover:opacity-80 ${SEVERITY_STYLES.info}`}
          >
            <MessageSquare aria-hidden="true" className="h-4 w-4" />
            <span className="flex-1 font-medium">
              {supportNewCount} {supportNewCount === 1 ? 'mesaj suport nou' : 'mesaje suport noi'}
            </span>
          </button>
        )}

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
      </div>
    </div>
  );
}
