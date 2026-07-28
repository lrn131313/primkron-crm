import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { SALES_CONTRACT_TYPES } from '@/lib/documentTypeGroups';

/**
 * Cu cât s-a vândut efectiv mașina, și cui.
 *
 * Se afișează DOAR după vânzare, cu cumpărătorul respectiv (decizie user
 * 2026-07-27). Până atunci, o mașină are oferte către mai mulți prospecți cu
 * prețuri diferite — măsurat: 8 mașini au documente pentru mai mulți clienți,
 * una are 19.900 pentru un client și 21.200 pentru altul. Un singur câmp
 * „discount" pe fișa mașinii ar minți; o listă de oferte nevândute e zgomot.
 * După vânzare există UN cumpărător și UN preț, deci întrebarea are un răspuns.
 *
 * Sursa e CONTRACTUL de vânzare, nu rândul din `sales`:
 *   - contractul are toate trei cifrele (listă, reducere, final), rândul din
 *     `sales` are doar prețul;
 *   - `sales.sale_price` e afișat „RON" în lista de vânzări dar formatat ca euro
 *     când intră în contract, iar nicio tabelă n-are coloană de monedă — o
 *     ambiguitate nerezolvată încă (raportată userului 2026-07-27), pe care nu
 *     vrem s-o propagăm în fișa mașinii.
 */
export interface CarSaleSummary {
  contract_id: string;
  contract_number: string;
  document_type: string;
  status: string;
  signed_date: string | null;
  list_price: number | null;
  discount: number | null;
  sale_price: number | null;
  customer_name: string | null;
}

/** Cel mai avansat status câștigă: un contract semnat bate unul doar generat. */
const RANG_STATUS: Record<string, number> = {
  signed: 3,
  trimis: 2,
  generated: 1,
};

/**
 * Are voie contractul găsit să fie prezentat drept „vânzarea" maşinii?
 *
 * SIGUR — contractul e SEMNAT: se afişează indiferent ce scrie pe maşină.
 * Semnătura e faptul; marcajul `sold` e doar o consecinţă, care se poate să nu
 * fi fost aplicată.
 *
 * PROBABIL — contractul e doar generat sau trimis: cerem şi ca maşina să fie
 * marcată vândută, altfel am prezenta drept încheiat un contract care încă se
 * negociază.
 *
 * Exportată ca s-o poată verifica testul pe implementarea REALĂ. O copie a
 * regulii în fişierul de test ar fi exact tiparul „două liste care pot diverge".
 */
export function seAfiseazaVanzarea(params: {
  statusContract: string;
  statusMasina: string | undefined;
}): boolean {
  const vanduta = params.statusMasina === 'sold' || params.statusMasina === 'sold_pending';
  return params.statusContract === 'signed' || vanduta;
}

export const useCarSaleSummary = (carId: string | undefined, carStatus: string | undefined) => {
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;
  // `sold_pending` = vândută, dar cu formalități în curs. Ambele stări au deja
  // un cumpărător și un preț convenit, deci ambele merită afișate.
  const vanduta = carStatus === 'sold' || carStatus === 'sold_pending';

  return useQuery({
    // Garda pe statusul MAȘINII a fost mutată din `enabled` în filtrul de mai
    // jos (2026-07-28). Cât timp stătea aici, cardul era invizibil structural:
    // măsurat, toate cele 9 mașini marcate „vândut" n-aveau NICIUN contract de
    // vânzare (doar oferte, care — corect — nu sunt contracte de vânzare), iar
    // toate mașinile care aveau unul erau `available`. Cele două condiții nu se
    // suprapuneau niciodată, deci nimeni n-a văzut vreodată cardul.
    //
    // Regula cerută de proprietar: răspunsul îl dă CONTRACTUL, nu marcajul de pe
    // mașină. Un contract SEMNAT spune cu cât s-a vândut, indiferent dacă cineva
    // a apucat să schimbe statusul mașinii.
    queryKey: ['car-sale-summary', carId, dealershipId, vanduta],
    enabled: !!carId && !!dealershipId,
    staleTime: 60_000,
    queryFn: async (): Promise<CarSaleSummary | null> => {
      if (!carId || !dealershipId) return null;
      const { data, error } = await supabase
        .from('contracts')
        .select(`
          id, contract_number, document_type, status, signed_date,
          list_price_at_signing, discount, sale_price,
          customer:customers!contracts_customer_id_fkey(
            first_name, last_name, company_name, customer_type
          )
        `)
        .eq('car_id', carId)
        .eq('dealership_id', dealershipId)
        .in('document_type', SALES_CONTRACT_TYPES)
        .in('status', ['generated', 'trimis', 'signed'])
        .is('deleted_at', null);
      if (error) throw error;
      if (!data || data.length === 0) return null;

      const randuri = [...data].sort((a, b) => {
        const rang = (RANG_STATUS[b.status] ?? 0) - (RANG_STATUS[a.status] ?? 0);
        if (rang !== 0) return rang;
        // La rang egal, cel mai recent semnat; fără dată, ordinea numărului.
        return (b.signed_date ?? '').localeCompare(a.signed_date ?? '');
      });

      const c = randuri[0];

      if (!seAfiseazaVanzarea({ statusContract: c.status, statusMasina: carStatus })) return null;

      const client = c.customer as {
        first_name?: string | null;
        last_name?: string | null;
        company_name?: string | null;
        customer_type?: string | null;
      } | null;

      const customer_name =
        client?.customer_type === 'business'
          ? (client?.company_name ?? null)
          : [client?.first_name, client?.last_name].filter(Boolean).join(' ') || null;

      return {
        contract_id: c.id,
        contract_number: c.contract_number,
        document_type: c.document_type,
        status: c.status,
        signed_date: c.signed_date,
        list_price: c.list_price_at_signing,
        discount: c.discount,
        sale_price: c.sale_price,
        customer_name,
      };
    },
  });
};
