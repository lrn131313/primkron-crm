import { BadgeCheck, Car, CircleCheck, Clock, Truck, Wrench } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import type { Car as CarType } from '@/hooks/useCars';

interface CarsKpiCardsProps {
  cars: CarType[];
}

export const CarsKpiCards = ({ cars }: CarsKpiCardsProps) => {
  const total = cars.length;
  const available = cars.filter((c) => c.status === 'available').length;
  const reserved = cars.filter((c) => c.status === 'reserved').length;
  const sold = cars.filter((c) => c.status === 'sold').length;
  const inTransit = cars.filter((c) => c.status === 'in_transit').length;
  const inCompliance = cars.filter((c) => c.status === 'in_compliance').length;

  const cards = [
    { label: 'Total Mașini', value: total, icon: Car, color: 'text-primary', bg: 'bg-primary/10' },
    {
      label: 'Disponibile',
      value: available,
      icon: CircleCheck,
      color: 'text-green-600 dark:text-green-400',
      bg: 'bg-green-100 dark:bg-green-900/30',
    },
    {
      label: 'Rezervate',
      value: reserved,
      icon: Clock,
      color: 'text-amber-600 dark:text-amber-400',
      bg: 'bg-amber-100 dark:bg-amber-900/30',
    },
    {
      label: 'Vândute',
      value: sold,
      icon: BadgeCheck,
      color: 'text-blue-600 dark:text-blue-400',
      bg: 'bg-blue-100 dark:bg-blue-900/30',
    },
    {
      label: 'Pe Drum',
      value: inTransit,
      icon: Truck,
      color: 'text-purple-600 dark:text-purple-400',
      bg: 'bg-purple-100 dark:bg-purple-900/30',
    },
    {
      label: 'În Conformizare',
      value: inCompliance,
      icon: Wrench,
      color: 'text-orange-600 dark:text-orange-400',
      bg: 'bg-orange-100 dark:bg-orange-900/30',
    },
  ];

  return (
    <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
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
};
