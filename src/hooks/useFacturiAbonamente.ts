import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { AnafStatus, InvoiceType } from '@/hooks/useInvoices';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';
import { translateDbError } from '@/lib/translateDbError';

/**
 * Facturile de abonament — fața din admin a celor două RPC-uri din bază.
 *
 * Regulile NU sunt aici. Adminul nu e membru al firmei PRIMKRON, deci RLS-ul
 * obișnuit al facturilor nu l-ar lăsa să scrie; totul trece prin
 * `admin_facturile_abonamentelor` (lista) și `admin_genereaza_factura_abonament`
 * (butonul), amândouă păzite de rolul saas_admin ÎN bază. Hook-ul doar le
 * cheamă și traduce erorile pe românește.
 */

export interface RandFacturaAbonament {
  /**
   * `null` = abonamentul s-a încheiat și rândul e din ARHIVĂ: factura rămâne,
   * legătura nu. Se întâmplă la 90 de zile după plecarea firmei, când
   * `subscriptions` pleacă în cascadă și `invoices.subscription_id` se golește.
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
  /**
   * Cota chiar aplicată pe rândul ăsta, în procente. Nu e mereu cea de azi:
   * un act din iulie 2025 poartă 19% și așa rămâne. De-aia capul de tabel
   * scrie „TVA", nu „TVA 21%".
   */
  cota_tva: number | null;
  /**
   * Perioada pe care ar SCRIE-O factura, nu coloanele abonamentului. Cele două
   * s-au despărțit: `current_period_start` stătea pe loc de la prima plată.
   */
  perioada_start: string | null;
  perioada_end: string | null;
  invoice_id: string | null;
  invoice_number: string | null;
  anaf_status: string | null;
  emisa_la: string | null;
  /** Ziua până la care trebuie plătit — aceeași zi în care se închide ușa CRM-ului. */
  scadenta: string | null;
  /** A intrat vreun ban pe factura asta? Citit din `paid_at`, nu presupus. */
  platita: boolean | null;
  /** Pagina de plată de la Stripe, dacă factura a venit dinspre el. */
  link_de_plata: string | null;
  /**
   * 🟥 De ce NU se poate emite rândul ăsta, scris pe românește de bază.
   * `null` = totul e în regulă.
   *
   * Regula stă într-un singur loc — `_compune_factura_abonament` — dar are
   * două purtări: cine doar ARATĂ (lista asta, previzualizarea) citește textul
   * și-l pune sub ochii omului; cine TAIE UN NUMĂR îl ridică drept eroare.
   * Înainte ridica peste tot, așa că un singur abonament cu perioada strâmbă
   * stingea toată lista — și nici nu se mai vedea care era cel stricat.
   */
  problema: string | null;
  /**
   * CE FEL de problemă e, ca ecranul să nu ghicească: `cale` · `bani` ·
   * `perioada` · `moneda` · `tva` · `ritm`. `null` = niciuna.
   *
   * 🟥 Măsurat în browser pe 25 aug 2026: eticheta galbenă spunea „Perioada nu
   * se știe" pentru trei dealeri a căror perioadă era scrisă chiar alături —
   * adevărata lipsă era CALEA plății. Eticheta era bătută în cuie de pe vremea
   * când singura problemă cu putință chiar era despre perioadă, iar butonul de
   * sub ea trimitea omul să repare ce nu era stricat.
   */
  problema_fel: FelProblemei | null;
}

/** Felurile de problemă pe care le poate spune baza. */
export type FelProblemei = 'cale' | 'bani' | 'perioada' | 'moneda' | 'tva' | 'ritm';

/** Ce scrie pe eticheta galbenă, după fel. Scurt — explicația stă în tooltip. */
export const ETICHETA_PROBLEMEI: Record<FelProblemei, string> = {
  cale: 'Nu se știe cum plătește',
  bani: 'Suma nu e bună',
  perioada: 'Perioada nu se știe',
  moneda: 'Altă monedă decât leul',
  tva: 'TVA-ul lipsește',
  ritm: 'Ritm de facturare necunoscut',
};

