// Dealership-wide Realtime sync.
//
// Subscribes once per session to UPDATE/INSERT/DELETE events on the main
// transactional tables (sales, cars, contracts, sale_payments, customers,
// tasks, sales_pipeline, invoices) filtered by the user's dealership_id.
// On each event, invalidates the relevant React Query key prefixes so any
// open page refetches lazily.
//
// Why it lives here (not in each detail/list page):
//   - A single channel per table is cheaper than N per-page channels
//   - Cross-tab consistency: tab A changes a sale, tab B's sales index
//     refetches without manual reload
//   - One mounting point in AuthProvider keeps lifecycle predictable
//
// Why per-table invalidation instead of just `queryClient.clear()`:
//   - Targeted invalidation lets active queries refetch with their
//     existing keys (filters, role, branch)
//   - Avoids stomping caches the user is reading from
//
// Memory hygiene:
//   The channels are removed on unmount + on dealership_id change. The
//   `online` listener re-subscribes when the laptop wakes from sleep
//   (Supabase Realtime drops the websocket on suspend).

import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';

interface RealtimeTableConfig {
  /** Postgres table name (public schema). */
  table: string;
  /** Whether this table has a dealership_id column to filter by. */
  hasDealershipFilter?: boolean;
  /** Query key prefixes to invalidate when ANY event fires on this table. */
  invalidatePrefixes: string[][];
}

// Per-table config — additions here automatically wire up Realtime.
const TABLES: RealtimeTableConfig[] = [
  {
    table: 'sales',
    hasDealershipFilter: true,
    invalidatePrefixes: [
      ['sales'],
      ['sale'],
      ['sale-status-transitions'],
      ['sale-tasks-count'],
      ['sale-contracts'],
      ['sale-invoices'],
      ['sale-notes'],
      ['sale-activity-log'],
      ['customer-sales'],
      ['car-sale'],
      ['car-sales'],
      ['cars'],
      ['pipeline'],
      ['activity'],
    ],
  },
  {
    table: 'cars',
    hasDealershipFilter: true,
    invalidatePrefixes: [
      ['cars'],
      ['car'],
      ['car-activity-log'],
      // 🟥 Aici scria `['car-alerts']` — o cheie pe care N-O FOLOSEA nicio
      // interogare (cârligul care o înregistra murise demult, iar ştergerea
      // lui pe 15 aug 2026 a scos asta la iveală). Cardul „Alerte ITP / RCA"
      // de pe tabloul de bord se înregistrează cu `itp-rca-alerts`, deci
      // rămânea vechi până la un refresh cu mâna: schimbai data ITP a unei
      // maşini şi cardul arăta în continuare alerta veche.
      // O invalidare pe o cheie inexistentă nu dă eroare — nu face nimic.
      ['itp-rca-alerts'],
      ['alerts'],
      ['customer-cars-unified'],
    ],
  },
  {
    table: 'contracts',
    hasDealershipFilter: true,
    invalidatePrefixes: [
      ['contracts'],
      ['contract'],
      ['document-activity-log'],
      ['sale-contracts'],
    ],
  },
  {
    table: 'sale_payments',
    // sale_payments doesn't have dealership_id directly; we filter by sale_id
    // ownership via RLS. Subscribe to all and invalidate broadly.
    hasDealershipFilter: false,
    invalidatePrefixes: [['sale-payments'], ['sales'], ['sale']],
  },
  {
    table: 'customers',
    hasDealershipFilter: true,
    invalidatePrefixes: [['customers'], ['customer'], ['customer-activity-log']],
  },
  {
    table: 'tasks',
    hasDealershipFilter: true,
    invalidatePrefixes: [['tasks'], ['task'], ['sale-tasks-count']],
  },
  {
    table: 'sales_pipeline',
    hasDealershipFilter: true,
    invalidatePrefixes: [['pipeline'], ['deal'], ['sales']],
  },
  {
    table: 'invoices',
    hasDealershipFilter: true,
    invalidatePrefixes: [['invoices'], ['sale-invoices'], ['car-invoices']],
  },
];

export function useDealershipRealtime(): void {
  const queryClient = useQueryClient();
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;

  useEffect(() => {
    if (!dealershipId) return;

    const channels = TABLES.map((cfg) => {
      const channel = supabase.channel(`dealership-rt:${cfg.table}:${dealershipId}`);

      for (const event of ['INSERT', 'UPDATE', 'DELETE'] as const) {
        channel.on(
          // biome-ignore lint/suspicious/noExplicitAny: Supabase's narrow
          // postgres_changes union doesn't accept dynamic table + event
          // tuples; we know our config is well-formed.
          'postgres_changes' as any,
          {
            event,
            schema: 'public',
            table: cfg.table,
            ...(cfg.hasDealershipFilter ? { filter: `dealership_id=eq.${dealershipId}` } : {}),
          },
          () => {
            // Invalidate every configured prefix on any event.
            // React Query coalesces simultaneous invalidations, so the
            // refetch storm is bounded.
            for (const prefix of cfg.invalidatePrefixes) {
              queryClient.invalidateQueries({ queryKey: prefix });
            }
          }
        );
      }

      channel.subscribe();
      return channel;
    });

    const handleOnline = () => {
      // Re-fetch everything covered above; the Realtime channel may have
      // dropped events while the connection was suspended.
      for (const cfg of TABLES) {
        for (const prefix of cfg.invalidatePrefixes) {
          queryClient.invalidateQueries({ queryKey: prefix });
        }
      }
    };
    window.addEventListener('online', handleOnline);

    return () => {
      window.removeEventListener('online', handleOnline);
      for (const channel of channels) {
        supabase.removeChannel(channel);
      }
    };
  }, [dealershipId, queryClient]);
}
