import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { EMPTY_WIDGETS, type MonitorWidgetsPayload } from '@/lib/monitorWidgets';

async function fetchMonitorWidgets(): Promise<MonitorWidgetsPayload> {
  const { data, error } = await supabase.functions.invoke<MonitorWidgetsPayload>(
    'monitor-widgets',
    { body: {} }
  );
  if (error) throw error;
  return data ?? EMPTY_WIDGETS;
}

/** Widget data changes slowly (deploys, daily error counts) → 5-min cadence,
 *  decoupled from the 60s status poll. `enabled=false` for non-owners so the
 *  fn isn't even called for accounts that can't see the section. */
export function useMonitorWidgets(enabled = true) {
  return useQuery({
    queryKey: ['admin', 'monitor-widgets'],
    queryFn: fetchMonitorWidgets,
    enabled,
    refetchInterval: 300_000,
    refetchOnWindowFocus: false,
    staleTime: 240_000,
  });
}
