import { Building2, User, Users } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import type { Customer } from '@/hooks/useCustomers';

interface CustomersKpiCardsProps {
  customers: Customer[];
}

export const CustomersKpiCards = ({ customers }: CustomersKpiCardsProps) => {
  const total = customers.length;
  const pf = customers.filter((c) => c.customer_type === 'individual').length;
  const pj = customers.filter((c) => c.customer_type === 'business').length;

  const cards = [
    {
      label: 'Total Clienți',
      value: total,
      icon: Users,
      color: 'text-primary',
      bg: 'bg-primary/10',
    },
    {
      label: 'Persoane Fizice',
      value: pf,
      icon: User,
      color: 'text-blue-600 dark:text-blue-400',
      bg: 'bg-blue-100 dark:bg-blue-900/30',
    },
    {
      label: 'Persoane Juridice',
      value: pj,
      icon: Building2,
      color: 'text-amber-600 dark:text-amber-400',
      bg: 'bg-amber-100 dark:bg-amber-900/30',
    },
  ];

  return (
    <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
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
