import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { COTA_TVA_STANDARD } from '@/lib/fiscal/cotaTva';
import { type TvaLaMarja, tvaLaMarja } from '@/lib/fiscal/regimMarja';
import { toRon } from '@/lib/money';

/**
 * Cât TVA datorează dealerul pe o factură emisă în regimul marjei.
 *
 * # De ce e nevoie de o interogare separată
 *
 * Pe factură nu scrie nicăieri cât a costat mașina — și nici n-are ce scrie:
 * clientul n-are treabă cu prețul de achiziție al dealerului. Dar fără el marja
 * nu se poate calcula, iar taxa datorată statului se socotește tocmai pe marjă.
 *
 * Prețul de achiziție se citește deci de pe mașina vânzării, la cerere, și DOAR
 * pentru facturile în regim de marjă. Pentru restul, interogarea nici nu pleacă.
 *
 * # Ce se vede pe ecran
 *
 * Factura arată o singură sumă, fără TVA — cum cere art. 312 alin. (12).
 * Dealerul are însă nevoie să știe ce datorează, iar cifra aia nu e pe hârtia
 * clientului. Panoul din pagina facturii i-o arată, cu marja de care depinde.
 *
 * Comparație: pe bonul de la anticariat scrie doar prețul cărții. Cât dă
 * anticarul statului se socotește în registrul lui, din diferența față de cât a
 * dat pe ea.
 */
export interface TvaMarjaFactura {
  rezultat: TvaLaMarja;
  /** Prețul de achiziție al mașinii, în lei. `null` când nu e completat. */
  pretAchizitieRon: number | null;
}

export function useTvaLaMarjaFactura(params: {
  saleId: string | null | undefined;
  regimMarja: boolean;
  /** Totalul facturii, în moneda ei. */
  total: number | null | undefined;
  moneda: 'RON' | 'EUR';
  /** Cursul îngheţat pe factură, altfel cel curent. */
  curs: number | null | undefined;
}) {
  const { saleId, regimMarja, total, moneda, curs } = params;

  return useQuery<TvaMarjaFactura>({
    queryKey: ['tva-marja-factura', saleId, total, moneda, curs],
    // Interogarea pleacă doar pentru facturile care chiar sunt în regim de marjă.
    enabled: regimMarja && !!saleId,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('sales')
        .select('car:cars!car_id(price_ron)')
        .eq('id', saleId as string)
        .single();
      if (error) throw error;

      const car = data?.car as { price_ron: number | null } | null;
      const pretAchizitieRon = car?.price_ron ?? null;
      const pretVanzareRon = toRon(total ?? 0, moneda, curs);

      return {
        pretAchizitieRon,
        rezultat: tvaLaMarja({
          laMarja: true,
          pretVanzareRon,
          pretAchizitieRon,
          cota: COTA_TVA_STANDARD,
        }),
      };
    },
  });
}
