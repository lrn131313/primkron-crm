import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';

/**
 * „Dă-i acces" — staff-ul Primkron acordă un plan unui lead.
 *
 * Cazul din viața reală: cineva s-a înscris pe primkron.ro, s-a oprit înainte
 * de plată, iar tu îl convingi la telefon. Owner, 13 aug 2026: „sau îi dăm noi
 * acces din dashboard."
 *
 * Firma nu există încă — se naște ACUM, în bază, cu CUI-ul și denumirea pe
 * care le-a scris el la înregistrare. Toată treaba se face într-o singură
 * chemare (`acorda_plan`), fiindcă e o singură poveste: fie se nasc firma,
 * rolul de patron, configurarea și abonamentul, fie nu se naște niciunul.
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
  numeLead: string;
}

export const useAcordaPlan = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ userId, codPlan, zile }: PlanDeAcordat) => {
      const panaLa = new Date();
      panaLa.setDate(panaLa.getDate() + zile);

      const { data, error } = await supabase.rpc('acorda_plan', {
        p_user_id: userId,
        p_plan_code: codPlan,
        p_pana_la: panaLa.toISOString(),
        p_motiv: 'acordat',
      });
      if (error) throw error;
      return data;
    },
    onSuccess: (_data, { numeLead }) => {
      toast.success(`${numeLead} are acces`, {
        description: 'Firma s-a creat cu CUI-ul lui, iar configurarea îl așteaptă la logare.',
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
