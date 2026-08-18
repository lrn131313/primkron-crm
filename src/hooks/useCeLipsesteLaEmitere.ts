import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';

/**
 * Ce împiedică factura asta să fie emisă — sau `null` dacă nimic.
 *
 * # De ce există
 *
 * Regimul de TVA al unei facturi are exact două forme legale, iar programul le
 * ghicea pe amândouă. Măsurat pe 18 aug 2026:
 *
 *   - Test Dealership SRL e înregistrat ca **neplătitor de TVA**, dar 22 din 23
 *     de facturi purtau TVA — două dintre ele deja EMISE, cu numere fiscale
 *     reale (PKR-2026-0001 și PKR-2026-0002, 5.428,57 și 5.987,39 lei TVA).
 *   - Toate cele 105 mașini aveau `tva_la_marja` și `vat_deductible` nebifate,
 *     iar programul alegea singur regimul normal, cu 21%.
 *
 * # Ce a cerut ownerul
 *
 * „Se oprește și te întreabă" (18 aug 2026). Nu ghicește, nu alege un implicit
 * — se oprește la ușa fiscală și spune exact ce lipsește.
 *
 * # Cine e paza și cine e biletul
 *
 * Paza stă în BAZĂ, pe `emite_factura`: un avertisment pe ecran se ocoleşte
 * reîncărcând pagina, iar dincolo de buton se taie un număr fiscal REAL, care
 * nu se mai dă înapoi.
 *
 * Hook-ul ăsta nu e paza. E biletul lipit pe ușa încuiată, ca să nu tragi
 * degeaba de clanță: butonul se stinge şi scrie DE CE. Amândouă cheamă ACEEAȘI
 * funcție din bază (`ce_lipseste_ca_sa_emiti_factura`) — dacă s-ar despărți,
 * ecranul ar minți într-o direcție sau alta.
 */
export function useCeLipsesteLaEmitere(invoiceId?: string | null) {
  return useQuery({
    queryKey: queryKeys.ceLipsesteLaEmitere(invoiceId),
    enabled: !!invoiceId,
    queryFn: async (): Promise<string | null> => {
      if (!invoiceId) return null;
      const { data, error } = await supabase.rpc('ce_lipseste_ca_sa_emiti_factura', {
        p_invoice_id: invoiceId,
      });
      if (error) throw error;
      return data ?? null;
    },
  });
}
