import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';

export type InvitePlanCode = 'basic' | 'premium' | 'enterprise';

export interface AdminInvite {
  id: string;
  email: string;
  invited_by: string;
  status: 'pending' | 'accepted' | 'expired' | 'cancelled';
  notes: string | null;
  user_id: string | null;
  dealership_id: string | null;
  created_at: string;
  accepted_at: string | null;
  expires_at: string;
  plan_code: InvitePlanCode | null;
}

export function useAdminInvites() {
  return useQuery({
    queryKey: ['admin-invites'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('admin_invites')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data || []) as AdminInvite[];
    },
  });
}

export function useSendInvite() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      email,
      notes,
      resend,
      plan_code,
      trial_days,
      trial_plan_code,
      target_plan_code,
    }: {
      email: string;
      notes?: string;
      resend?: boolean;
      plan_code?: InvitePlanCode;
      trial_days?: number;
      trial_plan_code?: InvitePlanCode;
      target_plan_code?: InvitePlanCode;
    }) => {
      const res = await supabase.functions.invoke('invite-dealership-owner', {
        body: { email, notes, resend, plan_code, trial_days, trial_plan_code, target_plan_code },
      });

      if (res.error) throw new Error(res.error.message || 'Eroare la trimiterea invitației');
      const body = res.data as { success?: boolean; error?: string; invite_id?: string };
      if (body.error) throw new Error(body.error);
      return body;
    },
    onSuccess: (_data, variables) => {
      toast.success(variables.resend ? 'Invitație retrimisă' : 'Invitație trimisă cu succes');
      queryClient.invalidateQueries({ queryKey: ['admin-invites'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'audit-log'] });
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });
}

export function useCancelInvite() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (inviteId: string) => {
      const { error } = await supabase
        .from('admin_invites')
        .update({ status: 'cancelled' })
        .eq('id', inviteId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Invitație anulată');
      queryClient.invalidateQueries({ queryKey: ['admin-invites'] });
    },
    onError: () => {
      toast.error('Eroare la anulare');
    },
  });
}

export function useDeleteInvite() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (inviteId: string) => {
      const res = await supabase.functions.invoke('delete-invite', {
        body: { invite_id: inviteId },
      });

      if (res.error) throw new Error(res.error.message || 'Eroare la ștergere');
      const body = res.data as { success?: boolean; error?: string };
      if (body.error) throw new Error(body.error);
      return body;
    },
    onSuccess: () => {
      toast.success('Invitație ștearsă — utilizatorul a fost eliminat din sistem');
      queryClient.invalidateQueries({ queryKey: ['admin-invites'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'audit-log'] });
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });
}
