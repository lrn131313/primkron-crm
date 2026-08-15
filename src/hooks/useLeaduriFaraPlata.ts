import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';

/**
 * Lead-urile: conturi de logare care NU au firmă.
 *
 * Un singur criteriu, două feluri de om — vezi migrarea
 * `20260813..._un_singur_inteles_pentru_cuvantul_lead`:
 *   · `nou`         — s-a înscris pe site şi nu a ajuns la plată;
 *   · `fost dealer` — a plătit, s-a oprit, i s-au şters datele la ziua 90.
 *
 * Regula NU e aici. Lista vine din `admin_leaduri_fara_plata`, o funcţie a
 * bazei care citeşte `auth.users` (tabel la care aplicaţia n-are acces
 * direct, dinadins — acolo stau adresele de e-mail ale tuturor) şi care are
 * paza de rol în ea. Pentru cine nu e staff Primkron, lista iese GOALĂ.
 */

/** Cele două feluri de lead. Vine din bază ca text; îngustat aici. */
export type FelDeLead = 'nou' | 'fost dealer';

export interface LeadFaraPlata {
  user_id: string;
  email: string;
  fel: FelDeLead;
  inregistrat_la: string;
  email_confirmat: boolean;
  prenume: string | null;
  nume: string | null;
  telefon: string | null;
  firma: string | null;
  cui: string | null;
  plan_ales: string | null;
  ultima_vizita: string | null;
  /** Când i s-au şters datele. Doar pentru `fost dealer`. */
  dealer_pana_la: string | null;
}

export const useLeaduriFaraPlata = () =>
  useQuery({
    queryKey: queryKeys.adminLeaduriFaraPlata,
    queryFn: async (): Promise<LeadFaraPlata[]> => {
      const { data, error } = await supabase.rpc('admin_leaduri_fara_plata');
      if (error) throw error;
      return (data ?? []) as LeadFaraPlata[];
    },
    staleTime: 60_000,
  });
