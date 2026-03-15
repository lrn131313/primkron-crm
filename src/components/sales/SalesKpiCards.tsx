import { Banknote, Clock, Package, TrendingUp } from 'lucide-react';
import type { SaleWithRelations } from '@/hooks/useSales';

interface SalesKpiCardsProps {
  sales: SaleWithRelations[];
}

export function SalesKpiCards({ sales }: SalesKpiCardsProps) {
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();

  const thisMonth = sales.filter((s) => s.created_at >= monthStart && s.status !== 'cancelled');
  const thisMonthValue = thisMonth.reduce((sum, s) => sum + (s.sale_price || 0), 0);
  const pending = sales.filter((s) => !['delivered', 'cancelled'].includes(s.status));
  const unpaidTotal = sales.reduce((sum, s) => sum + Math.max(s.remaining_amount || 0, 0), 0);

  // Avg delivery time (days between created_at and actual_delivery_date)
  const delivered = sales.filter((s) => s.status === 'delivered' && s.actual_delivery_date);
  const avgDays =
    delivered.length > 0
      ? Math.round(
          delivered.reduce((sum, s) => {
            const created = new Date(s.created_at).getTime();
            const deliveredAt = new Date(s.actual_delivery_date!).getTime();
            return sum + (deliveredAt - created) / (1000 * 60 * 60 * 24);
          }, 0) / delivered.length
        )
      : 0;

  const cards = [
    {
      label: 'Vânzări luna curentă',
      value: thisMonth.length,
      sub: `${thisMonthValue.toLocaleString('ro-RO')} RON`,
      icon: TrendingUp,
      color: 'text-green-600 dark:text-green-400',
    },
    {
      label: 'În așteptare',
      value: pending.length,
      sub: 'nelivrate',
      icon: Package,
      color: 'text-blue-600 dark:text-blue-400',
    },
    {
      label: 'Neîncasat',
      value: `${unpaidTotal.toLocaleString('ro-RO')} RON`,
      sub: 'rest de plată',
      icon: Banknote,
      color: 'text-amber-600 dark:text-amber-400',
    },
    {
      label: 'Timp mediu livrare',
      value: avgDays > 0 ? `${avgDays} zile` : '—',
      sub: 'contract → livrare',
      icon: Clock,
      color: 'text-purple-600 dark:text-purple-400',
    },
  ];

  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
      {cards.map((card) => (
        <div
          key={card.label}
          className="rounded-md border bg-card px-3 py-2.5 flex items-start gap-3"
        >
          <div className={`mt-0.5 ${card.color}`}>
            <card.icon className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="text-lg font-bold leading-tight truncate">{card.value}</div>
            <div className="text-xs text-muted-foreground truncate">{card.label}</div>
            <div className="text-xs text-muted-foreground/70 truncate">{card.sub}</div>
          </div>
        </div>
      ))}
    </div>
  );
}
