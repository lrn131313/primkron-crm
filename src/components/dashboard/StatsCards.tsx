import { useAuth } from '@/hooks/useAuth';
import { Card, CardContent } from '@/components/ui/card';

import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useNavigate } from 'react-router-dom';
import {
  Car,
  Banknote,
  Target,
  Users,
  CalendarCheck,
  TrendingUp,
  AlertTriangle,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

interface StatsData {
  total_cars: number;
  available_cars: number;
  reserved_cars: number;
  sold_this_month: number;
  total_customers: number;
  active_leads: number;
  pending_tasks: number;
  overdue_tasks: number;
  active_deals: number;
  pipeline_value: number;
  revenue_this_month: number;
  test_drives_today: number;
  test_drives_month: number;
}

interface StatCard {
  value: string | number;
  label: string;
  description: string;
  icon: LucideIcon;
  color: string;
  bgColor: string;
  href: string;
}

export const StatsCards = () => {
  const { dealershipId } = useAuth();
  const navigate = useNavigate();

  const { data: stats, isLoading, isError } = useQuery({
    queryKey: ['dealership-stats', dealershipId],
    queryFn: async () => {
      if (!dealershipId) return null;
      const { data, error } = await supabase.rpc('get_dealership_stats', {
        p_dealership_id: dealershipId,
      });
      if (error) throw error;
      return data?.[0] as StatsData | undefined;
    },
    enabled: !!dealershipId,
    retry: 2,
    refetchInterval: 5 * 60 * 1000,
    placeholderData: keepPreviousData,
  });

  const formatRevenue = (value: number) => {
    if (value >= 1000000) return `${(value / 1000000).toFixed(1)}M RON`;
    if (value >= 1000) return `${Math.round(value / 1000)}k RON`;
    return `${value} RON`;
  };

  const cards: StatCard[] = [
    {
      value: stats?.available_cars ?? 0,
      label: 'Mașini Disponibile',
      description: `din ${stats?.total_cars ?? 0} în stoc`,
      icon: Car,
      color: 'text-blue-600',
      bgColor: 'bg-blue-100 dark:bg-blue-950',
      href: '/cars',
    },
    {
      value: formatRevenue(stats?.revenue_this_month ?? 0),
      label: 'Vânzări Luna',
      description: `${stats?.sold_this_month ?? 0} tranzacții`,
      icon: Banknote,
      color: 'text-emerald-600',
      bgColor: 'bg-emerald-100 dark:bg-emerald-950',
      href: '/documente',
    },
    {
      value: stats?.active_leads ?? 0,
      label: 'Lead-uri Active',
      description: 'în pipeline',
      icon: Target,
      color: 'text-orange-600',
      bgColor: 'bg-orange-100 dark:bg-orange-950',
      href: '/pipeline',
    },
    {
      value: stats?.total_customers ?? 0,
      label: 'Clienți Totali',
      description: 'înregistrați',
      icon: Users,
      color: 'text-purple-600',
      bgColor: 'bg-purple-100 dark:bg-purple-950',
      href: '/customers',
    },
    {
      value: stats?.test_drives_today ?? 0,
      label: 'Test Drive Azi',
      description: `${stats?.test_drives_month ?? 0} luna aceasta`,
      icon: CalendarCheck,
      color: 'text-cyan-600',
      bgColor: 'bg-cyan-100 dark:bg-cyan-950',
      href: '/test-drives',
    },
    {
      value: formatRevenue(stats?.pipeline_value ?? 0),
      label: 'Valoare Pipeline',
      description: `${stats?.active_deals ?? 0} deal-uri active`,
      icon: TrendingUp,
      color: 'text-teal-600',
      bgColor: 'bg-teal-100 dark:bg-teal-950',
      href: '/pipeline',
    },
  ];

  if (isLoading && !stats) {
    return null;
  }

  if (isError) {
    return (
      <Card>
        <CardContent className="pt-6">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <AlertTriangle className="h-4 w-4 text-red-500" />
            <span>Nu s-au putut încărca statisticile. Încearcă din nou mai târziu.</span>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="grid gap-4 grid-cols-2 md:grid-cols-3 lg:grid-cols-6">
      {cards.map((card) => (
        <Card
          key={card.label}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') navigate(card.href); }}
          className="cursor-pointer transition-colors hover:border-[#FF4500]/40"
          onClick={() => navigate(card.href)}
        >
          <CardContent className="p-4">
            <div className={`rounded-md p-2 w-fit ${card.bgColor} mb-3`}>
              <card.icon className={`h-4 w-4 ${card.color}`} />
            </div>
            <div className="text-lg font-bold leading-none mb-1">
              {typeof card.value === 'number' ? card.value.toLocaleString('ro-RO') : card.value}
            </div>
            <p className="text-xs text-muted-foreground">{card.label}</p>
            <p className="text-xs text-muted-foreground">{card.description}</p>
          </CardContent>
        </Card>
      ))}
    </div>
  );
};
