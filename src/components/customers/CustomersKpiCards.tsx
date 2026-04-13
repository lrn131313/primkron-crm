import { useQuery } from '@tanstack/react-query';
import { Building2, CalendarPlus, PhoneForwarded, User, Users } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';

/**
 * KPI cards for the customers list.
 *
 * Uses separate exact-count queries against Supabase so that KPIs remain
 * accurate regardless of how many rows have been loaded via pagination.
 */
export const CustomersKpiCards = () => {
  const { dealershipId } = useAuth();

  const { data: counts } = useQuery({
    queryKey: [...queryKeys.customers, 'kpi-counts', dealershipId],
    staleTime: 5 * 60 * 1000,
    enabled: !!dealershipId,
    queryFn: async () => {
      if (!dealershipId) return { total: 0, pf: 0, pj: 0, toRecontact: 0, addedThisMonth: 0 };

      // Run all count queries in parallel
      const baseFilter = (q: ReturnType<typeof supabase.from>) =>
        q.eq('dealership_id', dealershipId).is('deleted_at', null);

      const now = new Date();
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();

      const [totalRes, pfRes, pjRes, recontactRes, monthRes] = await Promise.all([
        baseFilter(supabase.from('customers').select('*', { count: 'exact', head: true })),
        baseFilter(supabase.from('customers').select('*', { count: 'exact', head: true })).eq(
          'customer_type',
          'individual'
        ),
        baseFilter(supabase.from('customers').select('*', { count: 'exact', head: true })).eq(
          'customer_type',
          'business'
        ),
        baseFilter(supabase.from('customers').select('*', { count: 'exact', head: true })).eq(
          'lead_status',
          'de_recontactat'
        ),
        baseFilter(supabase.from('customers').select('*', { count: 'exact', head: true })).gte(
          'created_at',
          monthStart
        ),
      ]);

      return {
        total: totalRes.count ?? 0,
        pf: pfRes.count ?? 0,
        pj: pjRes.count ?? 0,
        toRecontact: recontactRes.count ?? 0,
        addedThisMonth: monthRes.count ?? 0,
      };
    },
  });

  const { total, pf, pj, toRecontact, addedThisMonth } = counts ?? {
    total: 0,
    pf: 0,
    pj: 0,
    toRecontact: 0,
    addedThisMonth: 0,
  };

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
                <p className="text-base font-bold leading-tight tabular-nums">{card.value}</p>
                <p className="text-xs text-muted-foreground leading-tight">{card.label}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
};
