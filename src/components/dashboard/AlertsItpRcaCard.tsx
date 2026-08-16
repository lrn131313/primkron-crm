import { useQuery } from '@tanstack/react-query';
import { format, isValid, parseISO } from 'date-fns';
import { ro } from 'date-fns/locale';
import { CheckCircle2, ExternalLink, ShieldAlert } from 'lucide-react';
import type React from 'react';
import { useNavigate } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';

/**
 * Cardul de pe tabloul de bord — de acum, TOATĂ înștiințarea.
 *
 * Modulul nu trimite notificări (hotărâre owner): cine trebuie să afle, află
 * VĂZÂND. De aceea cardul are voie să tacă doar când chiar nu e nimic.
 *
 * 🟥 Avea `.neq('status','sold')` — deci NU arăta niciodată o mașină ajunsă la
 * client. Cu el acolo, al doilea motiv al ownerului („sună clientul înainte
 * să-i expire ITP-ul, ca să întărim relația") nu era livrat DELOC.
 *
 * 🟥 Avea și un hotar de jos de șase luni: ce expirase mai demult dispărea de
 * pe card. O mașină cu RCA-ul expirat de un an e exact mașina despre care
 * trebuie vorbit.
 *
 * 🟥 Și își socotea singur culorile, cu ceasul laptopului. Acum vin din
 * vederea `v_alerte_itp_rca`, ca peste tot: același ceas (ora României),
 * aceeași unitate (o alertă = o pereche mașină-document), X-urile deja scoase.
 */

/* ── types ── */

interface AlertaCard {
  id: string;
  car_id: string;
  tip: 'itp' | 'rca';
  data_expirare: string;
  zile_ramase: number;
  stare: 'expirat' | 'expira_curand';
  make: string;
  model: string;
  stock_number: string | null;
  la_client: boolean;
  client_nume: string | null;
  vanzare_id: string | null;
}

/* ── helpers ── */

/** Ziua din calendar, nu un moment în timp — vezi comentariul din AlertsList. */
function zi(data: string): string {
  const parsata = parseISO(data);
  return isValid(parsata) ? format(parsata, 'd MMM yyyy', { locale: ro }) : '—';
}

/* ── component ── */

export function AlertsItpRcaCard() {
  const navigate = useNavigate();
  const { dealershipId } = useAuth();

  const { data, isLoading } = useQuery({
    /* Cheia se ia din catalog, nu se scrie de mână: sincronizarea în timp
       real invalidează exact valoarea de acolo. Scrisă de mână, o literă în
       plus n-ar da nicio eroare — cardul ar rămâne doar vechi. */
    queryKey: queryKeys.itpRcaAlerts(dealershipId),
    queryFn: async () => {
      /* `count: 'exact'` lângă `limit(5)`: lista arată primele cinci, dar
         insigna din colț spune câte sunt cu totul. Fără el, insigna ar scrie
         mereu „5" și n-ai ști niciodată că sunt optsprezece. */
      const { data, error, count } = await supabase
        .from('v_alerte_itp_rca')
        .select(
          'id, car_id, tip, data_expirare, zile_ramase, stare, make, model, stock_number, la_client, client_nume, vanzare_id',
          { count: 'exact' }
        )
        .eq('dealership_id', dealershipId as string)
        .order('data_expirare', { ascending: true })
        .limit(5);

      if (error) throw error;
      return { randuri: (data || []) as AlertaCard[], total: count ?? 0 };
    },
    enabled: !!dealershipId,
    retry: 2,
  });

  const alerts = data?.randuri ?? [];
  const total = data?.total ?? 0;

  /* ── item click ── */
  /* ⚠️ `car_id`, nu `id`: `id` e sintetic (`car_id:tip`).
     Vândută → intrarea de vânzare, de unde vezi și clientul; în stoc → fișa
     mașinii. Adresa veche (`/masini?carId=…`) căuta mașina în pagina deja
     încărcată din Stoc — pentru una vândută nu o găsea, deci clicul nu făcea
     nimic. */
  const go = (alerta: AlertaCard) =>
    navigate(alerta.vanzare_id ? `/vanzari/${alerta.vanzare_id}` : `/masini/${alerta.car_id}`);
  const onKey = (e: React.KeyboardEvent, alerta: AlertaCard) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      go(alerta);
    }
  };

  /* ── render ── */
  return (
    <Card className="h-full flex flex-col">
      {/* ── header ── */}
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="flex items-center gap-2 text-sm">
          <ShieldAlert className="h-4 w-4 text-[#FF4500]" />
          Alerte ITP / RCA
          {total > 0 && (
            <Badge variant="destructive" className="ml-auto rounded-md text-xs">
              {total}
            </Badge>
          )}
        </CardTitle>
        <Button
          size="icon"
          variant="outline"
          className="h-7 w-7"
          onClick={() => navigate('/alerte')}
        >
          <ExternalLink className="h-3.5 w-3.5" />
        </Button>
      </CardHeader>

      {/* ── body ── */}
      <CardContent className="flex-1 flex flex-col">
        {isLoading ? (
          /* ── loading ── */
          <div className="space-y-2">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-[52px] w-full rounded-md" />
            ))}
          </div>
        ) : total === 0 ? (
          /* ── empty ── */
          <div className="flex flex-col items-center justify-center py-6 text-center">
            <CheckCircle2 className="h-10 w-10 text-green-500/50 mb-3" />
            <p className="text-sm text-muted-foreground">Toate documentele sunt în regulă</p>
          </div>
        ) : (
          /* ── list ── */
          <>
            <div className="space-y-2">
              {alerts.map((alerta) => {
                const alertBg =
                  alerta.stare === 'expirat'
                    ? 'bg-red-50 dark:bg-red-950/30'
                    : alerta.zile_ramase <= 7
                      ? 'bg-orange-50 dark:bg-orange-950/30'
                      : 'bg-yellow-50 dark:bg-yellow-950/30';
                return (
                  <div
                    key={alerta.id}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => onKey(e, alerta)}
                    onClick={() => go(alerta)}
                    className={`flex items-center justify-between rounded-md p-2.5 cursor-pointer transition-all hover:ring-1 hover:ring-border ${alertBg}`}
                  >
                    {/* left: icon + text */}
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="min-w-0">
                        <p className="text-[13px] font-medium truncate">
                          {alerta.make} {alerta.model}
                        </p>
                        <p className="text-[11px] text-muted-foreground truncate">
                          {alerta.tip.toUpperCase()} — {zi(alerta.data_expirare)}
                          {alerta.la_client && ` · ${alerta.client_nume ?? 'client necunoscut'}`}
                        </p>
                      </div>
                    </div>

                    {/* right: badge */}
                    {alerta.stare === 'expirat' ? (
                      <Badge
                        variant="destructive"
                        className="shrink-0 rounded-md text-xs px-1.5 py-0.5"
                      >
                        Expirat
                      </Badge>
                    ) : (
                      <Badge
                        variant="outline"
                        className="shrink-0 rounded-md text-xs px-1.5 py-0.5"
                      >
                        {alerta.zile_ramase === 0
                          ? 'Azi'
                          : `${alerta.zile_ramase} ${alerta.zile_ramase === 1 ? 'zi' : 'zile'}`}
                      </Badge>
                    )}
                  </div>
                );
              })}
            </div>

            {/* ── footer ── */}
            <div className="flex-1 min-h-3" />
            <div className="flex items-center justify-between border-t pt-3 px-1">
              <button
                type="button"
                onClick={() => navigate('/alerte')}
                className="text-xs text-muted-foreground hover:text-foreground transition-colors"
              >
                Toate alertele →
              </button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
