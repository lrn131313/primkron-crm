import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { aratEroarea } from '@/lib/aratEroarea';
import { queryKeys } from '@/lib/queryKeys';

export interface DocumentSeries {
  id: string;
  dealership_id: string;
  document_type: string;
  prefix: string;
  next_number: number;
  padding: number;
  created_at: string;
  updated_at: string;
}

export const DOCUMENT_TYPE_LABELS: Record<string, string> = {
  antecontract: 'Antecontract',
  contract: 'Contract Vânzare-Cumpărare',
  factura: 'Factură',
  chitanta: 'Chitanță',
  proces_verbal: 'Proces Verbal',
  stock_number: 'Număr de Stoc',
};

/**
 * Tipurile din `document_series` care CHIAR schimbă un număr când le editezi.
 *
 * # De ce nu sunt toate șase
 *
 * Tabelul ține șase tipuri, dar o singură funcție din bază îl citește:
 * `next_stock_number`. Restul rândurilor nu sunt citite de nimeni.
 *
 * Numerele adevărate vin din altă parte:
 *   · **documentele** — dintr-un declanșator, `generate_contract_number`, care
 *     are prefixele scrise în el (CVC, CC, OFR, PVR, GDPR, CVCN…), unul pe tip
 *     de document, și numără `MAX(...) + 1` din contractele dealerului;
 *   · **facturile** — din `invoice_series`, tabel separat, fiindcă seria de
 *     facturi se declară la ANAF de către dealer și nu se inventează aici.
 *
 * Măsurat pe 2026-07-30, ca să nu rămână o presupunere: am pus în Setări
 * prefixul „ZZTEST-" cu start 500 pe tipul `contract`, apoi am creat un
 * document. A ieșit `CC-2026-0001`. Adică ecranul promitea ceva ce nu livra:
 * dealerul își seta numerotarea și pe hârtia clientului apărea altceva.
 *
 * De aceea se arată doar ce e legat. Când un tip chiar ajunge să fie citit de
 * bază, se adaugă aici — lista e poarta, nu o preferință de afișare.
 */
export const SERII_CARE_CHIAR_NUMEROTEAZA: readonly string[] = ['stock_number'];

export const useDocumentSeries = () => {
  const { profile } = useAuth();

  return useQuery({
    queryKey: ['document-series', profile?.dealership_id],
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      if (!profile?.dealership_id) return [];

      const { data, error } = await supabase
        .from('document_series')
        .select('*')
        .eq('dealership_id', profile.dealership_id)
        .order('document_type');

      if (error) throw error;
      return (data as DocumentSeries[]) || [];
    },
    enabled: !!profile?.dealership_id,
  });
};

export const useUpdateDocumentSeries = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (updates: { id: string; prefix: string; next_number: number }[]) => {
      for (const update of updates) {
        const { error } = await supabase
          .from('document_series')
          .update({ prefix: update.prefix, next_number: update.next_number })
          .eq('id', update.id);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.documentSeries });
      toast.success('Seriile de documente au fost actualizate');
    },
    onError: (error) => {
      console.error('Error updating document series:', error);
      aratEroarea(error, 'Eroare la actualizarea seriilor');
    },
  });
};

/** Generate next stock number and increment the series counter atomically. */
export const useGenerateStockNumber = () => {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (): Promise<string> => {
      if (!profile?.dealership_id) throw new Error('Dealership ID lipsă');

      // Atomic server-side increment — prevents race conditions
      const { data, error } = await supabase.rpc('next_stock_number', {
        p_dealership_id: profile.dealership_id,
      });

      if (error) throw error;
      return data as string;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.documentSeries });
    },
  });
};