/** Doar problema de perioadă se repară spunând perioada. */
export const seReparaSpunandPerioada = (fel: FelProblemei | null): boolean => fel === 'perioada';

/**
 * Felul, citit cu grijă din ce a trimis baza.
 *
 * Baza îl dă ca text liber. Dacă mâine apare un fel nou acolo și aici nu, se
 * întoarce `null` — ecranul arată eticheta generală în loc să scrie un nume de
 * cod pe care nu-l înțelege nimeni. Un cuvânt necunoscut nu e o defecțiune: e
 * un cuvânt pe care ecranul încă nu l-a învățat.
 */
const felCunoscut = (valoare: string | null): FelProblemei | null =>
  valoare !== null && valoare in ETICHETA_PROBLEMEI ? (valoare as FelProblemei) : null;

export const useFacturiAbonamente = () =>
  useQuery({
    queryKey: queryKeys.adminFacturiAbonamente,
    queryFn: async (): Promise<RandFacturaAbonament[]> => {
      const { data, error } = await supabase.rpc('admin_facturile_abonamentelor');
      if (error) throw error;
      return (data ?? []).map((r) => ({ ...r, problema_fel: felCunoscut(r.problema_fel) }));
    },
    staleTime: 30_000,
  });

/** Poza înghețată de pe factură — doar câmpurile pe care le desenează șablonul. */
export interface FacturaAbonament {
  id: string;
  invoice_number: string;
  /**
   * Ce fel de act e. Tipul vine din `InvoiceType`, adică din ACEEAŞI listă pe
   * care o știe baza (`invoices_invoice_type_check`) — patru valori, nu două.
   * Şablonul îl citește ca să scrie titlul adevărat: o hârtie pe care scrie
   * „FACTURĂ" dar e o proformă pretinde un statut fiscal pe care nu-l are.
   */
  invoice_type: InvoiceType;
  /**
   * Unde a ajuns depunerea la ANAF. Din ea se scrie subsolul — „transmisă în
   * e-Factura" doar când chiar a fost transmisă.
   */
  anaf_status: AnafStatus;
  /**
   * Capitalul social ÎNGHEŢAT pe act. 🟥 Foaia îl citea din firma VIE, deci o
   * factură din august, retipărită în decembrie, arăta capitalul din decembrie.
   * Actul emis nu se rescrie.
   */
  supplier_capital_social: number | null;
  issue_date: string;
  /** Ziua până la care trebuie plătit — aceeași zi în care se închide ușa CRM-ului. */
  due_date: string | null;
  /** Clipa plății, așa cum o spune Stripe. `null` = neachitată. */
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
  /** Din firma VIE a platformei — nu se îngheață pe factură (limită notată). */
  capital_social: number | null;
  cod_postal: string | null;
}

