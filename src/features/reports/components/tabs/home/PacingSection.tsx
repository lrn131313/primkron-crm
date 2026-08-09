import { Award, Banknote, Crown, Percent } from 'lucide-react';
import { useMemo } from 'react';
import { useCurrencyFormat } from '@/contexts/CurrencyContext';
import { KpiStrip } from '@/features/reports/components/_shared/KpiStrip';
import { useAuth } from '@/hooks/useAuth';
import { useSalesReport } from '@/hooks/useReportData';

const monthRange = () => {
  const now = new Date();
  return { from: new Date(now.getFullYear(), now.getMonth(), 1), to: now };
};

export const PacingSection = () => {
  const { profile } = useAuth();
  // `totalRevenue` vine din aceeași agregare ca leaderboard-ul, care aduce
  // prețul de vânzare în LEI înainte de a-l aduna. Formatatorul local de euro
  // de dinainte îi punea € pe o valoare în lei ȘI nu asculta comutatorul din
  // antet — agentul își vedea luna de ~5 ori mai bună decât a fost.
  const fmt = useCurrencyFormat();
  const { from, to } = useMemo(monthRange, []);
  const { agentSales, isLoading } = useSalesReport({
    from,
    to,
    agentIds: [],
    brands: [],
  });

  const ranked = useMemo(
    () => [...agentSales].sort((a, b) => b.totalRevenue - a.totalRevenue),
    [agentSales]
  );
  const me = ranked.find((a) => a.agentId === profile?.id);
  const rank = me ? ranked.indexOf(me) + 1 : null;

  const cards = [
    {
      icon: Award,
      iconBg: 'bg-blue-100 dark:bg-blue-950',
      iconColor: 'text-blue-700 dark:text-blue-300',
      value: me?.salesCount ?? 0,
      label: 'Vânzări luna asta',
    },
    {
      icon: Banknote,
      iconBg: 'bg-emerald-100 dark:bg-emerald-950',
      iconColor: 'text-emerald-700 dark:text-emerald-300',
      value: fmt(me?.totalRevenue ?? 0, 'RON'),
      label: 'Venit MTD',
    },
    {
      icon: Percent,
      iconBg: 'bg-amber-100 dark:bg-amber-950',
      iconColor: 'text-amber-700 dark:text-amber-300',
      value: `${me?.marginPct ?? 0}%`,
      label: 'Marjă medie',
    },
    {
      icon: Crown,
      iconBg: 'bg-violet-100 dark:bg-violet-950',
      iconColor: 'text-violet-700 dark:text-violet-300',
      value: isLoading ? '—' : rank ? `#${rank}` : '—',
      label: 'Rank în echipă',
    },
  ];

  return (
    <section className="mb-8">
      <h2 className="text-sm font-semibold mb-3">Pacing-ul meu (MTD)</h2>
      <KpiStrip cards={cards} />
    </section>
  );
};
