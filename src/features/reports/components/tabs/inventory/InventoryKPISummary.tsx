import { AlertCircle, Boxes, Clock, Euro, TrendingUp } from 'lucide-react';
import { useCurrencyFormat } from '@/contexts/CurrencyContext';
import { KpiStrip } from '@/features/reports/components/_shared/KpiStrip';
import type { AgingLoss, CarAtRisk } from '@/hooks/useReportData';

interface InventoryKPISummaryProps {
  availableCount: number;
  totalStockCost: number;
  avgDaysToSell: number;
  soldCount: number;
  agingCars: AgingLoss[];
  carsAtRisk: CarAtRisk[];
}

export const InventoryKPISummary = ({
  availableCount,
  totalStockCost,
  avgDaysToSell,
  soldCount,
  agingCars,
  carsAtRisk,
}: InventoryKPISummaryProps) => {
  const fmt = useCurrencyFormat();
  return (
    <KpiStrip
      cards={[
        {
          icon: Boxes,
          iconBg: 'bg-blue-100 dark:bg-blue-950',
          iconColor: 'text-blue-700 dark:text-blue-300',
          value: `${availableCount} mașini`,
          label: 'Mașini disponibile',
        },
        {
          icon: Euro,
          iconBg: 'bg-emerald-100 dark:bg-emerald-950',
          iconColor: 'text-emerald-700 dark:text-emerald-300',
          value: fmt(totalStockCost, 'RON'),
          // Cifra e `totalStockCost` — cât a COSTAT stocul, nu cât valorează.
          // Eticheta spunea „Valoare stoc", deci dealerul citea prețul de
          // vânzare al inventarului și vedea prețul de achiziție. Exportul CSV
          // al aceleiași cifre o numea deja corect „Valoare Cost Stoc".
          label: 'Cost stoc',
        },
        {
          icon: AlertCircle,
          iconBg: 'bg-amber-100 dark:bg-amber-950',
          iconColor: 'text-amber-700 dark:text-amber-300',
          value: agingCars.length,
          label: 'Mașini > 120 zile',
        },
        {
          icon: TrendingUp,
          iconBg: 'bg-violet-100 dark:bg-violet-950',
          iconColor: 'text-violet-700 dark:text-violet-300',
          value: `${avgDaysToSell} zile`,
          label: 'Zile medii până la vânzare',
        },
        {
          icon: Clock,
          iconBg: 'bg-orange-100 dark:bg-orange-950',
          iconColor: 'text-orange-700 dark:text-orange-300',
          value: carsAtRisk.length,
          label: 'Mașini cu risc detectat',
        },
      ]}
    />
  );
};
