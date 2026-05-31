import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export interface SystemStatusResult {
  /** Did the round-trip to Supabase succeed? */
  apiOk: boolean;
  /** Measured round-trip latency in ms for the reachability probe. */
  apiLatencyMs: number;
  /** Timestamp of the most recent cross-tenant activity (platform heartbeat). */
  lastActivityAt: string | null;
  /** When this probe ran (ISO). */
  checkedAt: string;
}

/**
 * Lightweight, read-only health probe for the admin "Sistem" tab.
 * - `admin_audit_log` is directly readable by saas_admin (RLS) → doubles as an
 *   API/DB reachability + latency measurement.
 * - `admin_recent_activity` (SECURITY DEFINER) → newest cross-tenant activity =
 *   "is the platform seeing traffic" heartbeat.
 */
async function probeSystem(): Promise<SystemStatusResult> {
  const start = performance.now();
  const { error: auditErr } = await supabase
    .from('admin_audit_log')
    .select('id')
    .order('created_at', { ascending: false })
    .limit(1);
  const apiLatencyMs = Math.round(performance.now() - start);
  const apiOk = !auditErr;

  let lastActivityAt: string | null = null;
  if (apiOk) {
    const { data: activity } = await supabase.rpc('admin_recent_activity', {
      p_filter: 'all',
      p_limit: 1,
    });
    if (Array.isArray(activity) && activity.length > 0) {
      lastActivityAt = (activity[0] as { created_at: string }).created_at ?? null;
    }
  }

  return { apiOk, apiLatencyMs, lastActivityAt, checkedAt: new Date().toISOString() };
}

export function useSystemStatus() {
  return useQuery({
    queryKey: ['admin', 'system-status'],
    queryFn: probeSystem,
    refetchInterval: 45_000,
    refetchOnWindowFocus: true,
    staleTime: 30_000,
  });
}
