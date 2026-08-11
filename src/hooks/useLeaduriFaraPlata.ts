import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';

/**
 * „Înregistraţi fără plată" — oamenii care şi-au făcut cont şi s-au oprit
 * înainte de plată.
 *
 * Regula NU e aici. Lista vine din `admin_leaduri_fara_plata`, o funcţie a
 * bazei care citeşte `auth.users` (tabel la care aplicaţia n-are acces
 * direct, dinadins — acolo stau adresele de e-mail ale tuturor) şi care are
 * paza de rol în ea. Pentru cine nu e staff Primkron, lista iese GOALĂ.
 */

export interface LeadFaraPlata {
  user_id: string;
  email: string;
  inregistrat_la: string;
  email_confirmat: boolean;
  prenume: string | null;
  nume: string | null;
  telefon: string | null;
  firma: string | null;
  cui: string | null;
  plan_ales: string | null;
  ultima_vizita: string | null;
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
