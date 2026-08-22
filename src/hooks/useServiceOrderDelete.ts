import { useQuery } from '@tanstack/react-query';
import type { DeleteBlocker } from '@/components/shared/DeleteBlockersList';
import { supabase } from '@/integrations/supabase/client';

export interface ServiceOrderDeleteImpact {
  order_number: string;
  cascade: {
    items: number;
    parts: number;
    notes: number;
    photos: number;
    documents: number;
    activity_entries: number;
  };
  // `set_null` a dispărut pe 17 aug 2026: singurul copil al comenzii de service
  // pe SET NULL era `test_drive_incidents`, iar incidentele au fost scoase din
  // produs. Nu mai rămâne nimic care să-și piardă doar legătura.
  blockers: {
    invoices: number;
  };
}

/** Cascade counts + blocker count for a service order delete. */
export function useServiceOrderDeleteImpact(serviceOrderId: string | null) {
  return useQuery<ServiceOrderDeleteImpact | null>({
    queryKey: ['service-order-delete-impact', serviceOrderId],
    enabled: !!serviceOrderId,
    // 🟥 Obligatorii, ca la celelalte NOUĂ întrebări de ştergere. Fără ele,
    // React Query scoate din buzunar răspunsul de acum cinci minute şi îl arată
    // INSTANT, fără să spună că e vechi. Măsurat în browser pe SR-2026-0022: la
    // 300 ms după redeschidere fereastra scria tot „Vor fi șterse…" şi butonul
    // roşu era APRINS, deşi între timp comanda primise o factură.
    staleTime: 0,
    gcTime: 0,
    queryFn: async () => {
      if (!serviceOrderId) return null;
      // RPC is added in migration 20260514210000; supabase types haven't been
      // regenerated yet on this worktree so cast through the loose-typed entry.
      const { data, error } = await (
        supabase.rpc as unknown as (
          name: 'get_service_order_delete_impact',
          args: { p_id: string }
        ) => Promise<{ data: ServiceOrderDeleteImpact | null; error: Error | null }>
      )('get_service_order_delete_impact', { p_id: serviceOrderId });
      if (error) throw error;
      return data;
    },
  });
}

/** Blocajele comenzii, din BAZĂ.
 *
 * 🟥 Aici stătea a treia copie a aceleiași reguli: o interogare pe `invoices`
 * care își construia singură eticheta, ruta și explicația. Celelalte două erau
 * un `count(*)` scris în `delete_service_order_cascade` și grupul îmbucat
 * `blockers` din funcția de impact. Trei copii înseamnă că într-o zi două spun
 * altceva — clasa de bug care a produs deja aici liste de câmpuri scrise de
 * mână și enumerări care sar mesele-copil.
 *
 * Acum e o singură funcție, `get_service_order_delete_blockers`, cu aceeași
 * formă ca surorile ei. O cheamă ecranul (aici), o cheamă RPC-ul de ștergere,
 * și o cheamă declanșatorul din bază (`trg_paznicul_stergerii`) — ca un
 * `.from('service_orders').delete()` din browser să nu treacă pe lângă ea. */
export function useServiceOrderDeleteBlockers(serviceOrderId: string | null) {
  return useQuery<DeleteBlocker[]>({
    queryKey: ['service-order-delete-blockers', serviceOrderId],
    // 🟥 Aici era şi `&& !!dealershipId`, singura dintre cele unsprezece
    // întrebări cu poarta asta. `get_service_order_delete_blockers` primeşte
    // DOAR id-ul comenzii şi află firma singură, din `auth.uid()` — deci poarta
    // nu apăra nimic; doar oprea întrebarea cât timp fişa omului se încarcă.
    enabled: !!serviceOrderId,
    staleTime: 0,
    gcTime: 0,
    queryFn: async () => {
      if (!serviceOrderId) return [];
      const { data, error } = await supabase.rpc('get_service_order_delete_blockers', {
        p_service_order_id: serviceOrderId,
      });
      if (error) throw error;
      return (data ?? []) as unknown as DeleteBlocker[];
    },
  });
}
