import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import { getStatusLabel } from '@/hooks/useSales';
import { supabase } from '@/integrations/supabase/client';
import type { ComboboxRowNotes } from '@/lib/comboboxRowNotes';

/**
 * Marchează în selectorul de mașini pe cele care au deja o vânzare activă
 * (2026-08-07).
 *
 * ## De ce era nevoie
 *
 * `idx_sales_unique_active_car` refuză a doua vânzare pe aceeași mașină, dar
 * refuzul venea abia la „Salvează", după ce omul completase tot formularul.
 * Aceeași plângere care a născut `ComboboxRowNotes` la 25 iul: „să nu lăsăm
 * omul să se chinuie să aleagă și abia după să îi arătăm eroarea".
 *
 * ## De ce printr-o funcție de bază și nu printr-un `select` obișnuit
 *
 * `sales_select` lasă agentul să vadă DOAR vânzările lui. Un `select` din
 * interfață ar întoarce zero rânduri pentru mașinile ținute de colegi, iar
 * lista ar spune „liberă" despre o mașină pe care salvarea o refuză. Măsurat pe
 * un agent real: 1 vânzare vizibilă direct, 8 mașini luate în realitate.
 *
 * `masini_cu_vanzare_activa()` întoarce strict `car_id` + stadiul, pentru
 * dealershipul celui care întreabă. Fără client, fără agent, fără preț.
 *
 * ## Mașina vânzării care se editează
 *
 * Se scoate din listă prin `excludeCarId`: altfel formularul și-ar bloca
 * propria mașină și n-ai mai putea salva o vânzare existentă.
 */
export function useMasiniLuateNotes(input: {
  excludeCarId?: string | null;
  enabled?: boolean;
}): ComboboxRowNotes | undefined {
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;

  const { data } = useQuery({
    queryKey: ['masini-cu-vanzare-activa', dealershipId, input.excludeCarId ?? null],
    enabled: (input.enabled ?? true) && Boolean(dealershipId),
    staleTime: 15_000,
    queryFn: async (): Promise<ComboboxRowNotes> => {
      const { data: rows, error } = await supabase.rpc('masini_cu_vanzare_activa');
      if (error) throw error;

      const notes: ComboboxRowNotes = new Map();
      for (const row of rows ?? []) {
        if (!row.car_id || row.car_id === input.excludeCarId) continue;
        notes.set(row.car_id, {
          blocked: true,
          note: `vânzare deschisă — ${getStatusLabel(row.stare)}`,
        });
      }
      return notes;
    },
  });

  return data;
}
