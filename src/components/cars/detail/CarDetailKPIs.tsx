import type { LucideIcon } from 'lucide-react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle,
  ClipboardList,
  Clock,
  CreditCard,
  DollarSign,
  Gauge,
  Lock,
  TrendingUp,
  Wrench,
  XCircle,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { useCurrency, useCurrencyFormat } from '@/contexts/CurrencyContext';
import { castigEstimatMasina } from '@/lib/cars/castigEstimat';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function formatPercent(value: number | null | undefined): string {
  if (value == null) return '—';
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

export interface CarDetailKPIsProps {
  activeTab: string;
  car: {
    list_price?: number | null;
    /** Prețul de achiziție, în LEI. Fără el nu se poate spune ce se câștigă. */
    price_ron?: number | null;
    total_cost?: number | null;
    mileage?: number | null;
    created_at?: string | null;
    invoice_date?: string | null;
  };
  changeTab: (tab: string) => void;
  // Reservation KPIs
  activeResCount?: number;
  expiringTodayCount?: number;
  depositResCount?: number;
  totalDepositValue?: number;
  // Test Drive KPIs
  scheduledTdCount?: number;
  completedTdCount?: number;
  interestRate?: number;
  cancelledTdCount?: number;
  // Task KPIs
  openTasksCount?: number;
  overdueTasksCount?: number;
  completedTasksCount?: number;
  // Service KPIs
  activeServiceCount?: number;
  completedServiceCount?: number;
  totalServiceCost?: number;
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

export function CarDetailKPIs(props: CarDetailKPIsProps) {
  const fmt = useCurrencyFormat();
  const { exchangeRate } = useCurrency();
  const {
    activeTab,
    car,
    changeTab,
    activeResCount,
    expiringTodayCount,
    depositResCount,
    totalDepositValue,
    scheduledTdCount,
    completedTdCount,
    interestRate,
    cancelledTdCount,
    openTasksCount,
    overdueTasksCount,
    completedTasksCount,
    activeServiceCount,
    completedServiceCount,
    totalServiceCost,
  } = props;

  // Return null for tabs that don't need KPIs

  // Computed values
  const hasListPrice = car.list_price != null && car.list_price > 0;
  const hasTotalCost = car.total_cost != null && car.total_cost > 0;

  // Aceeași întrebare ca pe fila financiară — „cât ar rămâne dacă s-ar vinde azi
  // la prețul cerut" — deci același calcul, din `lib/cars/castigEstimat`. Era
  // scris de mână și aici, cu două `!` care ascundeau nullul în loc să-l
  // trateze; două copii ale unei formule de bani se despart în timp, iar
  // diferența n-o vede `tsc`.
  //
  // O schimbare de comportament, intenționată: dacă mașina n-are preț de
  // ACHIZIȚIE dar are cheltuieli, vechea formulă afișa un „profit". Nu se poate
  // ști cât câștigi dacă nu știi cât ai dat — acum scrie „—".
  const castig = castigEstimatMasina({
    listPriceEur: car.list_price,
    priceRon: car.price_ron,
    totalCostRon: car.total_cost,
    curs: exchangeRate,
    dataCursului: null,
  });
  const potentialProfit = castig.fel === 'estimare' ? castig.castigRon : null;
  const profitMargin =
    potentialProfit != null && car.total_cost != null && car.total_cost > 0
      ? (potentialProfit / car.total_cost) * 100
      : null;

  const daysInInventory = (() => {
    if (!car.invoice_date) return null;
    return Math.ceil(Math.abs(Date.now() - new Date(car.invoice_date).getTime()) / 86400000);
  })();

  const daysColor =
    daysInInventory == null
      ? colors.amber
      : daysInInventory <= 30
        ? colors.green
        : daysInInventory <= 60
          ? colors.amber
          : colors.red;

  const profitColor =
    potentialProfit == null ? colors.amber : potentialProfit >= 0 ? colors.green : colors.red;

  const configs: Record<string, KpiCardConfig[]> = {
    info: [
      {
        label: 'Preț Vânzare',
        value: hasListPrice ? fmt(car.list_price, 'EUR') : '—',
        icon: DollarSign,
        iconBg: colors.blue.bg,
        iconColor: colors.blue.text,
        onClick: () => changeTab('financiar'),
      },
      {
        label: 'Cost Total',
        value: hasTotalCost ? fmt(car.total_cost, 'RON') : '—',
        icon: CreditCard,
        iconBg: colors.rose.bg,
        iconColor: colors.rose.text,
        onClick: () => changeTab('financiar'),
      },
      {
        label: 'Marjă %',
        value: formatPercent(profitMargin),
        icon: TrendingUp,
        iconBg: profitColor.bg,
        iconColor: profitColor.text,
        onClick: () => changeTab('financiar'),
      },
      {
        label: 'Zile în Stoc',
        value: daysInInventory != null ? String(daysInInventory) : '—',
        icon: Clock,
        iconBg: daysColor.bg,
        iconColor: daysColor.text,
      },
    ],
    financiar: [
      {
        label: 'Cost Total',
        value: hasTotalCost ? fmt(car.total_cost, 'RON') : '—',
        icon: CreditCard,
        iconBg: colors.blue.bg,
        iconColor: colors.blue.text,
      },
      {
        label: 'Preț Vânzare',
        value: hasListPrice ? fmt(car.list_price, 'EUR') : '—',
        icon: DollarSign,
        iconBg: colors.emerald.bg,
        iconColor: colors.emerald.text,
      },
      {
        // `potentialProfit` e deja în lei: listPriceRon (EUR × curs) − total_cost (RON).
        label: 'Profit Potențial',
        value: potentialProfit != null ? fmt(potentialProfit, 'RON') : '—',
        icon: TrendingUp,
        iconBg: profitColor.bg,
        iconColor: profitColor.text,
      },
      {
        label: 'Zile în Stoc',
        value: daysInInventory != null ? String(daysInInventory) : '—',
        icon: Clock,
        iconBg: daysColor.bg,
        iconColor: daysColor.text,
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
        value: fmt(totalDepositValue, 'RON'),
        icon: DollarSign,
        iconBg: colors.emerald.bg,
        iconColor: colors.emerald.text,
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
    sarcini: [
      {
        label: 'Deschise',
        value: String(openTasksCount ?? 0),
        icon: ClipboardList,
        iconBg: colors.blue.bg,
        iconColor: colors.blue.text,
      },
      {
        label: 'Restante',
        value: String(overdueTasksCount ?? 0),
        icon: AlertTriangle,
        iconBg: colors.red.bg,
        iconColor: colors.red.text,
      },
      {
        label: 'Finalizate',
        value: String(completedTasksCount ?? 0),
        icon: CheckCircle,
        iconBg: colors.green.bg,
        iconColor: colors.green.text,
      },
      {
        label: 'Zile în Stoc',
        value: daysInInventory != null ? String(daysInInventory) : '—',
        icon: Clock,
        iconBg: daysColor.bg,
        iconColor: daysColor.text,
      },
    ],
    service: [
      {
        label: 'Active',
        value: String(activeServiceCount ?? 0),
        icon: Wrench,
        iconBg: colors.blue.bg,
        iconColor: colors.blue.text,
      },
      {
        label: 'Finalizate',
        value: String(completedServiceCount ?? 0),
        icon: CheckCircle,
        iconBg: colors.green.bg,
        iconColor: colors.green.text,
      },
      {
        label: 'Cost Service',
        value: fmt(totalServiceCost, 'RON'),
        icon: CreditCard,
        iconBg: colors.amber.bg,
        iconColor: colors.amber.text,
      },
      {
        label: 'Kilometraj',
        value: car.mileage != null ? `${car.mileage.toLocaleString('ro-RO')} km` : '—',
        icon: Gauge,
        iconBg: colors.purple.bg,
        iconColor: colors.purple.text,
      },
    ],
  };

  const kpis = configs[activeTab] ?? configs.info;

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
