import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { AlertaDocument } from '@/hooks/useAlertsPaginated';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';

/**
 * X-ul de pe o alertă — „am văzut treaba asta".
 *
 * ## Se scrie IMEDIAT
 *
 * Nu se amână până trec secundele de „Anulează". Dacă s-ar amâna, închiderea
 * ar dispărea la închiderea filei și celălalt agent n-ar vedea-o — s-ar rupe
 * promisiunea că X-ul e al firmei și tace pentru toți. „Anulează" e o
 * ștergere, nu o renunțare la scriere.
 *
 * ## Cursa nu e o eroare
 *
 * Doi agenți pot apăsa X pe același rând în aceeași secundă (lista stă în
 * cache 5 minute, deci al doilea încă vede rândul). Al doilea lovește cheia
 * unică și primește `23505`. Ăsta nu e un eșec — e răspunsul „deja e făcut".
 * Se înghite tăcut, altfel omul ar vedea o eroare roșie pentru o acțiune care
 * de fapt a reușit. Orice ALT cod de eroare se arată.
 *
 * ## Trei chei, nu una
 *
 * Lista, cardurile de sus și cardul de pe tabloul de bord au chei de cache
 * DIFERITE. Un X trebuie să le invalideze pe toate trei, altfel tabloul de
 * bord rămâne cu numărul vechi până la 5 minute.
 */
export function useInchideriAlerte() {
  const { dealershipId, user } = useAuth();
  const queryClient = useQueryClient();

  const improspateazaTot = () => {
    queryClient.invalidateQueries({ queryKey: queryKeys.alerts });
    queryClient.invalidateQueries({ queryKey: queryKeys.alertsKpi(dealershipId) });
    queryClient.invalidateQueries({ queryKey: queryKeys.itpRcaAlerts(dealershipId) });
  };

  const stergerea = useMutation({
    mutationFn: async (idInchidere: string) => {
      const { error } = await supabase
        .from('inchideri_alerte_documente')
        .delete()
        .eq('id', idInchidere);
      if (error) throw error;
    },
    onSuccess: () => {
      improspateazaTot();
      toast.success('Am adus alerta înapoi');
    },
    onError: (eroare: Error) => {
      toast.error('Nu am putut anula închiderea', { description: eroare.message });
    },
  });

  const scrierea = useMutation({
    mutationFn: async (alerta: AlertaDocument) => {
      const { data, error } = await supabase
        .from('inchideri_alerte_documente')
        .insert({
          dealership_id: dealershipId as string,
          car_id: alerta.car_id,
          tip: alerta.tip,
          data_expirare: alerta.data_expirare,
          la_client: alerta.la_client,
          destinatar_id: alerta.destinatar_id,
          inchis_de: user?.id ?? null,
        })
        .select('id')
        .maybeSingle();

      // 23505 = altcineva a apucat-o înainte. Nu e o greșeală, e „deja e făcut".
      if (error && (error as { code?: string }).code !== '23505') throw error;
      return (data as { id: string } | null)?.id ?? null;
    },
    onSuccess: (idInchidere) => {
      improspateazaTot();
      if (idInchidere) {
        toast.success('Alertă închisă', {
          description: 'Reapare dacă documentul se reînnoiește sau mașina își schimbă stăpânul.',
          action: {
            label: 'Anulează',
            onClick: () => stergerea.mutate(idInchidere),
          },
        });
      }
    },
    onError: (eroare: Error) => {
      toast.error('Nu am putut închide alerta', { description: eroare.message });
    },
  });

  return {
    inchide: scrierea.mutate,
    anuleaza: stergerea.mutate,
    seScrie: scrierea.isPending || stergerea.isPending,
  };
}
