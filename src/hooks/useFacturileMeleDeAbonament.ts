import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import type { FacturaAbonamentCompleta } from '@/hooks/useFacturiAbonamente';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';

/**
 * Facturile de abonament ale dealerului — cele pe care i le emite PRIMKRON.
 *
 * ## De ce e nevoie de un cârlig separat
 *
 * Tabelul „Facturi" de pe `Setări → Plan & Facturare` arăta ce ştie STRIPE:
 * chitanţe de plată cu cardul. Actul FISCAL, cel cu numărul din serie şi cu
 * antetul cerut de lege, e scris pe firma PRIMKRON ca emitent — iar regula de
 * acces a facturilor cere ca firma de pe rând să fie a ta. Dealerul era oprit
 * la uşă pe propriul lui act.
 *
 * Comparaţie: factura de la curent e a ta, dar ea stă în dosarul furnizorului,
 * iar dosarul ăla e încuiat. Nu-l descuiem: baza îi dă dealerului o fereastră
 * prin care vede DOAR foile pe care scrie numele lui
 * (`facturile_mele_de_abonament`, `factura_mea_de_abonament`).
 *
 * Regulile NU sunt aici. Cine are voie — patronul, nu agentul — se hotărăşte în
 * BAZĂ (`can_manage_users`), fiindcă un ecran e o sugestie pentru cine intră pe
 * uşa din faţă.
 */

/**
 * Un rând din listă.
 *
 * Nulurile sunt REALE, chiar dacă tipurile generate din bază le declară pline:
 * generatorul nu ştie ce coloane dintr-un `returns table` pot lipsi. Un
 * abonament acordat din panou n-are pagină de plată la Stripe, iar un storno
 * n-are scadenţă.
 */
export interface RandFacturaMea {
  invoice_id: string;
  /** Numărul fiscal, aşa cum apare pe hârtie: „PK-2026-0007". */
  numar: string;
  /** `standard` = factură; `storno` = anularea uneia, cu sume negative. */
  tip: string;
  emisa_la: string;
  /** Ziua până la care trebuie plătit. `null` pe storno: nu se încasează nimic. */
  scadenta: string | null;
  /** A intrat vreun ban? Citit din `paid_at`, nu presupus. */
  platita: boolean;
  total_ron: number;
  /** Pagina de plată a lui Stripe. `null` dacă factura n-a venit dinspre el. */
  link_de_plata: string | null;
  /** Pe un storno: factura pe care o anulează. `null` în rest. */
  storno_pentru: string | null;
}

export const useFacturileMeleDeAbonament = (activ: boolean) => {
  /* Cheia poartă firma, ca surorile ei (`subscriptionStatus`,
     `billingOverview`). Altfel răspunsul unei firme ar rămâne în cache peste
     alta — iar aici răspunsul e o listă de acte fiscale. */
  const { dealershipId } = useAuth();
  return useQuery({
    queryKey: queryKeys.facturileMeleDeAbonament(dealershipId ?? undefined),
    /* 🟥 Şi `dealershipId`, nu doar rolul. Dacă cele două s-ar despărţi vreodată
       (o re-autentificare în aceeaşi filă), răspunsul ar cădea sub cheia fără
       firmă — iar nimic nu goleşte cache-ul la deconectare. Următorul om din
       filă ar citi lista fiscală a firmei dinainte. */
    enabled: activ && Boolean(dealershipId),
    queryFn: async (): Promise<RandFacturaMea[]> => {
      const { data, error } = await supabase.rpc('facturile_mele_de_abonament');
      if (error) throw error;
      return data ?? [];
    },
    staleTime: 60_000,
  });
};

/** Foaia A4 a unei facturi — aceeaşi poză îngheţată pe care o vede adminul. */
export const useFacturaMeaDeAbonament = (invoiceId: string | undefined) =>
  useQuery({
    queryKey: queryKeys.facturaMeaDeAbonament(invoiceId),
    enabled: Boolean(invoiceId),
    queryFn: async (): Promise<FacturaAbonamentCompleta> => {
      if (!invoiceId) {
        // `enabled` opreşte apelul fără id; ramura există doar pentru tipuri.
        throw new Error('Lipsește id-ul facturii.');
      }
      const { data, error } = await supabase.rpc('factura_mea_de_abonament', {
        p_invoice_id: invoiceId,
      });
      if (error) throw error;
      return data as unknown as FacturaAbonamentCompleta;
    },
    staleTime: 60_000,
    // O factură care nu e a ta nu devine a ta la a patra încercare.
    retry: false,
  });
