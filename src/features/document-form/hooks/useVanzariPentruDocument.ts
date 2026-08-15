import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import { getStatusLabel } from '@/hooks/useSales';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';
import { OPEN_SALE_STATUSES } from '@/lib/sales/saleStatus';

/** O vânzare, redusă la ce trebuie ca s-o alegi și să completezi documentul din ea. */
export interface VanzarePentruDocument {
  id: string;
  customer_id: string;
  /**
   * Mașina din vânzare — sau `null` dacă nu mai e de găsit.
   *
   * 🟥 „Nu mai e de găsit" înseamnă şi „ștearsă", nu doar „lipsește". Vezi
   * `masinaSteargsa` mai jos: aici se pune `null` şi în cazul ăla, ca nimeni
   * să nu bage în formular un număr care nu duce nicăieri.
   */
  car_id: string | null;
  /**
   * Vânzarea arată spre o mașină ȘTEARSĂ.
   *
   * 🟥 Măsurat pe 15 aug 2026: 1 din 10 vânzări deschise. Mașina fusese ștearsă
   * pe 11 mai, iar vânzarea a rămas legată de ea. Eticheta o scria frumos —
   * „Toyota RAV4 Hybrid (2024)" — fiindcă legătura din bază încă există; doar
   * rândul e marcat ca șters. Aşa că alegeai vânzarea, iar caseta „Mașină"
   * rămânea pe „Selectează mașina" cu un ✕ lângă ea: în formular era pus un
   * număr de mașină, dar nicio căutare nu-l mai putea traduce într-un nume.
   *
   * Regula de proiect: rândurile vechi nu se ating, dar **se arată ca
   * incomplete** — nu se ascund şi nu se prefac întregi.
   */
  masinaStearsa: boolean;
  /** Poza prețului de listă din clipa vânzării. `null` pe vânzările vechi. */
  list_price: number | null;
  discount_amount: number;
  sale_price: number;
  eticheta: string;
  /** „Negociere", „Contract semnat" — se arată pe rând. */
  stare: string;
}

/**
 * Vânzările din care se poate naște un document (2026-08-07).
 *
 * ## De ce există
 *
 * Până acum asistentul cerea client + mașină de fiecare dată, chiar dacă
 * vânzarea exista și le știa pe amândouă. Mai rău: prețul se lua de pe MAȘINĂ,
 * nu din vânzare, deci un document făcut separat tipărea prețul de listă pentru
 * un client care negociase o reducere. Clientul vedea o cifră pe hârtie și
 * plătea alta.
 *
 * ## Ce NU face
 *
 * Nu obligă. Contractul cadru se poate face în continuare din client + mașină
 * — și trebuie să se poată, fiindcă **semnarea lui e ceea ce naște vânzarea**
 * (`trg_contractul_semnat_isi_face_vanzarea`). Dacă aș cere o vânzare ca să
 * faci contractul, lanțul s-ar mușca de coadă.
 *
 * Vânzarea e o **scurtătură**, nu o poartă.
 *
 * ## Ce apare în listă
 *
 * Doar afacerile care mai pot înainta spre finalizare — `OPEN_SALE_STATUSES`.
 * Cererea ownerului, 15 aug 2026: *„vânzările fără status disponibil pentru a
 * proceda mai departe spre finalizarea vânzării nu trebuie să apară în opțiuni
 * de selectare."* Pe o afacere livrată (s-a terminat) sau pierdută (nu mai
 * există) nu se mai fac hârtii noi.
 *
 * 🟥 Se cere lista celor PERMISE, nu se exclud cele interzise. Până pe 15 aug
 * aici stătea un şir scris de mână, `'("livrat","pierdut")'`. Diferenţa se vede
 * abia când cineva adaugă o stare nouă — să zicem „anulat": cu o listă de
 * excluderi, ea intră în meniu fără să întrebe pe nimeni, fiindcă „nu e printre
 * cele interzise". Cu o listă de permise, e afară din start, iar `tsc` cere să
 * i se spună la definiţie dacă e închisă sau nu — vezi tabelul `S_A_TERMINAT`
 * din `@/lib/sales/saleStatus`.
 */
export function useVanzariPentruDocument(enabled = true) {
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;

  return useQuery({
    queryKey: [...queryKeys.sales, 'pentru-document', dealershipId],
    enabled: enabled && Boolean(dealershipId),
    staleTime: 30_000,
    queryFn: async (): Promise<VanzarePentruDocument[]> => {
      const { data, error } = await supabase
        .from('sales')
        .select(
          `id, customer_id, car_id, list_price, discount_amount, sale_price, status,
           customer:customers!customer_id(first_name, last_name, company_name),
           car:cars!car_id(make, model, year, stock_number, deleted_at)`
        )
        .eq('dealership_id', dealershipId as string)
        .is('deleted_at', null)
        /* 🟥 Se cere lista celor PERMISE, nu se exclud cele interzise.
           Vezi `OPEN_SALE_STATUSES` — aici stătea şirul scris de mână
           `'("livrat","pierdut")'`, iar o stare nouă ar fi intrat în listă fără
           să întrebe pe nimeni. Cu o listă de permise, o stare necunoscută e
           afară din start. */
        .in('status', OPEN_SALE_STATUSES as string[])
        .order('updated_at', { ascending: false })
        .limit(200);

      if (error) throw error;

      return (data ?? []).map((rand) => {
        const client = rand.customer as {
          first_name: string | null;
          last_name: string | null;
          company_name: string | null;
        } | null;
        const masina = rand.car as {
          make: string | null;
          model: string | null;
          year: number | null;
          stock_number: string | null;
          deleted_at: string | null;
        } | null;

        /* 🟥 Legătura din bază rămâne şi după ce mașina e ștearsă (ștergerea e
           doar o bifă pe rând, nu o dispariție). Deci `rand.car` vine plin,
           cu marcă şi model — dar mașina aia nu mai poate fi găsită de nicio
           căutare din aplicație. O tratăm ca lipsă, şi o SPUNEM. */
        const masinaStearsa = Boolean(masina?.deleted_at);

        const numeClient =
          client?.company_name ||
          `${client?.first_name || ''} ${client?.last_name || ''}`.trim() ||
          'Client fără nume';
        const numeMasina = !masina
          ? 'fără mașină'
          : `${masina.make || ''} ${masina.model || ''}`.trim() +
            (masina.year ? ` (${masina.year})` : '') +
            (masinaStearsa ? ' · mașină ștearsă' : '');

        return {
          id: rand.id,
          customer_id: rand.customer_id,
          // Un număr care nu duce nicăieri e mai rău decât niciun număr: pus în
          // formular, caseta arată „Selectează mașina" deşi are o valoare.
          car_id: masinaStearsa ? null : rand.car_id,
          masinaStearsa,
          list_price: rand.list_price,
          discount_amount: rand.discount_amount ?? 0,
          sale_price: rand.sale_price,
          eticheta: `${numeClient} — ${numeMasina}`,
          stare: getStatusLabel(rand.status),
        };
      });
    },
  });
}