export const useFacturaAbonament = (invoiceId: string | undefined) =>
  useQuery({
    queryKey: queryKeys.adminFacturaAbonament(invoiceId),
    enabled: Boolean(invoiceId),
    queryFn: async (): Promise<FacturaAbonamentCompleta> => {
      if (!invoiceId) {
        // `enabled` oprește apelul fără id; ramura există doar pentru tipuri.
        throw new Error('Lipsește id-ul facturii.');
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
 * Factura așa cum AR arăta dacă s-ar emite acum — fără să se emită nimic.
 *
 * Baza garantează că e identică cu cea emisă: amândouă RPC-urile folosesc
 * aceeași formulă internă (`_compune_factura_abonament`). Nu cere antetul
 * complet — golurile ies ca spații de completat, ca în machetă.
 */
/**
 * Ce întoarce previzualizarea: ori foaia, ori motivul pentru care n-are ce
 * desena. Baza refuză aceleași lucruri pe care le-ar refuza și butonul, cu
 * același text — omul citește o dată, nu de două ori lucruri diferite.
 */
export interface ProblemaFacturaAbonament {
  problema: string;
  hint: string | null;
  /** CE FEL de problemă — ca ecranul de tipărire să nu ghicească. */
  fel: FelProblemei | null;
}

export type PrevizualizareFacturaAbonament = FacturaAbonamentCompleta | ProblemaFacturaAbonament;

/** Gardă de tip: `strictNullChecks` e stins, deci se scrie de mână. */
export const esteProblema = (
  raspuns: PrevizualizareFacturaAbonament
): raspuns is ProblemaFacturaAbonament =>
  typeof (raspuns as ProblemaFacturaAbonament).problema === 'string';

/**
 * Perioada de prestare, așa cum o scrie omul: prima și ULTIMA zi prestată.
 *
 * Baza o primește tot așa și adaugă singură o zi la capăt — înăuntru intervalul
 * e deschis la dreapta, ca 1 octombrie să nu apară și pe factura lui
 * septembrie, și pe a lui octombrie.
 */
export interface PerioadaCeruta {
  deLa: string;
  panaLa: string;
}

/**
 * Suma de pe factură, așa cum o spune omul care a văzut extrasul de cont.
 *
 * 🟥 Se dau AMÂNDOUĂ, în lei. Baza refuză o jumătate: o bază fără TVA ar lăsa
 * taxa pe seama unei socoteli implicite, iar cine a scris un singur număr
 * n-ar ști care. Gol de tot = prețul din raft al planului.
 *
 * Împărțirea se face pe ecran, nu aici: omul scrie un preț și spune dacă e cu
 * sau fără TVA — vezi `DialogPerioadaFactura`.
 */
export interface SumaCeruta {
  /** Cât e fără TVA. */
  baza: number;
  /** Cât e TVA-ul, în lei. */
  tva: number;
}

export const usePrevizualizareFacturaAbonament = (
  subscriptionId: string | undefined,
  perioada?: PerioadaCeruta | null,
  suma?: SumaCeruta | null
) =>
  useQuery({
    queryKey: queryKeys.adminPrevizualizareFacturaAbonament(
      subscriptionId,
      perioada?.deLa,
      perioada?.panaLa,
      suma?.baza,
      suma?.tva
    ),
    enabled: Boolean(subscriptionId),
    queryFn: async (): Promise<PrevizualizareFacturaAbonament> => {
      if (!subscriptionId) {
        // `enabled` oprește apelul fără id; ramura există doar pentru tipuri.
        throw new Error('Lipsește id-ul abonamentului.');
      }
      const { data, error } = await supabase.rpc('admin_previzualizeaza_factura_abonament', {
        p_subscription_id: subscriptionId,
        ...(perioada ? { p_de_la: perioada.deLa, p_pana_la: perioada.panaLa } : {}),
        ...(suma ? { p_baza: suma.baza, p_tva: suma.tva } : {}),
      });
      if (error) throw error;
      return data as unknown as PrevizualizareFacturaAbonament;
    },
    // Previzualizarea trebuie să arate datele de ACUM, nu o poză veche din cache.
    staleTime: 0,
    retry: false,
  });

export const useGenereazaFacturaAbonament = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (cerere: {
      subscriptionId: string;
      perioada?: PerioadaCeruta | null;
      suma?: SumaCeruta | null;
    }) => {
      const { data, error } = await supabase.rpc('admin_genereaza_factura_abonament', {
        p_subscription_id: cerere.subscriptionId,
        ...(cerere.perioada
          ? { p_de_la: cerere.perioada.deLa, p_pana_la: cerere.perioada.panaLa }
          : {}),
        ...(cerere.suma ? { p_baza: cerere.suma.baza, p_tva: cerere.suma.tva } : {}),
      });
      if (error) throw error;
      return data as { invoice_id: string; invoice_number: string; total_with_vat: number };
    },
    onSuccess: (rezultat) => {
      toast.success(`Factura ${rezultat.invoice_number} a fost emisă`, {
        description: `Total ${rezultat.total_with_vat} lei, cu TVA. Numărul e tăiat din serie și nu se mai schimbă.`,
      });
      void queryClient.invalidateQueries({ queryKey: queryKeys.adminFacturiAbonamente });
    },
    onError: (error: Error) => {
      toast.error(translateDbError(error.message));
    },
  });
};
