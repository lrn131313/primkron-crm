import {
  AlertCircle,
  Car,
  ClipboardList,
  Clock,
  FileText,
  Phone,
  Shield,
  Zap,
} from 'lucide-react';

interface NextBestActionStripProps {
  leadStatus: string | null | undefined;
  daysSinceContact: number | null;
  gdprConsent: boolean | null | undefined;
  phone: string | null | undefined;
  email: string | null | undefined;
  openTasksCount: number;
  onAction?: (action: 'call' | 'note' | 'mark-contacted' | 'check-docs') => void;
}

type Severity = 'red' | 'amber' | 'blue' | 'green' | 'subtle';

interface ActionConfig {
  severity: Severity;
  icon: React.ReactNode;
  message: string;
  actionLabel?: string;
  actionKey?: 'call' | 'note' | 'mark-contacted' | 'check-docs';
}

const ACTIVE_STATUSES = new Set(['nou', 'contactat', 'activ', 'in_negociere']);

const severityClasses: Record<Severity, { container: string; button: string }> = {
  red: {
    container:
      'bg-red-50 border border-red-200 text-red-800 dark:bg-red-950/30 dark:border-red-800 dark:text-red-300',
    button: 'text-red-800 dark:text-red-300',
  },
  amber: {
    container:
      'bg-amber-50 border border-amber-200 text-amber-800 dark:bg-amber-950/30 dark:border-amber-800 dark:text-amber-300',
    button: 'text-amber-800 dark:text-amber-300',
  },
  blue: {
    container:
      'bg-blue-50 border border-blue-200 text-blue-800 dark:bg-blue-950/30 dark:border-blue-800 dark:text-blue-300',
    button: 'text-blue-800 dark:text-blue-300',
  },
  green: {
    container:
      'bg-green-50 border border-green-200 text-green-800 dark:bg-green-950/30 dark:border-green-800 dark:text-green-300',
    button: 'text-green-800 dark:text-green-300',
  },
  subtle: {
    container: 'bg-muted/40 border border-border text-muted-foreground',
    button: 'text-muted-foreground',
  },
};

function resolveAction(props: NextBestActionStripProps): ActionConfig | null {
  const { leadStatus, daysSinceContact, gdprConsent, phone, email, openTasksCount } = props;

  const status = leadStatus ?? null;
  const isActive = status !== null && ACTIVE_STATUSES.has(status);

  // Rule 1: No GDPR consent
  if (gdprConsent === false || gdprConsent === null || gdprConsent === undefined) {
    return {
      severity: 'amber',
      icon: <Shield className="h-3.5 w-3.5 shrink-0" />,
      message: 'Lipsă acord GDPR — Solicită semnătura',
    };
  }

  // Rule 2: No phone AND no email
  const hasPhone = phone != null && phone.trim() !== '';
  const hasEmail = email != null && email.trim() !== '';
  if (!hasPhone && !hasEmail) {
    return {
      severity: 'red',
      icon: <AlertCircle className="h-3.5 w-3.5 shrink-0" />,
      message: 'Lipsă date de contact — Completează profilul',
    };
  }

  // Rule 3: 14+ days no contact AND status active
  if (daysSinceContact !== null && daysSinceContact > 14 && isActive) {
    return {
      severity: 'red',
      icon: <Phone className="h-3.5 w-3.5 shrink-0" />,
      message: '14+ zile fără contact — Sună acum',
      actionLabel: 'Sună',
      actionKey: 'call',
    };
  }

  // Rule 4: 7+ days no contact AND status active
  if (daysSinceContact !== null && daysSinceContact > 7 && isActive) {
    return {
      severity: 'amber',
      icon: <Clock className="h-3.5 w-3.5 shrink-0" />,
      message: '7 zile fără contact — Trimite follow-up',
      actionLabel: 'Notă rapidă',
      actionKey: 'note',
    };
  }

  // Rule 5: New lead, never contacted
  if (status === 'nou' && daysSinceContact === null) {
    return {
      severity: 'blue',
      icon: <Zap className="h-3.5 w-3.5 shrink-0" />,
      message: 'Lead nou — Contactează în 24h',
      actionLabel: 'Marchează contactat',
      actionKey: 'mark-contacted',
    };
  }

  // Rule 6: Test drive scheduled
  if (status === 'test_drive') {
    return {
      severity: 'green',
      icon: <Car className="h-3.5 w-3.5 shrink-0" />,
      message: 'Test drive programat — Pregătește oferta',
    };
  }

  // Rule 7: Contract ready, no open tasks
  if (status === 'contract_pregatit' && openTasksCount === 0) {
    return {
      severity: 'blue',
      icon: <FileText className="h-3.5 w-3.5 shrink-0" />,
      message: 'Contract pregătit — Verifică actele',
      actionLabel: 'Verifică actele',
      actionKey: 'check-docs',
    };
  }

  // Rule 8: No open tasks AND status active
  if (openTasksCount === 0 && isActive) {
    return {
      severity: 'subtle',
      icon: <ClipboardList className="h-3.5 w-3.5 shrink-0" />,
      message: 'Nicio sarcină activă — Creează un follow-up',
    };
  }

  // Rule 9: Nothing matches
  return null;
}

export const NextBestActionStrip = (props: NextBestActionStripProps) => {
  const config = resolveAction(props);

  if (!config) {
    return null;
  }

  const classes = severityClasses[config.severity];

  return (
    <div className={`flex items-center justify-between gap-2 px-3 py-2 rounded-md mb-4 ${classes.container}`}>
      <div className="flex items-center gap-2 min-w-0">
        {config.icon}
        <span className="text-xs font-medium truncate">{config.message}</span>
      </div>
      {config.actionLabel && config.actionKey && props.onAction && (
        <button
          type="button"
          onClick={() => props.onAction?.(config.actionKey!)}
          className={`text-xs underline underline-offset-2 font-semibold cursor-pointer hover:no-underline shrink-0 ${classes.button}`}
        >
          {config.actionLabel}
        </button>
      )}
    </div>
  );
};
