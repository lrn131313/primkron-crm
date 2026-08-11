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
  subscription_id: string;
  dealer: string;
  plan: string;
  baza_ron: number;
  tva_ron: number;
  total_ron: number;
  perioada_start: string | null;
  perioada_end: string | null;
  invoice_id: string | null;
  invoice_number: string | null;
  anaf_status: string | null;
  emisa_la: string | null;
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
