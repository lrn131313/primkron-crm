import { Building2, CalendarPlus, PhoneForwarded, User, Users } from 'lucide-react';
import { useMemo } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import type { Customer } from '@/hooks/useCustomers';

interface CustomersKpiCardsProps {
  customers: Customer[];
}

export const CustomersKpiCards = ({ customers }: CustomersKpiCardsProps) => {
  const { total, pf, pj, toRecontact, addedThisMonth } = useMemo(() => {
    const total = customers.length;
    const pf = customers.filter((c) => c.customer_type === 'individual').length;
    const pj = customers.filter((c) => c.customer_type === 'business').length;
    const toRecontact = customers.filter((c) => c.lead_status === 'de_recontactat').length;
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const addedThisMonth = customers.filter(
      (c) => c.created_at && new Date(c.created_at) >= monthStart
    ).length;
    return { total, pf, pj, toRecontact, addedThisMonth };
  }, [customers]);

  const cards = [
    {
      label: 'Total Clienți',
      value: total,
      icon: Users,
      color: 'text-slate-700 dark:text-slate-300',
      bg: 'bg-slate-100 dark:bg-slate-950',
    },
    {
      label: 'Persoane Fizice',
      value: pf,
      icon: User,
      color: 'text-blue-700 dark:text-blue-300',
      bg: 'bg-blue-100 dark:bg-blue-950',
    },
    {
      label: 'Persoane Juridice',
      value: pj,
      icon: Building2,
      color: 'text-amber-700 dark:text-amber-300',
      bg: 'bg-amber-100 dark:bg-amber-950',
    },
    {
      label: 'Adăugați luna asta',
      value: addedThisMonth,
      icon: CalendarPlus,
      color: 'text-green-700 dark:text-green-300',
      bg: 'bg-green-100 dark:bg-green-950',
    },
    {
      label: 'De Recontactat',
      value: toRecontact,
      icon: PhoneForwarded,
      color: 'text-orange-700 dark:text-orange-300',
      bg: 'bg-orange-100 dark:bg-orange-950',
    },
  ];

  return (
    <div className="grid gap-3 grid-cols-2 md:grid-cols-3 lg:grid-cols-5 [&>*:last-child]:col-span-2 md:[&>*:last-child]:col-span-1">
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
};
