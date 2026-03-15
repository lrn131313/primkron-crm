import { Banknote, CalendarClock, CheckCircle, Wrench } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';

interface ServiceKPICardsProps {
  inProgress: number;
  scheduled: number;
  completed: number;
  totalValue: number;
}

const formatRON = (value: number) =>
  new Intl.NumberFormat('ro-RO', {
    style: 'currency',
    currency: 'RON',
    minimumFractionDigits: 0,
  }).format(value);

export function ServiceKPICards({
  inProgress,
  scheduled,
  completed,
  totalValue,
}: ServiceKPICardsProps) {
  const cards = [
    {
      label: 'În Service',
      value: inProgress,
      icon: Wrench,
      color: 'text-orange-600 dark:text-orange-400',
      bg: 'bg-orange-100 dark:bg-orange-900/30',
    },
    {
      label: 'Programate',
      value: scheduled,
      icon: CalendarClock,
      color: 'text-blue-600 dark:text-blue-400',
      bg: 'bg-blue-100 dark:bg-blue-900/30',
    },
    {
      label: 'Finalizate',
      value: completed,
      icon: CheckCircle,
      color: 'text-green-600 dark:text-green-400',
      bg: 'bg-green-100 dark:bg-green-900/30',
    },
    {
      label: 'Valoare Totală',
      value: formatRON(totalValue),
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
