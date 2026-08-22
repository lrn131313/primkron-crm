import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';

/**
 * Anunţurile PRIMKRON → dealeri.
 *
 * Clopoţelul din bara de sus e singurul canal rămas după 16 august 2026, când
 * ownerul a scos toate notificările automate: „Acel clopot de notificari din
 * header va fi doar pt update-uri la CRM pe care eu ca owner saass le voi
 * trimite."
 *
 * Masa, poliţia de acces, timpul real şi marcarea ca citit mergeau deja. Ce
 * lipsea era EXPEDITORUL — funcţia din bază exista din 16 august şi n-o chema
 * nimeni, deci clopoţelul n-a sunat niciodată. (Clasa „paznic angajat, fără
 * tură".)
 */

/** Un anunţ trimis, aşa cum îl vede ownerul în listă. */
export interface AnuntTrimis {
  /** Cheia rândului: toate copiile unei trimiteri au ACEEAŞI oră. */
  trimisLa: string;
  titlu: string;
  mesaj: string;
  link: string | null;
  /** Câte copii mai există. Scade dacă un dealer îşi şterge anunţul. */
  copiiRamase: number;
  citite: number;
}

/**
 * Câţi oameni ar primi anunţul dacă apeşi ACUM.
 *
 * ⚠️ Nu se numără în interfaţă. Lista de destinatari e scrisă o singură dată,
 * în bază (`destinatarii_anuntului`), şi tot ea e folosită şi la trimitere —
 * altfel numărul de pe ecran şi numărul real s-ar putea despărţi în timp.
 *
 * Măsurat 22 aug 2026: Platinum Test SRL e firmă ACTIVĂ cu ZERO oameni
 * activi. Fără numărul ăsta pe ecran, ownerul ar apăsa şi ar afla după.
 */
export const useCatiPrimescAnuntul = (dealershipId: string | null) =>
  useQuery({
    queryKey: queryKeys.adminCatiPrimescAnuntul(dealershipId),
    queryFn: async (): Promise<number> => {
      const { data, error } = await supabase.rpc('admin_cati_primesc_anuntul', {
        p_dealership_id: dealershipId ?? undefined,
      });
      if (error) throw error;
      return data ?? 0;
    },
    // Numărul se citeşte chiar înainte de o apăsare care nu se poate lua
    // înapoi — nu are voie să vină din buzunar.
    staleTime: 0,
    gcTime: 0,
  });

/**
 * Ce s-a trimis până acum.
 *
 * O trimitere scrie câte un rând pentru fiecare om, toate cu aceeaşi oră
 * (`now()` e ora TRANZACŢIEI, nu a rândului). Aşa se strâng înapoi la loc:
 * după titlu + mesaj + link + oră.
 *
 * ⚠️ „Copii rămase" nu e „câţi au primit". Dealerul are voie să-şi şteargă
 * anunţul din clopoţel, iar atunci rândul lui dispare de tot — numărul scade
 * fără urmă. De asta scrie „mai există la N", nu „a ajuns la N".
 */
export const useAnunturileTrimise = () =>
  useQuery({
    queryKey: queryKeys.adminAnunturiTrimise,
    queryFn: async (): Promise<AnuntTrimis[]> => {
      const { data, error } = await supabase
        .from('notifications')
        .select('title, message, action_url, created_at, is_read')
        .order('created_at', { ascending: false })
        .limit(500);
      if (error) throw error;

      const pe = new Map<string, AnuntTrimis>();
      for (const r of data ?? []) {
        const cand = r.created_at ?? '';
        const cheie = `${cand} ${r.title} ${r.message} ${r.action_url ?? ''}`;
        const gasit = pe.get(cheie);
        if (gasit) {
          gasit.copiiRamase += 1;
          if (r.is_read) gasit.citite += 1;
        } else {
          pe.set(cheie, {
            trimisLa: cand,
            titlu: r.title,
            mesaj: r.message,
            link: r.action_url,
            copiiRamase: 1,
            citite: r.is_read ? 1 : 0,
          });
        }
      }
      return [...pe.values()];
    },
    staleTime: 30_000,
  });

export interface AnuntDeTrimis {
  titlu: string;
  mesaj: string;
  link: string | null;
  /** `null` = toţi dealerii. */
  dealershipId: string | null;
}

/** Trimite anunţul. Întoarce câţi oameni l-au primit. */
export const useTrimiteAnunt = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (anunt: AnuntDeTrimis): Promise<number> => {
      const { data, error } = await supabase.rpc('admin_trimite_anunt', {
        p_titlu: anunt.titlu,
        p_mesaj: anunt.mesaj,
        p_link: anunt.link ?? undefined,
        p_dealership_id: anunt.dealershipId ?? undefined,
      });
      if (error) throw error;
      return data ?? 0;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.adminAnunturiTrimise });
    },
  });
};
