import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';
import { type CaleDinPanou, MOTIV_TRANSFER } from '@/lib/subscription/probaDataDeNoi';

/**
 * „Dă-i acces" — staff-ul Primkron acordă un plan unui lead.
 *
 * Cazul din viața reală: cineva s-a înscris pe primkron.ro, s-a oprit înainte
 * de plată, iar tu îl convingi la telefon. Owner, 13 aug 2026: „sau îi dăm noi
 * acces din dashboard."
 *
 * Firma nu există încă — se naște ACUM, în bază, cu CUI-ul și denumirea pe
 * care le-a scris el la înregistrare. Toată treaba se face într-o singură
 * chemare, fiindcă e o singură poveste: fie se nasc firma, rolul de patron,
 * configurarea și abonamentul, fie nu se naște niciunul.
 *
 * # De ce se cheamă coaja, nu funcția din spate
 *
 * 🟥 Măsurat pe 25 aug 2026, la același nivel la care lucrează browserul:
 * `acorda_plan` întoarce `42501 permission denied` pentru un utilizator logat.
 * O migrare de drepturi din 12 august a închis-o și a notat că „panoul merge
 * în continuare prin coaja `admin_activate_subscription`" — dar panoul n-a
 * fost mutat pe coajă. Butonul a fost mort de atunci.
 *
 * Comparație: cheia de la ușa din spate a fost schimbată și s-a scris pe bilet
 * „intră pe ușa din față", dar nimeni n-a mutat covorașul de la intrare.
 *
 * # Calea plății
 *
 * Omul care dă accesul spune și CUM plătește firma: gratis (probă) sau prin
 * bancă. Fără asta, oricine ar fi socotit „gratis" și n-ar mai primi factură.
 */

/** Planurile, cu numele de pe ecran și codul din bază. */
export const PLANURI_DE_ACORDAT = [
  { cod: 'basic', nume: 'Silver' },
  { cod: 'premium', nume: 'Gold' },
  { cod: 'enterprise', nume: 'Platinum' },
] as const;

/** Planul ales pe site (`silver`) → codul din bază (`basic`). */
export const codDePlan = (planDeSite: string | null): string => {
  const potrivire = PLANURI_DE_ACORDAT.find(
    (p) => p.nume.toLowerCase() === planDeSite?.trim().toLowerCase()
  );
  return potrivire?.cod ?? 'basic';
};

/**
 * Motivele pentru care baza REFUZĂ să nască firma, pe românește.
 *
 * 🟥 Codurile vin de la `acorda_plan` și înseamnă același lucru ca la nașterea
 * prin plată (`provision_self_serve_dealership`) — un singur adevăr despre ce e
 * o firmă validă. Un refuz NU e o defecțiune: e regula „un dealership pe un
 * CUI" care își face treaba, și omul din fața ecranului trebuie să afle care
 * anume, nu doar că „n-a mers".
 */
const DE_CE_A_REFUZAT: Record<string, string> = {
  PK001:
    'Lead-ul n-are un CUI valid pe fișă. Fără CUI nu se poate naște o firmă — cere-i-l și scrie-l întâi.',
  PK002:
    'CUI-ul lui aparține deja unei firme cu cont. Un CUI, un singur dealership — verifică dacă nu cumva firma e deja la noi, sub alt cont.',
  PK003: 'Lead-ul n-are denumirea firmei pe fișă. Fără ea, contractele ar ieși cu antetul gol.',
};

export interface PlanDeAcordat {
  userId: string;
  /** Codul din bază: `basic` · `premium` · `enterprise`. */
  codPlan: string;
  /** Câte zile durează accesul acordat. */
  zile: number;
  /** Cum plătește firma: `acordat` (gratis) sau `transfer` (prin bancă). */
  calea: CaleDinPanou;
  numeLead: string;
}

export const useAcordaPlan = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ userId, codPlan, zile, calea }: PlanDeAcordat) => {
      const { data, error } = await supabase.rpc('admin_activate_subscription', {
        p_user_id: userId,
        p_plan_code: codPlan,
        p_duration_days: zile,
        p_motiv: calea,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: (_data, { numeLead, calea }) => {
      toast.success(`${numeLead} are acces`, {
        description:
          calea === MOTIV_TRANSFER
            ? 'Firma s-a creat cu CUI-ul lui. Factura o emiți tu, după ce intră banii.'
            : 'Firma s-a creat cu CUI-ul lui, iar configurarea îl așteaptă la logare.',
      });
      queryClient.invalidateQueries({ queryKey: queryKeys.adminLeaduriFaraPlata });
      queryClient.invalidateQueries({ queryKey: queryKeys.admin });
    },
    onError: (error) => {
      const cod = (error as { code?: string }).code ?? '';
      const explicatie = DE_CE_A_REFUZAT[cod];
      if (explicatie) {
        toast.error('Firma nu poate fi creată', { description: explicatie });
        return;
      }
      toast.error('Nu s-a putut acorda planul', {
        description: (error as { message?: string }).message,
      });
    },
  });
};
