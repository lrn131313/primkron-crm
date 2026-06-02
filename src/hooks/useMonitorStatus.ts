import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import {
  activeIncidents,
  type IncidentSummary,
  type MonitorStatusPayload,
  normalizeServices,
  type ServiceStatus,
  servicesOnline,
} from '@/lib/monitorStatus';

export interface MonitorStatusView {
  services: ServiceStatus[];
  incidents: IncidentSummary[];
  online: { up: number; total: number };
  configured: boolean;
  fetchedAt: string | null;
}

const EMPTY: MonitorStatusPayload = {
  monitors: [],
  incidents: [],
  configured: false,
  fetchedAt: null,
};

async function fetchMonitorStatus(): Promise<MonitorStatusView> {
  const { data, error } = await supabase.functions.invoke<MonitorStatusPayload>('monitor-status', {
    body: {},
  });
  if (error) throw error;
  const payload = data ?? EMPTY;
  const services = normalizeServices(payload.monitors);
  return {
    services,
    incidents: activeIncidents(payload.incidents),
    online: servicesOnline(services),
    configured: payload.configured,
    fetchedAt: payload.fetchedAt,
  };
}

export function useMonitorStatus() {
  return useQuery({
    queryKey: ['admin', 'monitor-status'],
    queryFn: fetchMonitorStatus,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    staleTime: 30_000,
  });
}
