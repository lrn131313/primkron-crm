import { useQuery } from '@tanstack/react-query';
import { ShieldAlert, ShieldX, XCircle } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';

/**
 * Cardurile numără pe ACEEAȘI sursă ca lista de dedesubt.
 *
 * 🟥 Nu se mai socotește nicio dată aici. Înainte cardurile își făceau
 * singure hotarele — `new Date().toISOString()`, adică ziua de la Greenwich —
 * și întrebau masa `cars` cu `<= azi`. Două greșeli într-una:
 *
 * 1. `<= azi` bagă în „Expirate" mașina care expiră AZI, deși azi e încă bună.
 *    Măsurat pe baza vie: `<= azi` dădea 5, `< azi` dă 4. Diferența era chiar
 *    VW Tiguanul cu ITP-ul pe 16 august.
 * 2. numărau MAȘINI, în timp ce lista de sub ele arată ALERTE. Două unități de
 *    măsură pe același ecran, deci două numere care nu se pot compara.
 *
 * Acum ambele vin din vederea `v_alerte_itp_rca`: același ceas (ora
 * României), aceeași unitate (o alertă = o pereche mașină-document), și
 * X-urile deja scoase.
 *
 * Cardul „ITP + RCA Expirate" a ieșit: era a treia unitate de măsură —
 * mașini cu amândouă documentele expirate — pe un ecran de alerte.
 */
export const AlertsKpiCards = () => {
  const { dealershipId } = useAuth();

  const { data: counts } = useQuery({
    queryKey: queryKeys.alertsKpi(dealershipId),
    staleTime: 5 * 60 * 1000,
    enabled: !!dealershipId,
    queryFn: async () => {
      if (!dealershipId) return { total: 0, itpExpired: 0, rcaExpired: 0 };

      const baza = () =>
        supabase
          .from('v_alerte_itp_rca')
          .select('*', { count: 'exact', head: true })
          .eq('dealership_id', dealershipId);

      const [totalRes, itpExpRes, rcaExpRes] = await Promise.all([
        baza(),
        baza().eq('tip', 'itp').eq('stare', 'expirat'),
        baza().eq('tip', 'rca').eq('stare', 'expirat'),
      ]);

      return {
        total: totalRes.count ?? 0,
        itpExpired: itpExpRes.count ?? 0,
        rcaExpired: rcaExpRes.count ?? 0,
      };
    },
  });

  const { total, itpExpired, rcaExpired } = counts ?? {
    total: 0,
    itpExpired: 0,
    rcaExpired: 0,
  };

  const cards = [
    {
      label: 'Total Alerte',
      value: total,
      icon: ShieldAlert,
      color: 'text-slate-700 dark:text-slate-300',
      bg: 'bg-slate-100 dark:bg-slate-950',
    },
    {
      label: 'ITP Expirate',
      value: itpExpired,
      icon: XCircle,
      color: 'text-red-700 dark:text-red-300',
      bg: 'bg-red-100 dark:bg-red-950',
    },
    {
      label: 'RCA Expirate',
      value: rcaExpired,
      icon: ShieldX,
      color: 'text-orange-700 dark:text-orange-300',
      bg: 'bg-orange-100 dark:bg-orange-950',
    },
  ];

  return (
    <div className="grid gap-3 grid-cols-2 lg:grid-cols-3">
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
