import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import {
  type AnexaOrfana,
  type Contract,
  fetchAnexeOrfaneAleClientului,
  fetchCandidatiParinte,
  getContractTypeInfo,
} from '@/hooks/useContracts';
import { supabase } from '@/integrations/supabase/client';
import { aratEroarea } from '@/lib/aratEroarea';
import {
  type CandidatParinte,
  type MotivDeIntrebat,
  planificaAdoptia,
} from '@/lib/contracts/annexMatching';
import { queryKeys } from '@/lib/queryKeys';

/**
 * Anexele rămase fără contract cadru, pentru un contract cadru anume.
 *
 * # De ce se recalculează la fiecare deschidere de ecran
 *
 * Cerința utilizatorului e „în orice ordine ai crea documentele, să existe
 * mereu o variantă de cuplare". Dacă am fi calculat lista o singură dată, la
 * crearea contractului, ar fi existat un „moment ratat": un contract cadru
 * creat de aplicație singură — la câștigarea unei vânzări, fără om la ecran —
 * n-ar fi văzut niciodată anexele rămase în urmă.
 *
 * Așa, lista e o întrebare pusă din nou de fiecare dată. Nimic nu se memorează,
 * deci nimic nu se poate învechi.
 */
export interface OrfanPropus {
  anexa: AnexaOrfana;
  /** Se poate lega fără să întrebăm? */
  sigur: boolean;
  /** Când nu e sigur — de ce. */
  motiv?: MotivDeIntrebat;
}

export const useAnexeDeLegat = (parinte: Contract | null | undefined) => {
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id ?? null;
  const customerId = parinte?.customer_id ?? null;
  const parinteId = parinte?.id ?? null;

  return useQuery({
    queryKey: ['anexe-de-legat', dealershipId, parinteId, customerId],
    enabled: !!dealershipId && !!customerId && !!parinteId,
    queryFn: async (): Promise<OrfanPropus[]> => {
      if (!dealershipId || !customerId || !parinteId) return [];

      const [orfani, candidati] = await Promise.all([
        fetchAnexeOrfaneAleClientului({ dealershipId, customerId }),
        fetchCandidatiParinte({ dealershipId, customerId }),
      ]);
      if (orfani.length === 0) return [];

      const eu = candidati.find((c) => c.id === parinteId);
      // Contractul curent nu e printre candidați (anulat, șters, sau nu e
      // contract cadru) ⇒ n-are ce adopta. Fail-closed, nu presupunem.
      if (!eu) return [];

      const plan = planificaAdoptia(
        eu,
        orfani.map((o) => ({
          anexa: {
            id: o.id,
            status: o.status,
            contract_number: o.contract_number,
            document_type: o.document_type,
            customer_id: o.customer_id,
            car_id: o.car_id,
            cereMasina: getContractTypeInfo(o.document_type).requiresCar,
          },
          candidati,
        }))
      );

      const dupaId = new Map(orfani.map((o) => [o.id, o]));
      const propuse: OrfanPropus[] = [];
      for (const a of plan.deAdoptat) {
        const anexa = dupaId.get(a.anexaId);
        if (anexa) propuse.push({ anexa, sigur: true });
      }
      for (const i of plan.deIntrebat) {
        const anexa = dupaId.get(i.anexaId);
        if (anexa) propuse.push({ anexa, sigur: false, motiv: i.motiv });
      }
      return propuse;
    },
  });
};

/**
 * Scrie legătura pe una sau mai multe anexe.
 *
 * Scrierea trece prin PATCH obișnuit, nu printr-un RPC: RLS mărginește rândul
 * COPIL la dealerul meu, iar garda din bază
 * (`_contracts_valideaza_fk_proprietate`, migrația 20260728203000) verifică
 * părintele — același dealer, contract cadru, viu, nefinalizat. Un RPC ar mai
 * fi adăugat un strat care trebuie el însuși să verifice că rândul-ancoră e al
 * apelantului; garda face treaba fără stratul ăla.
 *
 * 🟥 Nu mai există „dezleagă". Până pe 9 aug 2026 aceeași mutație primea
 * `parinteId: null` și rupea legătura. Owner: „ştiu că unele anexe n-au
 * contract, de acum nu se va mai putea." O anexă îşi ia numărul DE PE contract,
 * deci dezlegarea o lăsa fără nume. Baza refuză oricum
 * (`contracts_anexa_cere_parinte`); tipul de aici opreşte cererea mai devreme,
 * la compilare, în loc s-o lase să ajungă până la o eroare roşie pe ecran.
 *
 * Legătura se SCHIMBĂ, nu se desface: acelaşi selector, alt contract.
 */
