import type { LucideIcon } from 'lucide-react';
import {
  AlertTriangle,
  BarChart3,
  CalendarClock,
  CheckCircle,
  ClipboardList,
  Clock,
  CreditCard,
  Lock,
  Phone,
  Receipt,
  Target,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { useCurrencyFormat } from '@/contexts/CurrencyContext';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function formatDays(days: number | null): string {
  if (days === null) return '—';
  if (days === 0) return 'Azi';
  return `${days} zile`;
}

function formatPercent(value: number | undefined): string {
  if (value === undefined) return '—';
  return `${Math.round(value)}%`;
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface KpiCardConfig {
  label: string;
  value: string;
  icon: LucideIcon;
  iconBg: string;
  iconColor: string;
}

export interface CustomerDetailKPIsProps {
  activeTab: string;
  // Default KPI data
  daysSinceContact: number | null;
  openTasksCount: number;
  activeDealsCount: number;
  totalUnpaid: number;
  // Sales KPI data
  pipelineValue?: number;
  wonDealsCount?: number;
  conversionRate?: number;
  // Tasks KPI data
  inProgressCount?: number;
  completedCount?: number;
  overdueCount?: number;
  // Facturi KPI data
  /** LEI — doar documente fiscale, monedele deja convertite. */
  totalFacturatRon?: number;
  /** Facturi în euro lăsate în afara totalului fiindcă n-aveau curs. */
  facturiFaraCurs?: number;
  /** EURO — rulajul plăților. */
  totalIncasat?: number;
  anafPending?: number;
  // Test Drive KPI data
  scheduledTdCount?: number;
  completedTdCount?: number;
  interestRate?: number;
  cancelledTdCount?: number;
  // Rezervări KPI data
  activeResCount?: number;
  expiringTodayCount?: number;
  depositResCount?: number;
  totalDepositValue?: number;
}

// ---------------------------------------------------------------------------
// Color presets
// ---------------------------------------------------------------------------

const colors = {
  blue: {
    bg: 'bg-blue-100 dark:bg-blue-950',
    text: 'text-blue-600',
  },
  rose: {
    bg: 'bg-rose-100 dark:bg-rose-950',
    text: 'text-rose-600',
  },
  emerald: {
    bg: 'bg-emerald-100 dark:bg-emerald-950',
    text: 'text-emerald-600',
  },
  amber: {
    bg: 'bg-amber-100 dark:bg-amber-950',
    text: 'text-amber-600',
  },
  green: {
    bg: 'bg-green-100 dark:bg-green-950',
    text: 'text-green-600',
  },
  purple: {
    bg: 'bg-purple-100 dark:bg-purple-950',
    text: 'text-purple-600',
  },
  red: {
    bg: 'bg-red-100 dark:bg-red-950',
    text: 'text-red-600',
  },
} as const;

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function CustomerDetailKPIs(props: CustomerDetailKPIsProps) {
  const fmt = useCurrencyFormat();
  const {
    activeTab,
    daysSinceContact,
    openTasksCount,
    activeDealsCount,
    totalUnpaid,
    pipelineValue,
    wonDealsCount,
    conversionRate,
    inProgressCount,
    completedCount,
    overdueCount,
    totalFacturatRon,
    facturiFaraCurs,
    totalIncasat,
    anafPending,
    scheduledTdCount,
    completedTdCount,
    interestRate,
    cancelledTdCount,
    activeResCount,
    expiringTodayCount,
    depositResCount,
    totalDepositValue,
  } = props;

  const configs: Record<string, KpiCardConfig[]> = {
    default: [
      {
        label: 'Ultimul Contact',
        value: formatDays(daysSinceContact),
        icon: Phone,
        iconBg: colors.blue.bg,
        iconColor: colors.blue.text,
      },
      {
        label: 'Sarcini Deschise',
        value: String(openTasksCount),
        icon: ClipboardList,
        iconBg: colors.rose.bg,
        iconColor: colors.rose.text,
      },
      {
        label: 'Deal-uri Active',
        value: String(activeDealsCount),
        icon: TrendingUp,
        iconBg: colors.emerald.bg,
        iconColor: colors.emerald.text,
      },
      {
        label: 'Restant',
        // sales.remaining_amount — vânzările sunt în euro
        value: fmt(totalUnpaid, 'EUR'),
        icon: CreditCard,
        iconBg: colors.amber.bg,
        iconColor: colors.amber.text,
      },
    ],
    vanzari: [
      {
        label: 'Pipeline activ €',
        // sumă de sales.sale_price pe deal-urile active — euro
        value: fmt(pipelineValue, 'EUR'),
        icon: TrendingUp,
        iconBg: colors.blue.bg,
        iconColor: colors.blue.text,
      },
      {
        label: 'Deal-uri active',
        value: String(activeDealsCount),
        icon: Target,
        iconBg: colors.emerald.bg,
        iconColor: colors.emerald.text,
      },
      {
        label: 'Câștigate',
        value: String(wonDealsCount ?? 0),
        icon: CheckCircle,
        iconBg: colors.green.bg,
        iconColor: colors.green.text,
      },
      {
        label: 'Conversie %',
        value: formatPercent(conversionRate),
        icon: BarChart3,
        iconBg: colors.purple.bg,
        iconColor: colors.purple.text,
      },
    ],
    sarcini: [
      {
        label: 'Deschise',
        value: String(openTasksCount),
        icon: Clock,
        iconBg: colors.blue.bg,
        iconColor: colors.blue.text,
      },
      {
        label: 'În progres',
        value: String(inProgressCount ?? 0),
        icon: TrendingUp,
        iconBg: colors.amber.bg,
        iconColor: colors.amber.text,
      },
      {
        label: 'Finalizate',
        value: String(completedCount ?? 0),
        icon: CheckCircle,
        iconBg: colors.green.bg,
        iconColor: colors.green.text,
      },
      {
        label: 'Expirate',
        value: String(overdueCount ?? 0),
        icon: AlertTriangle,
        iconBg: colors.red.bg,
        iconColor: colors.red.text,
      },
    ],
    facturi: [
      {
        // Când o factură în euro n-are curs, totalul e incomplet — și o spune,
        // în loc să treacă lipsa drept zero.
        label: facturiFaraCurs ? `Total facturat (${facturiFaraCurs} fără curs)` : 'Total facturat',
        // Deja în LEI: `sumaFacturilorRon` a exclus proformele și a convertit euro.
        value: fmt(totalFacturatRon, 'RON'),
        icon: Receipt,
        iconBg: colors.blue.bg,
        iconColor: colors.blue.text,
      },
      {
        label: 'Încasat',
        // sales.total_paid — rulajul din sale_payments (EURO). Cardul aduna
        // înainte facturile cu `anaf_status='accepted'`, adică o stare de
        // transmitere la ANAF, care nu spune nimic despre plată.
        value: fmt(totalIncasat, 'EUR'),
        icon: CheckCircle,
        iconBg: colors.green.bg,
        iconColor: colors.green.text,
      },
      {
        label: 'Restant',
        // `sales.remaining_amount` (EURO) — exact numărul arătat și pe fila
        // „Prezentare". Un singur concept, un singur număr, în ambele locuri.
        //
        // Nu „facturat − încasat": facturatul e în LEI (convertit din facturi),
        // încasatul în EURO (rulaj din sale_payments). Scăderea directă ar fi
        // adunat două unități, exact greșeala pe care o repară commit-ul ăsta.
        value: fmt(totalUnpaid, 'EUR'),
        icon: AlertTriangle,
        iconBg: colors.red.bg,
        iconColor: colors.red.text,
      },
      {
        label: 'ANAF în așteptare',
        value: String(anafPending ?? 0),
        icon: Clock,
        iconBg: colors.amber.bg,
        iconColor: colors.amber.text,
      },
    ],
    'test-drive': [
      {
        label: 'Programate',
        value: String(scheduledTdCount ?? 0),
        icon: CalendarClock,
        iconBg: colors.blue.bg,
        iconColor: colors.blue.text,
      },
      {
        label: 'Finalizate',
        value: String(completedTdCount ?? 0),
        icon: CheckCircle,
        iconBg: colors.green.bg,
        iconColor: colors.green.text,
      },
      {
        label: 'Rata interes',
        value: formatPercent(interestRate),
        icon: TrendingUp,
        iconBg: colors.purple.bg,
        iconColor: colors.purple.text,
      },
      {
        label: 'Anulate',
        value: String(cancelledTdCount ?? 0),
        icon: XCircle,
        iconBg: colors.red.bg,
        iconColor: colors.red.text,
      },
    ],
    rezervari: [
      {
        label: 'Active',
        value: String(activeResCount ?? 0),
        icon: Lock,
        iconBg: colors.blue.bg,
        iconColor: colors.blue.text,
      },
      {
        label: 'Expiră azi',
        value: String(expiringTodayCount ?? 0),
        icon: Clock,
        iconBg: colors.amber.bg,
        iconColor: colors.amber.text,
      },
      {
        label: 'Cu avans',
        value: String(depositResCount ?? 0),
        icon: CreditCard,
        iconBg: colors.green.bg,
        iconColor: colors.green.text,
      },
      {
        label: 'Total avans',
        // car_reservations.deposit_amount — avans din prețul de vânzare (euro)
        value: fmt(totalDepositValue, 'EUR'),
        icon: Receipt,
        iconBg: colors.emerald.bg,
        iconColor: colors.emerald.text,
      },
    ],
  };

  const kpis = configs[activeTab] ?? configs.default;

  return (
    <div className="grid gap-3 grid-cols-2 sm:grid-cols-4 px-4 pt-5 mb-5">
      {kpis.map((kpi) => {
        const Icon = kpi.icon;
        return (
          <Card key={kpi.label}>
            <CardContent className="pt-4 pb-4 px-4">
              <div className="flex items-center gap-3">
                <div className={`rounded-md p-2 ${kpi.iconBg}`}>
                  <Icon className={`h-5 w-5 ${kpi.iconColor}`} />
                </div>
                <div>
                  <p className="text-base font-bold leading-tight tabular-nums">{kpi.value}</p>
                  <p className="text-xs text-muted-foreground leading-tight">{kpi.label}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
