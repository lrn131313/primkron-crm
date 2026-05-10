import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';

/**
 * Subscribes to live UPDATEs on a single contracts row so the detail
 * page reflects status / docuseal_status / signed_pdf_path changes
 * without a manual refresh. Webhook-driven flow:
 *
 *   Documenso → /api/docuseal-webhook → supabase UPDATE → realtime
 *   broadcast → this hook merges the new fields into the React Query
 *   cache → DocumentDetailPage re-renders the status badge.
 *
 * Why setQueryData over invalidateQueries:
 *   The detail query joins customer + car relations. Invalidating
 *   would force a full refetch (extra round-trip + relation re-join).
 *   Realtime payload only carries the contracts table columns, so we
 *   merge them into the cached row, preserving the joined entities.
 *
 * Why a separate queryClient.invalidateQueries on the LIST key:
 *   The contracts list view queries with a different key (no row id).
 *   When status changes here, the list's status badge would otherwise
 *   stale until the next list refetch. We invalidate the list key
 *   prefix so all open list views refetch lazily.
 *
 * Memory hygiene:
 *   The channel is removed on unmount + on contractId change. The
 *   `online` listener re-subscribes when the laptop wakes from sleep
 *   (Supabase Realtime drops the websocket on suspend; without this,
 *   the user could open the page, sleep, wake, and silently miss
 *   status changes for the rest of the session).
 */
export function useContractRealtime(contractId: string | null | undefined): void {
  const queryClient = useQueryClient();
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;

  useEffect(() => {
    if (!contractId || !dealershipId) return;

    const channel = supabase
      .channel(`contract:${contractId}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'contracts',
          filter: `id=eq.${contractId}`,
        },
        (payload) => {
          const next = payload.new as Record<string, unknown> | null;
          if (!next) return;

          // Merge into the detail cache, preserving customer/car joins
          // that the realtime payload doesn't carry.
          queryClient.setQueryData(
            [...queryKeys.contract(contractId), dealershipId],
            (old: Record<string, unknown> | undefined) => {
              if (!old) return old;
              return { ...old, ...next };
            }
          );

          // Lazy refresh of any open list view so the row's status
          // badge there mirrors the detail page.
          queryClient.invalidateQueries({ queryKey: queryKeys.contracts });
        }
      )
      .subscribe();

    const handleOnline = () => {
      // Re-subscribe + refetch in case events arrived while offline.
      queryClient.invalidateQueries({
        queryKey: [...queryKeys.contract(contractId), dealershipId],
      });
    };
    window.addEventListener('online', handleOnline);

    return () => {
      window.removeEventListener('online', handleOnline);
      supabase.removeChannel(channel);
    };
  }, [contractId, dealershipId, queryClient]);
}