export const useLeagaAnexe = () => {
  const queryClient = useQueryClient();
  const { profile } = useAuth();

  return useMutation({
    mutationFn: async (input: { anexaIds: string[]; parinteId: string }) => {
      if (input.anexaIds.length === 0) return { legate: 0 };
      const { error } = await supabase
        .from('contracts')
        .update({ parent_contract_id: input.parinteId })
        .in('id', input.anexaIds)
        .eq('dealership_id', profile?.dealership_id ?? '');
      if (error) throw error;
      return { legate: input.anexaIds.length };
    },
    onSuccess: (rezultat, input) => {
      // ORDINEA CONTEAZĂ. Cheia datelor laterale ale editorului conține
      // `parent_contract_id`, dar îl citește DE PE rândul contractului — deci
      // rândul trebuie reîmprospătat primul, altfel restul se recalculează pe
      // valoarea veche și nimic nu se mișcă pe ecran.
      for (const id of input.anexaIds) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.contract(id) });
      }
      void queryClient.invalidateQueries({ queryKey: queryKeys.contractAnnexesPrefix });
      void queryClient.invalidateQueries({ queryKey: queryKeys.contractParentPrefix });
      void queryClient.invalidateQueries({ queryKey: queryKeys.contracts });
      void queryClient.invalidateQueries({ queryKey: ['anexe-de-legat'] });

      toast.success(
        rezultat.legate === 1
          ? 'Anexa a fost legată de contract'
          : `${rezultat.legate} anexe au fost legate de contract`
      );
    },
    onError: (error: Error) => {
      aratEroarea(error, 'Nu s-a putut schimba legătura');
    },
  });
};

/**
 * Contractul cadru tocmai creat își ia SINGUR anexele rămase fără părinte.
 *
 * Asta e „să se sincronizeze și link-eze automat" din cerință, luat literal:
 * agentul face anexa azi, contractul mâine, și nu apasă nimic — legătura se
 * face la crearea contractului.
 *
 * Se leagă doar cele fără dubiu (regula din `planificaAdoptia`: ciornă,
 * candidat unic, loc liber, niciun alt orfan de același tip). Restul rămân în
 * panoul „Anexe fără contract", unde agentul alege — acolo alegerea e o
 * decizie, nu o deducție, și n-avem dreptul s-o luăm noi.
 *
 * STRICT ADITIV, rulat DUPĂ ce contractul e deja salvat: dacă pică, contractul
 * rămâne creat și anexele rămân în panou. Crearea nu se poate strica din cauza
 * legării.
 */
export const useAdoptaOrfanii = () => {
  const queryClient = useQueryClient();
  const { profile } = useAuth();

  return useMutation({
    mutationFn: async (parinte: {
      id: string;
      customer_id: string | null;
    }): Promise<{ legate: number; ramase: number }> => {
      const dealershipId = profile?.dealership_id;
      if (!dealershipId || !parinte.customer_id) return { legate: 0, ramase: 0 };

      const [orfani, candidati] = await Promise.all([
        fetchAnexeOrfaneAleClientului({ dealershipId, customerId: parinte.customer_id }),
        fetchCandidatiParinte({ dealershipId, customerId: parinte.customer_id }),
      ]);
      if (orfani.length === 0) return { legate: 0, ramase: 0 };

      const eu = candidati.find((c) => c.id === parinte.id);
      if (!eu) return { legate: 0, ramase: orfani.length };

      const plan = planificaAdoptia(
        eu,
        orfani.map((o) => ({
          anexa: {
            id: o.id,
            status: o.status,
            contract_number: o.contract_number,
            document_type: o.document_type,
            customer_id: o.customer_id,
            car_id: o.car_id,
            cereMasina: getContractTypeInfo(o.document_type).requiresCar,
          },
          candidati,
        }))
      );
      if (plan.deAdoptat.length === 0) {
        return { legate: 0, ramase: plan.deIntrebat.length };
      }

      const { error } = await supabase
        .from('contracts')
        .update({ parent_contract_id: parinte.id })
        .in(
          'id',
          plan.deAdoptat.map((a) => a.anexaId)
        )
        .eq('dealership_id', dealershipId);
      if (error) throw error;

      return { legate: plan.deAdoptat.length, ramase: plan.deIntrebat.length };
    },
    onSuccess: (rezultat) => {
      if (rezultat.legate === 0) return;
      void queryClient.invalidateQueries({ queryKey: queryKeys.contracts });
      void queryClient.invalidateQueries({ queryKey: queryKeys.contractAnnexesPrefix });
      void queryClient.invalidateQueries({ queryKey: queryKeys.contractParentPrefix });
      void queryClient.invalidateQueries({ queryKey: ['anexe-de-legat'] });
      toast.info(
        rezultat.legate === 1
          ? 'Am legat de contract o anexă care aștepta'
          : `Am legat de contract ${rezultat.legate} anexe care așteptau`
      );
    },
    // Fără toast de eroare: adopția e un plus, nu ceva ce agentul a cerut.
    // Dacă pică, anexele rămân în panoul „Anexe fără contract", cu buton.
  });
};

export type { CandidatParinte };
