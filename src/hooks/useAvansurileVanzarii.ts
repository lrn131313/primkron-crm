import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { FacturaDeAvans } from '@/lib/fiscal/avans';
import { queryKeys } from '@/lib/queryKeys';

/**
 * Facturile de avans de pe acelaşi dosar de vânzare, cu răspunsul la o singură
 * întrebare: a fost stornată sau nu?
 *
 * # De ce există
 *
 * Owner a ales două butoane separate: întâi stornezi avansul, apoi emiţi
 * factura finală (9 aug 2026). Paza care ţine ordinea stă în BAZĂ, pe
 * `emite_factura` — un avertisment pe ecran se ocoleşte reîncărcând pagina.
 *
 * Hook-ul ăsta nu e paza. E explicaţia: butonul „Emite factura" se stinge şi
 * scrie de ce, în loc să lase omul să apese şi să primească o eroare din bază.
 * Aceeaşi purtare ca la cursul lipsă.
 *
 * Comparaţie: uşa e încuiată oricum; asta e biletul lipit pe ea, ca să nu tragi
 * degeaba de clanţă.
 *
 * # Cum se citeşte „stornată"
 *
 * O factură de avans e stornată dacă există o factură de tip `storno` care
 * arată spre ea (`original_invoice_id`) şi care n-a fost ştearsă. Exact regula
 * pe care o foloseşte şi paza din bază — dacă cele două s-ar despărţi, ecranul
 * ar minţi într-o direcţie sau alta.
 *
 * Ciornele nu se numără: un avans fără număr fiscal n-a plecat nicăieri, deci
 * n-are ce dubla.
 */
export function useAvansurileVanzarii(saleId?: string | null) {
  return useQuery({
    queryKey: queryKeys.avansurileVanzarii(saleId),
    enabled: !!saleId,
    queryFn: async (): Promise<FacturaDeAvans[]> => {
      if (!saleId) return [];

      const { data: avansuri, error } = await supabase
        .from('invoices')
        .select('id, invoice_number, total_with_vat')
        .eq('sale_id', saleId)
        .eq('invoice_type', 'advance')
        .is('deleted_at', null)
        .not('invoice_number', 'is', null)
        .order('invoice_number');

      if (error) throw error;
      if (!avansuri?.length) return [];

      // Un avans încă în ciornă poartă `DRAFT-<uuid>`, nu un număr din serie.
      const emise = avansuri.filter((a) => !/^(DRAFT|TEST-LIVE)-/.test(a.invoice_number ?? ''));
      if (!emise.length) return [];

      const { data: stornuri, error: eroareStorno } = await supabase
        .from('invoices')
        .select('original_invoice_id')
        .eq('invoice_type', 'storno')
        .is('deleted_at', null)
        .in(
          'original_invoice_id',
          emise.map((a) => a.id)
        );

      if (eroareStorno) throw eroareStorno;

      const stornate = new Set((stornuri ?? []).map((s) => s.original_invoice_id));

      return emise.map((a) => ({
        id: a.id,
        invoice_number: a.invoice_number as string,
        total_with_vat: a.total_with_vat ?? 0,
        stornata: stornate.has(a.id),
      }));
    },
  });
}
