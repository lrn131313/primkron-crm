import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';

/** De ce rămâne documentul — răspunsul vine de la BAZĂ, nu din capul ecranului.
 *
 * 🟥 Aici era a doua copie a regulii. Ecranul întreba `status === 'signed'` și
 * atât. Baza are DOUĂ motive, iar al doilea — „a fost semnat, apoi anulat" — nu
 * se vede deloc în `status`, ci în jurnal. Deci pe un document anulat-după-
 * semnare meniul arăta „Șterge", fereastra promitea „se șterge definitiv", și
 * abia butonul roșu spunea „nu". Dovedit în browser pe `CC-2026-0021`.
 *
 * Comparație: e ca și cum ai pune tăblița „intrare liberă" pe ușă fără să
 * întrebi paznicul. Acum ecranul întreabă paznicul.
 *
 * `null` înseamnă „nimic nu-l ține, poate pleca". Altfel vine `{mesaj, indiciu}`
 * — exact textele pe care le-ar da baza dacă ai apăsa oricum, deci ecranul și
 * eroarea nu se pot contrazice.
 */
export interface MotivCareTineDocumentul {
  mesaj: string;
  indiciu: string | null;
}

export function useDeCeRamaneDocumentul(contractId: string | null | undefined) {
  return useQuery<MotivCareTineDocumentul | null>({
    queryKey: queryKeys.deCeRamaneDocumentul(contractId),
    enabled: !!contractId,
    // Starea unui document se schimbă rar, iar răspunsul se cere fix când se
    // deschide fereastra de ștergere. O jumătate de minut de prospețime ține
    // a doua deschidere instantanee, fără să rămână vreodată vechi.
    staleTime: 30_000,
    queryFn: async () => {
      if (!contractId) return null;
      const { data, error } = await supabase.rpc('de_ce_ramane_documentul', {
        p_contract_id: contractId,
      });
      if (error) throw error;
      return (data as unknown as MotivCareTineDocumentul | null) ?? null;
    },
  });
}
