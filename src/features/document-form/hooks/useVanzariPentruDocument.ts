import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import { getStatusLabel } from '@/hooks/useSales';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';

/** O vânzare, redusă la ce trebuie ca s-o alegi și să completezi documentul din ea. */
export interface VanzarePentruDocument {
  id: string;
  customer_id: string;
  car_id: string | null;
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
 * ## Ce se exclude
 *
 * Cele livrate și cele pierdute: pe o afacere închisă nu mai faci hârtii noi.
 * Predicatul e acelaşi cu al lacătului `idx_sales_unique_active_car`.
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
           car:cars!car_id(make, model, year, stock_number)`
        )
        .eq('dealership_id', dealershipId as string)
        .is('deleted_at', null)
        .not('status', 'in', '("livrat","pierdut")')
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
        } | null;

        const numeClient =
          client?.company_name ||
          `${client?.first_name || ''} ${client?.last_name || ''}`.trim() ||
          'Client fără nume';
        const numeMasina = masina
          ? `${masina.make || ''} ${masina.model || ''}`.trim() +
            (masina.year ? ` (${masina.year})` : '')
          : 'fără mașină';

        return {
          id: rand.id,
          customer_id: rand.customer_id,
          car_id: rand.car_id,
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
