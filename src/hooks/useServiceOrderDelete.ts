import { useQuery } from '@tanstack/react-query';
import type { DeleteBlocker } from '@/components/shared/DeleteBlockersList';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from './useAuth';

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
  set_null: {
    test_drive_incidents: number;
  };
  blockers: {
    invoices: number;
  };
}

/** Cascade counts + blocker count for a service order delete. */
export function useServiceOrderDeleteImpact(serviceOrderId: string | null) {
  return useQuery<ServiceOrderDeleteImpact | null>({
    queryKey: ['service-order-delete-impact', serviceOrderId],
    enabled: !!serviceOrderId,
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

/** First-class blockers (linked invoices). Returns DeleteBlocker[] shape so
 *  it plugs straight into the shared DeleteBlockersList component. */
export function useServiceOrderDeleteBlockers(serviceOrderId: string | null) {
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;

  return useQuery<DeleteBlocker[]>({
    queryKey: ['service-order-delete-blockers', serviceOrderId, dealershipId],
    enabled: !!serviceOrderId && !!dealershipId,
    queryFn: async () => {
      if (!serviceOrderId || !dealershipId) return [];
      const { data, error } = await supabase
        .from('invoices')
        .select('id, invoice_number, anaf_status')
        .eq('service_order_id', serviceOrderId)
        .eq('dealership_id', dealershipId);
      if (error) throw error;

      return (data || []).map((inv) => ({
        entity_type: 'invoice' as const,
        id: inv.id,
        label: inv.invoice_number ? `Factura ${inv.invoice_number}` : 'Factură',
        route: `/facturi/${inv.id}`,
        hint: inv.anaf_status ? `ANAF: ${inv.anaf_status}` : null,
      }));
    },
  });
}
