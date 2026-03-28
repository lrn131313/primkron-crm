import type { LucideIcon } from 'lucide-react';
import {
  AlertTriangle,
  BarChart3,
  CalendarClock,
  Car,
  CheckCircle,
  Clock,
  ClipboardList,
  CreditCard,
  Lock,
  Phone,
  Receipt,
  ShoppingCart,
  Target,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function formatCurrency(value: number | undefined): string {
  if (value === undefined) return '—';
  return new Intl.NumberFormat('ro-RO', {
    style: 'currency',
    currency: 'RON',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value);
}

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
  onClick?: () => void;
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
  totalInvoiced?: number;
  totalPaid?: number;
  totalOutstanding?: number;
  anafPending?: number;
  // Mașini KPI data
  interestCarsCount?: number;
  activeReservationsCount?: number;
  purchasedCarsCount?: number;
  purchasedCarsValue?: number;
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
  // Callbacks
  changeTab: (tab: string) => void;
  filterSales?: (filter: string) => void;
  filterTasks?: (filter: string) => void;
  filterInvoices?: (filter: string) => void;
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
    totalInvoiced,
    totalPaid,
    totalOutstanding,
    anafPending,
    changeTab,
    filterSales,
    filterTasks,
    filterInvoices,
    interestCarsCount,
    activeReservationsCount,
    purchasedCarsCount,
    purchasedCarsValue,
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
        onClick: () => changeTab('communication'),
      },
      {
        label: 'Sarcini Deschise',
        value: String(openTasksCount),
        icon: ClipboardList,
        iconBg: colors.rose.bg,
        iconColor: colors.rose.text,
        onClick: () => changeTab('tasks'),
      },
      {
        label: 'Deal-uri Active',
        value: String(activeDealsCount),
        icon: TrendingUp,
        iconBg: colors.emerald.bg,
        iconColor: colors.emerald.text,
        onClick: () => changeTab('sales'),
      },
      {
        label: 'Restant',
        value: formatCurrency(totalUnpaid),
        icon: CreditCard,
        iconBg: colors.amber.bg,
        iconColor: colors.amber.text,
        onClick: () => changeTab('facturi'),
      },
    ],
    sales: [
      {
        label: 'Pipeline activ €',
        value: formatCurrency(pipelineValue),
        icon: TrendingUp,
        iconBg: colors.blue.bg,
        iconColor: colors.blue.text,
        onClick: filterSales ? () => filterSales('active') : undefined,
      },
      {
        label: 'Deal-uri active',
        value: String(activeDealsCount),
        icon: Target,
        iconBg: colors.emerald.bg,
        iconColor: colors.emerald.text,
        onClick: filterSales ? () => filterSales('active') : undefined,
      },
      {
        label: 'Câștigate',
        value: String(wonDealsCount ?? 0),
        icon: CheckCircle,
        iconBg: colors.green.bg,
        iconColor: colors.green.text,
        onClick: filterSales ? () => filterSales('won') : undefined,
      },
      {
        label: 'Conversie %',
        value: formatPercent(conversionRate),
        icon: BarChart3,
        iconBg: colors.purple.bg,
        iconColor: colors.purple.text,
      },
    ],
    tasks: [
      {
        label: 'Deschise',
        value: String(openTasksCount),
        icon: Clock,
        iconBg: colors.blue.bg,
        iconColor: colors.blue.text,
        onClick: filterTasks ? () => filterTasks('open') : undefined,
      },
      {
        label: 'În progres',
        value: String(inProgressCount ?? 0),
        icon: TrendingUp,
        iconBg: colors.amber.bg,
        iconColor: colors.amber.text,
        onClick: filterTasks ? () => filterTasks('in_progress') : undefined,
      },
      {
        label: 'Finalizate',
        value: String(completedCount ?? 0),
        icon: CheckCircle,
        iconBg: colors.green.bg,
        iconColor: colors.green.text,
        onClick: filterTasks ? () => filterTasks('completed') : undefined,
      },
      {
        label: 'Expirate',
        value: String(overdueCount ?? 0),
        icon: AlertTriangle,
        iconBg: colors.red.bg,
        iconColor: colors.red.text,
        onClick: filterTasks ? () => filterTasks('overdue') : undefined,
      },
    ],
    facturi: [
      {
        label: 'Total facturat',
        value: formatCurrency(totalInvoiced),
        icon: Receipt,
        iconBg: colors.blue.bg,
        iconColor: colors.blue.text,
      },
      {
        label: 'Plătit',
        value: formatCurrency(totalPaid),
        icon: CheckCircle,
        iconBg: colors.green.bg,
        iconColor: colors.green.text,
        onClick: filterInvoices ? () => filterInvoices('paid') : undefined,
      },
      {
        label: 'Restant',
        value: formatCurrency(totalOutstanding),
        icon: AlertTriangle,
        iconBg: colors.red.bg,
        iconColor: colors.red.text,
        onClick: filterInvoices ? () => filterInvoices('unpaid') : undefined,
      },
      {
        label: 'ANAF pending',
        value: String(anafPending ?? 0),
        icon: Clock,
        iconBg: colors.amber.bg,
        iconColor: colors.amber.text,
        onClick: filterInvoices ? () => filterInvoices('anaf_pending') : undefined,
      },
    ],
    masini: [
      {
        label: 'Mașini de interes',
        value: String(interestCarsCount ?? 0),
        icon: Car,
        iconBg: colors.blue.bg,
        iconColor: colors.blue.text,
      },
      {
        label: 'Rezervări active',
        value: String(activeReservationsCount ?? 0),
        icon: Lock,
        iconBg: colors.amber.bg,
        iconColor: colors.amber.text,
        onClick: () => changeTab('reserved'),
      },
      {
        label: 'Achiziționate',
        value: String(purchasedCarsCount ?? 0),
        icon: ShoppingCart,
        iconBg: colors.green.bg,
        iconColor: colors.green.text,
      },
      {
        label: 'Valoare totală',
        value: formatCurrency(purchasedCarsValue),
        icon: CreditCard,
        iconBg: colors.emerald.bg,
        iconColor: colors.emerald.text,
      },
    ],
    testdrives: [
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
    reserved: [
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
        value: formatCurrency(totalDepositValue),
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
        const isClickable = !!kpi.onClick;
        return (
          <Card
            key={kpi.label}
            className={
              isClickable ? 'cursor-pointer hover:shadow-md transition-shadow' : 'transition-shadow'
            }
            onClick={kpi.onClick}
          >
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
