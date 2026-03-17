import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from './useAuth';
import { queryKeys } from '@/lib/queryKeys';

export interface AutomationRule {
  id: string;
  dealership_id: string;
  name: string;
  is_active: boolean;
  trigger_type: string;
  conditions: Record<string, unknown> | null;
  task_title_template: string;
  task_description_template: string | null;
  due_in_days: number;
  priority: string;
  assign_to_agent: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export const TRIGGER_TYPE_LABELS: Record<string, string> = {
  sale_created: 'Vânzare creată',
  sale_status_changed: 'Status vânzare schimbat',
  test_drive_missed: 'Test drive ratat',
  payment_overdue: 'Plată restantă',
  customer_birthday: 'Ziua clientului',
  itp_expiring: 'ITP expiră',
  rca_expiring: 'RCA expiră',
  lease_expiring: 'Leasing expiră',
};

export const PRIORITY_LABELS: Record<string, string> = {
  low: 'Scăzută',
  normal: 'Normală',
  high: 'Ridicată',
  urgent: 'Urgentă',
};

const QUERY_KEY = 'automation-rules';

export function useAutomationRules() {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  const { data: rules = [], isLoading } = useQuery({
    queryKey: [QUERY_KEY, profile?.dealership_id],
    queryFn: async () => {
      if (!profile?.dealership_id) return [];
      const { data, error } = await supabase
        .from('automation_rules')
        .select('*')
        .eq('dealership_id', profile.dealership_id)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data as unknown as AutomationRule[]) || [];
    },
    enabled: !!profile?.dealership_id,
  });

  const createRule = useMutation({
    mutationFn: async (rule: {
      name: string;
      trigger_type: string;
      task_title_template: string;
      task_description_template?: string;
      due_in_days: number;
      priority: string;
    }) => {
      if (!profile?.dealership_id || !profile?.id) throw new Error('Nu sunteți autentificat');
      const { data, error } = await supabase
        .from('automation_rules')
        .insert({
          ...rule,
          dealership_id: profile.dealership_id,
          created_by: profile.id,
        } as unknown as Record<string, unknown>)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [QUERY_KEY] });
      toast.success('Regula a fost creată.');
    },
    onError: (error) => {
      toast.error(error.message || 'Nu s-a putut crea regula.');
    },
  });

  const updateRule = useMutation({
    mutationFn: async ({ id, ...updates }: Partial<AutomationRule> & { id: string }) => {
      const { error } = await supabase
        .from('automation_rules')
        .update(updates as unknown as Record<string, unknown>)
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [QUERY_KEY] });
      toast.success('Regula a fost actualizată.');
    },
    onError: (error) => {
      toast.error(error.message || 'Nu s-a putut actualiza regula.');
    },
  });

  const toggleRule = useMutation({
    mutationFn: async ({ id, is_active }: { id: string; is_active: boolean }) => {
      const { error } = await supabase
        .from('automation_rules')
        .update({ is_active } as unknown as Record<string, unknown>)
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: [QUERY_KEY] });
      toast.success(variables.is_active ? 'Regula a fost activată.' : 'Regula a fost dezactivată.');
    },
    onError: (error) => {
      toast.error(error.message || 'Nu s-a putut schimba starea regulii.');
    },
  });

  const deleteRule = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('automation_rules').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [QUERY_KEY] });
      toast.success('Regula a fost ștearsă.');
    },
    onError: (error) => {
      toast.error(error.message || 'Nu s-a putut șterge regula.');
    },
  });

  return { rules, isLoading, createRule, updateRule, toggleRule, deleteRule };
}
