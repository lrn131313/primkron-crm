import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';

/**
 * Ce s-ar întâmpla dacă un client cere să-i fie șterse datele.
 *
 * Cererea unui om (Regulament UE 679/2016, art. 17) NU e butonul „Șterge".
 * Art. 17 alin. (3) spune „în măsura în care", nu „tot sau nimic" — deci
 * răspunsul se dă pe felii: o parte pleacă, o parte rămâne fără nume, o parte
 * rămâne întreagă fiindcă legea o cere.
 *
 * Ecranul ăsta CITEȘTE, nu șterge. Comparație: înainte să scoți dosarul din
 * arhivă, pui pe fiecare hârtie un bilețel — „se aruncă", „se șterge numele",
 * „rămâne, e act contabil". Abia apoi se atinge ceva.
 *
 * Feliile sunt scrise o singură dată, în bază (`cererea_gdpr_ce_ar_pleca`), nu
 * aici. Dacă ar fi scrise și în interfață, cele două liste s-ar despărți în
 * timp, iar dealerul ar promite altceva decât face ștergerea.
 */

/** Hotărârea pusă pe o felie. Vine ca text din bază, în română. */
export type HotarareGdpr = 'se șterge' | 'se anonimizează' | 'rămâne' | 'de citit cu ochii';

/** O felie din răspunsul la cerere: ce fel de date, câte, ce li se întâmplă și de ce. */
export interface FelieGdpr {
  /** Cum se cheamă felia pe românește („Rezervări de mașină"). */
  felie: string;
  /** Masa din bază, pentru cine vrea să verifice („car_reservations"). */
  masa: string;
  /** Câte rânduri are clientul ăsta în felia asta. */
  cate: number;
  /**
   * Ce i se întâmplă feliei. Scris ca TEXT, nu ca uniune îngustă: baza e cea
   * care hotărăște, iar dacă mâine scrie o a cincea hotărâre, ecranul trebuie
   * s-o ARATE, nu s-o piardă. Vezi `neincadrate` din `CerereGdprDialog`.
   */
  hotarare: string;
  /** Temeiul: articolul de lege sau motivul practic. */
  temei: string;
}

/**
 * Ordinea în care se citesc hotărârile pe ecran: întâi ce pleacă, la urmă ce
 * cere ochi de om. Nu e ordinea din bază — acolo e ordinea în care s-au scris.
 */
export const ORDINEA_HOTARARILOR: readonly HotarareGdpr[] = [
  'se șterge',
  'se anonimizează',
  'rămâne',
  'de citit cu ochii',
];

/**
 * Întreabă baza ce ar pleca pentru un client anume.
 *
 * `enabled` ține întrebarea închisă până se deschide fereastra — altfel fiecare
 * fișă de client ar trage lista degeaba.
 */
export const useCerereaGdpr = (customerId: string | undefined, enabled: boolean) =>
  useQuery({
    queryKey: queryKeys.cerereaGdpr(customerId),
    queryFn: async (): Promise<FelieGdpr[]> => {
      const { data, error } = await supabase.rpc('cererea_gdpr_ce_ar_pleca', {
        p_customer_id: customerId as string,
      });
      if (error) throw error;
      return (data ?? []) as FelieGdpr[];
    },
    enabled: enabled && !!customerId,
    // Se citește înainte de un răspuns pe care dealerul îl dă în scris unui om.
    // Nu are voie să vină din buzunar.
    staleTime: 0,
    gcTime: 0,
  });
