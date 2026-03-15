import { Banknote, Clock, Package, TrendingUp } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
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
      value: `${thisMonth.length}`,
      sub: `${thisMonthValue.toLocaleString('ro-RO')} RON`,
      icon: TrendingUp,
      color: 'text-green-600 dark:text-green-400',
      bg: 'bg-green-100 dark:bg-green-900/30',
    },
    {
      label: 'În așteptare',
      value: `${pending.length}`,
      sub: 'nelivrate',
      icon: Package,
      color: 'text-blue-600 dark:text-blue-400',
      bg: 'bg-blue-100 dark:bg-blue-900/30',
    },
    {
      label: 'Neîncasat',
      value: `${unpaidTotal.toLocaleString('ro-RO')} RON`,
      sub: 'rest de plată',
      icon: Banknote,
      color: 'text-amber-600 dark:text-amber-400',
      bg: 'bg-amber-100 dark:bg-amber-900/30',
    },
    {
      label: 'Timp mediu livrare',
      value: avgDays > 0 ? `${avgDays} zile` : '—',
      sub: 'contract → livrare',
      icon: Clock,
      color: 'text-purple-600 dark:text-purple-400',
      bg: 'bg-purple-100 dark:bg-purple-900/30',
    },
  ];

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      {cards.map((card) => (
        <Card key={card.label}>
          <CardContent className="pt-4 pb-4 px-4">
            <div className="flex items-center gap-3">
              <div className={`rounded-md p-2 ${card.bg}`}>
                <card.icon className={`h-5 w-5 ${card.color}`} />
              </div>
              <div>
                <p className="text-lg font-bold leading-tight">{card.value}</p>
                <p className="text-xs text-muted-foreground">{card.label}</p>
                {card.sub && <p className="text-xs text-muted-foreground/70">{card.sub}</p>}
              </div>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
