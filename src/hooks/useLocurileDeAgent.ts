import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';
import type { SeatLimit } from '@/lib/subscription/seats';
import { useAuth } from './useAuth';

/**
 * Câte locuri de agent are firma mea şi câte sunt luate.
 *
 * ## De ce vine din bază şi nu se socoteşte aici
 *
 * Poarta care chiar opreşte pe cineva stă în bază (un declanşator pe
 * `user_roles`). Dacă butonul de aici şi-ar face propria socoteală, ar exista
 * două adevăruri care se despart în tăcere: butonul zice „mai încape", baza
 * zice „nu". De-aia se cere bazei ŞI cifra, ŞI propoziţia — `de_ce` e exact
 * textul pe care îl aruncă poarta când refuză.
 *
 * ## De ce RPC-ul n-are argument
 *
 * `locurile_mele()` îşi ia firma din fişa celui logat. N-are unde să scrii
 * „despre cine", deci un agent nu poate iscodi câţi oameni are firma vecină.
 *
 * ## Ce s-a reparat aici
 *
 * Numărul afişat până azi îl număra ŞI pe patron, dar îl compara cu `max_agents`
 * (care e numai agenţi). Pe un plan cu 5 locuri, un patron + 4 agenţi arăta
 * „5 din 5 ocupate" deşi mai încăpea unul. Acum numărul vine din aceeaşi
 * numărătoare pe care o face poarta.
 */
export interface LocurileDeAgent {
  /** Numele planului („Silver"), sau `null` dacă firma n-are abonament valabil. */
  planul: string | null;
  /** Câţi agenţi permite planul. `null` = fără limită (Platinum). */
  maxim: number | null;
  /** Câte locuri sunt ocupate acum (agenţi ACTIVI; patronul nu ocupă loc). */
  folosite: number;
  /** `null` = mai încape unul. Altfel, fraza pe care o citeşte omul. */
  deCe: string | null;
}

/**
 * Generatorul de tipuri al Supabase marchează coloanele de ieşire ale unei
 * funcţii ca ne-nule, fiindcă `pg_proc` nu ţine minte nulabilitatea lor.
 * `planul`, `maxim` şi `de_ce` CHIAR pot fi nule (firmă fără abonament, plan
 * nelimitat, loc liber), deci rândul se citeşte cu forma adevărată.
 */
interface RandDinBaza {
  planul: string | null;
  maxim: number | null;
  folosite: number | null;
  de_ce: string | null;
}

export function useLocurileDeAgent() {
  const { user, profile } = useAuth();

  return useQuery({
    queryKey: queryKeys.locurileDeAgent(profile?.dealership_id ?? undefined),
    // Fără lacăt, întrebarea pleacă şi când omul nu e logat şi se întoarce 401
    // în consolă la fiecare deschidere.
    enabled: !!user && !!profile?.dealership_id,
    staleTime: 60 * 1000,
    queryFn: async (): Promise<LocurileDeAgent | null> => {
      const { data, error } = await supabase.rpc('locurile_mele');
      if (error) throw error;

      const rand = (data as unknown as RandDinBaza[])?.[0];
      if (!rand) return null; // firmă fără abonament valabil sau om fără firmă

      return {
        planul: rand.planul,
        maxim: rand.maxim,
        folosite: rand.folosite ?? 0,
        deCe: rand.de_ce,
      };
    },
  });
}

/**
 * Traduce răspunsul bazei în forma pe care o ştie deja `describeSeats`.
 *
 * 🟥 Atenţie la capcana pentru care există `SeatLimit`: `maxim` e NULL în DOUĂ
 * situaţii care nu seamănă deloc — „planul n-are limită" (Platinum) şi „firma
 * n-are abonament valabil". Dacă le-am amesteca, i-am scrie „fără limită"
 * tocmai celui rămas fără plan.
 *
 * Semnul care le desparte e `planul`: `subscription_plans.name` e obligatoriu
 * în bază (verificat), deci un plan există ⟺ `planul` nu e nul.
 */
export function caLimitaDeLocuri(locuri: LocurileDeAgent | null | undefined): SeatLimit {
  if (!locuri || locuri.planul === null) return { kind: 'unknown' };
  if (locuri.maxim === null) return { kind: 'unlimited' };
  return { kind: 'limited', max: locuri.maxim };
}
