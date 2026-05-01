import { Banknote, CheckCircle2, Package, TrendingUp } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { useCurrencyFormat } from '@/contexts/CurrencyContext';
import type { SaleWithRelations } from '@/hooks/useSales';

interface SalesKpiCardsProps {
  sales: SaleWithRelations[];
}

export function SalesKpiCards({ sales }: SalesKpiCardsProps) {
  const fmt = useCurrencyFormat();
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();

  const thisMonth = sales.filter(
    (sale) => sale.created_at >= monthStart && sale.status !== 'pierdut'
  );
  // V-M17 — post-cleanup the only terminal statuses are livrat (delivered) and
  // pierdut (lost). Everything else is in-flight.
  const pending = sales.filter((sale) => !['livrat', 'pierdut'].includes(sale.status));
  const unpaidTotal = sales.reduce((sum, sale) => sum + Math.max(sale.remaining_amount || 0, 0), 0);
  const delivered = sales.filter((sale) => sale.status === 'livrat');

  const cards = [
    {
      label: 'Vânzări luna curentă',
      value: thisMonth.length,
      icon: TrendingUp,
      color: 'text-slate-700 dark:text-slate-300',
      bg: 'bg-slate-100 dark:bg-slate-950',
    },
    {
      label: 'În așteptare',
      value: pending.length,
      icon: Package,
      color: 'text-blue-700 dark:text-blue-300',
      bg: 'bg-blue-100 dark:bg-blue-950',
    },
    {
      label: 'Neîncasat',
      value: fmt(unpaidTotal),
      icon: Banknote,
      color: 'text-amber-700 dark:text-amber-300',
      bg: 'bg-amber-100 dark:bg-amber-950',
    },
    {
      label: 'Livrate',
      value: delivered.length,
      icon: CheckCircle2,
      color: 'text-green-700 dark:text-green-300',
      bg: 'bg-green-100 dark:bg-green-950',
    },
  ];

  return (
    <div className="flex flex-wrap gap-3 [&>*]:flex-1 [&>*]:min-w-[140px]">
      {cards.map((card) => (
        <Card key={card.label}>
          <CardContent className="pt-4 pb-4 px-4">
            <div className="flex items-center gap-3">
              <div className={`rounded-md p-2 ${card.bg}`}>
                <card.icon className={`h-5 w-5 ${card.color}`} />
              </div>
              <div>
                <p className="text-base font-bold leading-tight">{card.value}</p>
                <p className="text-xs text-muted-foreground leading-tight">{card.label}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
