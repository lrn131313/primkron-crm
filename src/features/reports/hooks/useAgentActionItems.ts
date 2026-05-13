import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';

export interface OverdueTask {
  id: string;
  title: string;
  due_date: string;
}

export interface StaleDeal {
  id: string;
  deal_name: string | null;
  stage: string | null;
  stage_changed_at: string | null;
  expected_price: number | null;
}

export interface ColdLead {
  id: string;
  first_name: string | null;
  last_name: string | null;
  last_contact_date: string | null;
}

export interface TodayTestDrive {
  id: string;
  test_drive_date: string;
  customer_id: string;
  car_id: string | null;
  status: string;
}

export interface AgentActionItems {
  overdueTasks: OverdueTask[];
  staleDeals: StaleDeal[];
  coldLeads: ColdLead[];
  todaysTestDrives: TodayTestDrive[];
  isLoading: boolean;
}

const STALE_DEAL_DAYS = 14;
const COLD_LEAD_DAYS = 7;
const STALE_TIME_MS = 5 * 60_000;

const isoDaysAgo = (d: number) => {
  const r = new Date();
  r.setDate(r.getDate() - d);
  return r.toISOString();
};

const todayDateString = () => new Date().toISOString().slice(0, 10);

/**
 * 4 parallel queries that surface the agent's "do today" backlog on the
 * Acasă tab: overdue tasks, deals stuck > 14 days in non-terminal stages,
 * leads marked "de_recontactat" with no contact in 7+ days, and today's
 * scheduled test drives.
 */
export const useAgentActionItems = (): AgentActionItems => {
  const { profile, dealershipId } = useAuth();
  const me = profile?.id;
  const enabled = Boolean(me && dealershipId);

  const overdueTasksQ = useQuery({
    enabled,
    staleTime: STALE_TIME_MS,
    queryKey: ['agent-action-items', 'tasks', me, dealershipId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('tasks')
        .select('id, title, due_date')
        .eq('dealership_id', dealershipId!)
        .eq('assigned_to', me!)
        .neq('status', 'completed')
        .lt('due_date', todayDateString());
      if (error) throw error;
      return (data ?? []) as OverdueTask[];
    },
  });

  const staleDealsQ = useQuery({
    enabled,
    staleTime: STALE_TIME_MS,
    queryKey: ['agent-action-items', 'pipeline', me, dealershipId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('sales_pipeline')
        .select('id, deal_name, stage, stage_changed_at, expected_price')
        .eq('dealership_id', dealershipId!)
        .eq('assigned_to', me!)
        .is('deleted_at', null)
        .lt('stage_changed_at', isoDaysAgo(STALE_DEAL_DAYS));
      if (error) throw error;
      return ((data ?? []) as StaleDeal[]).filter(
        (d) => d.stage !== 'castigat' && d.stage !== 'pierdut'
      );
    },
  });

  const coldLeadsQ = useQuery({
    enabled,
    staleTime: STALE_TIME_MS,
    queryKey: ['agent-action-items', 'customers', me, dealershipId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('customers')
        .select('id, first_name, last_name, last_contact_date')
        .eq('dealership_id', dealershipId!)
        .eq('added_by', me!)
        .is('deleted_at', null)
        .eq('lead_status', 'de_recontactat')
        .lt('last_contact_date', isoDaysAgo(COLD_LEAD_DAYS));
      if (error) throw error;
      return (data ?? []) as ColdLead[];
    },
  });

  const tdQ = useQuery({
    enabled,
    staleTime: STALE_TIME_MS,
    queryKey: ['agent-action-items', 'test-drives', me, dealershipId],
    queryFn: async () => {
      const today = todayDateString();
      const { data, error } = await supabase
        .from('test_drives')
        .select('id, test_drive_date, customer_id, car_id, status')
        .eq('dealership_id', dealershipId!)
        .eq('assigned_agent_id', me!)
        .gte('test_drive_date', today)
        .lt('test_drive_date', `${today}T23:59:59`);
      if (error) throw error;
      return ((data ?? []) as TodayTestDrive[]).filter((t) => t.status !== 'cancelled');
    },
  });

  return {
    overdueTasks: overdueTasksQ.data ?? [],
    staleDeals: staleDealsQ.data ?? [],
    coldLeads: coldLeadsQ.data ?? [],
    todaysTestDrives: tdQ.data ?? [],
    isLoading:
      overdueTasksQ.isLoading || staleDealsQ.isLoading || coldLeadsQ.isLoading || tdQ.isLoading,
  };
};
