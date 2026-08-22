import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';
import { translateDbError } from '@/lib/translateDbError';

/**
 * Facturile de abonament — faţa din admin a celor două RPC-uri din bază.
 *
 * Regulile NU sunt aici. Adminul nu e membru al firmei PRIMKRON, deci RLS-ul
 * obişnuit al facturilor nu l-ar lăsa să scrie; totul trece prin
 * `admin_facturile_abonamentelor` (lista) şi `admin_genereaza_factura_abonament`
 * (butonul), amândouă păzite de rolul saas_admin ÎN bază. Hook-ul doar le
 * cheamă şi traduce erorile pe româneşte.
 */

export interface RandFacturaAbonament {
  /**
   * `null` = abonamentul s-a încheiat şi rândul e din ARHIVĂ: factura rămâne,
   * legătura nu. Se întâmplă la 90 de zile după plecarea firmei, când
   * `subscriptions` pleacă în cascadă şi `invoices.subscription_id` se goleşte.
   * Rândurile astea n-au buton „Generează" — n-ai ce genera pentru un
   * abonament care nu mai există.
   */
  subscription_id: string | null;
  dealer: string;
  /** `null` pe rândurile din arhivă: planul nu e scris pe factură ca rubrică. */
  plan: string | null;
  baza_ron: number;
  tva_ron: number;
  total_ron: number;
  perioada_start: string | null;
  perioada_end: string | null;
  invoice_id: string | null;
  invoice_number: string | null;
  anaf_status: string | null;
  emisa_la: string | null;
  /** Ziua până la care trebuie plătit — aceeaşi zi în care se închide uşa CRM-ului. */
  scadenta: string | null;
  /** A intrat vreun ban pe factura asta? Citit din `paid_at`, nu presupus. */
  platita: boolean | null;
  /** Pagina de plată de la Stripe, dacă factura a venit dinspre el. */
  link_de_plata: string | null;
}

export const useFacturiAbonamente = () =>
  useQuery({
    queryKey: queryKeys.adminFacturiAbonamente,
    queryFn: async (): Promise<RandFacturaAbonament[]> => {
      const { data, error } = await supabase.rpc('admin_facturile_abonamentelor');
      if (error) throw error;
      return data ?? [];
    },
    staleTime: 30_000,
  });

/** Poza îngheţată de pe factură — doar câmpurile pe care le desenează şablonul. */
export interface FacturaAbonament {
  id: string;
  invoice_number: string;
  issue_date: string;
  /** Ziua până la care trebuie plătit — aceeaşi zi în care se închide uşa CRM-ului. */
  due_date: string | null;
  /** Clipa plăţii, aşa cum o spune Stripe. `null` = neachitată. */
  paid_at: string | null;
  /** Pagina de plată a lui Stripe, dacă factura a venit dinspre el. */
  stripe_hosted_invoice_url: string | null;
  supplier_name: string | null;
  supplier_cui: string | null;
  supplier_reg_com: string | null;
  supplier_address: string | null;
  supplier_city: string | null;
  supplier_county: string | null;
  supplier_phone: string | null;
  supplier_email: string | null;
  supplier_iban: string | null;
  supplier_bank: string | null;
  /** Poza TUTUROR conturilor la emitere. Gol pe facturile de dinainte de 20 aug 2026. */
  supplier_bank_accounts: Array<{
    iban?: string | null;
    bank_name?: string | null;
    currency?: string | null;
  }> | null;
  customer_name: string | null;
  customer_cui: string | null;
  customer_address: string | null;
  customer_city: string | null;
  customer_county: string | null;
  customer_email: string | null;
  total_without_vat: number;
  vat_total: number;
  total_with_vat: number;
}

export interface LinieFacturaAbonament {
  id: string;
  line_no: number;
  description: string;
  quantity: number;
  unit_price: number;
  line_total: number;
  vat_rate: number;
  vat_amount: number;
}

export interface FacturaAbonamentCompleta {
  factura: FacturaAbonament;
  linii: LinieFacturaAbonament[];
  /** Din firma VIE a platformei — nu se îngheaţă pe factură (limită notată). */
  capital_social: number | null;
  cod_postal: string | null;
}

export const useFacturaAbonament = (invoiceId: string | undefined) =>
  useQuery({
    queryKey: queryKeys.adminFacturaAbonament(invoiceId),
    enabled: Boolean(invoiceId),
    queryFn: async (): Promise<FacturaAbonamentCompleta> => {
      if (!invoiceId) {
        // `enabled` opreşte apelul fără id; ramura există doar pentru tipuri.
        throw new Error('Lipseşte id-ul facturii.');
      }
      const { data, error } = await supabase.rpc('admin_factura_abonament', {
        p_invoice_id: invoiceId,
      });
      if (error) throw error;
      return data as unknown as FacturaAbonamentCompleta;
    },
    staleTime: 60_000,
    // O factură care nu există nu apare la a patra încercare — fără reîncercări.
    retry: false,
  });

/**
 * Factura aşa cum AR arăta dacă s-ar emite acum — fără să se emită nimic.
 *
 * Baza garantează că e identică cu cea emisă: amândouă RPC-urile folosesc
 * aceeaşi formulă internă (`_compune_factura_abonament`). Nu cere antetul
 * complet — golurile ies ca spaţii de completat, ca în machetă.
 */
export const usePrevizualizareFacturaAbonament = (subscriptionId: string | undefined) =>
  useQuery({
    queryKey: queryKeys.adminPrevizualizareFacturaAbonament(subscriptionId),
    enabled: Boolean(subscriptionId),
    queryFn: async (): Promise<FacturaAbonamentCompleta> => {
      if (!subscriptionId) {
        // `enabled` opreşte apelul fără id; ramura există doar pentru tipuri.
        throw new Error('Lipseşte id-ul abonamentului.');
      }
      const { data, error } = await supabase.rpc('admin_previzualizeaza_factura_abonament', {
        p_subscription_id: subscriptionId,
      });
      if (error) throw error;
      return data as unknown as FacturaAbonamentCompleta;
    },
    // Previzualizarea trebuie să arate datele de ACUM, nu o poză veche din cache.
    staleTime: 0,
    retry: false,
  });

export const useGenereazaFacturaAbonament = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (subscriptionId: string) => {
      const { data, error } = await supabase.rpc('admin_genereaza_factura_abonament', {
        p_subscription_id: subscriptionId,
      });
      if (error) throw error;
      return data as { invoice_id: string; invoice_number: string; total_with_vat: number };
    },
    onSuccess: (rezultat) => {
      toast.success(`Factura ${rezultat.invoice_number} a fost emisă`, {
        description: `Total ${rezultat.total_with_vat} lei, cu TVA. Numărul e tăiat din serie şi nu se mai schimbă.`,
      });
      void queryClient.invalidateQueries({ queryKey: queryKeys.adminFacturiAbonamente });
    },
    onError: (error: Error) => {
      toast.error(translateDbError(error.message));
    },
  });
};
