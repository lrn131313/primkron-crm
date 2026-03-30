import { Banknote, CalendarClock, CheckCircle, Wrench } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { useCurrency, useCurrencyFormat } from '@/contexts/CurrencyContext';

interface ServiceOrder {
  total_amount: number | null;
  currency: 'RON' | 'EUR';
  exchange_rate: number | null;
  reception_date: string;
  status: string | null;
}

interface ServiceKPICardsProps {
  orders: ServiceOrder[];
  displayCurrency?: 'EUR' | 'RON';
}

/** Convert any order amount to RON (the system's base currency) */
function toRon(
  amount: number,
  orderCurrency: 'RON' | 'EUR',
  exchangeRate: number | null
): number {
  if (orderCurrency === 'RON') return amount;
  const rate = exchangeRate || 5.0;
  return amount * rate;
}

export function ServiceKPICards({ orders }: ServiceKPICardsProps) {
  const fmt = useCurrencyFormat();
  const now = new Date();
  const currentMonthOrders = orders.filter((o) => {
    const d = new Date(o.reception_date);
    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  });

  const totalValueRon = currentMonthOrders.reduce(
    (sum, o) =>
      sum + toRon(Number(o.total_amount || 0), o.currency || 'RON', o.exchange_rate),
    0
  );

  const cards = [
    {
      label: 'În Service',
      value: orders.filter((o) => o.status === 'in_service').length,
      icon: Wrench,
      color: 'text-orange-600 dark:text-orange-400',
      bg: 'bg-orange-100 dark:bg-orange-900/30',
    },
    {
      label: 'Programate',
      value: orders.filter((o) => o.status === 'scheduled').length,
      icon: CalendarClock,
      color: 'text-blue-600 dark:text-blue-400',
      bg: 'bg-blue-100 dark:bg-blue-900/30',
    },
    {
      label: 'Finalizate',
      value: orders.filter((o) => o.status === 'completed').length,
      icon: CheckCircle,
      color: 'text-green-600 dark:text-green-400',
      bg: 'bg-green-100 dark:bg-green-900/30',
    },
    {
      label: 'Valoare Totală',
      value: fmt(totalValueRon),
      icon: Banknote,
      color: 'text-emerald-600 dark:text-emerald-400',
      bg: 'bg-emerald-100 dark:bg-emerald-900/30',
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
                <p className="text-lg font-bold">{card.value}</p>
                <p className="text-xs text-muted-foreground">{card.label}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
