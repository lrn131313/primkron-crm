import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { logActivity } from '@/lib/activityLogger';
import { useAuth } from './useAuth';
import { queryKeys } from '@/lib/queryKeys';

// --- Label maps ---

export type CommChannel = 'phone' | 'sms' | 'email' | 'whatsapp' | 'in_person' | 'other';
export type CommDirection = 'inbound' | 'outbound';
export type CommStatus = 'completed' | 'scheduled' | 'failed' | 'no_answer' | 'busy' | 'cancelled';

export const CHANNEL_LABELS: Record<CommChannel, string> = {
  phone: 'Telefon',
  sms: 'SMS',
  email: 'Email',
  whatsapp: 'WhatsApp',
  in_person: 'În persoană',
  other: 'Altele',
};

export const DIRECTION_LABELS: Record<CommDirection, string> = {
  inbound: 'Primit',
  outbound: 'Trimis',
};

export const STATUS_LABELS: Record<CommStatus, string> = {
  completed: 'Finalizat',
  scheduled: 'Programat',
  failed: 'Eșuat',
  no_answer: 'Fără răspuns',
  busy: 'Ocupat',
  cancelled: 'Anulat',
};

export const CHANNELS: { value: CommChannel; label: string }[] = Object.entries(CHANNEL_LABELS).map(
  ([value, label]) => ({ value: value as CommChannel, label })
);

export const DIRECTIONS: { value: CommDirection; label: string }[] = Object.entries(
  DIRECTION_LABELS
).map(([value, label]) => ({ value: value as CommDirection, label }));

export const STATUSES: { value: CommStatus; label: string }[] = Object.entries(STATUS_LABELS).map(
  ([value, label]) => ({ value: value as CommStatus, label })
);

// --- Types ---

export interface CommunicationLog {
  id: string;
  dealership_id: string;
  customer_id: string;
  sale_id: string | null;
  task_id: string | null;
  agent_id: string;
  direction: CommDirection;
  channel: CommChannel;
  subject: string | null;
  body_preview: string | null;
  status: CommStatus;
  started_at: string;
  duration_seconds: number | null;
  is_manual: boolean;
  created_at: string;
  updated_at: string;
  agent: {
    id: string;
    full_name: string;
    avatar_url: string | null;
  } | null;
}

export interface AddLogInput {
  customer_id: string;
  sale_id?: string | null;
  task_id?: string | null;
  direction: CommDirection;
  channel: CommChannel;
  subject?: string;
  body_preview?: string;
  status?: CommStatus;
  started_at?: string;
  duration_seconds?: number | null;
}

export interface UpdateLogInput {
  id: string;
  direction?: CommDirection;
  channel?: CommChannel;
  subject?: string | null;
  body_preview?: string | null;
  status?: CommStatus;
  started_at?: string;
  duration_seconds?: number | null;
}

// --- Hook ---

export function useCommunicationLogs(
  customerId: string | null,
  options?: { saleId?: string | null }
) {
  const { profile } = useAuth();
  const queryClient = useQueryClient();
  const queryKey = ['communication-logs', customerId, options?.saleId ?? null];

  const { data: logs = [], isLoading } = useQuery({
    queryKey,
    queryFn: async () => {
      if (!customerId) return [];
      let query = supabase
        .from('communication_logs')
        .select('*, agent:profiles!communication_logs_agent_id_fkey(id, full_name, avatar_url)')
        .eq('customer_id', customerId)
        .order('started_at', { ascending: false });

      if (options?.saleId) {
        query = query.eq('sale_id', options.saleId);
      }

      const { data, error } = await query;
      if (error) throw error;
      return data as CommunicationLog[];
    },
    enabled: !!customerId,
  });

  const addLog = useMutation({
    mutationFn: async (input: AddLogInput) => {
      if (!profile?.dealership_id || !profile?.id) throw new Error('Date invalide');
      const { data, error } = await supabase
        .from('communication_logs')
        .insert({
          dealership_id: profile.dealership_id,
          agent_id: profile.id,
          customer_id: input.customer_id,
          sale_id: input.sale_id ?? null,
          task_id: input.task_id ?? null,
          direction: input.direction,
          channel: input.channel,
          subject: input.subject || null,
          body_preview: input.body_preview || null,
          status: input.status || 'completed',
          started_at: input.started_at || new Date().toISOString(),
          duration_seconds: input.duration_seconds ?? null,
          is_manual: true,
        })
        .select('*, agent:profiles!communication_logs_agent_id_fkey(id, full_name, avatar_url)')
        .single();
      if (error) throw error;
      return data as CommunicationLog;
    },
    onMutate: async (input) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.communicationLogs });
      const previous = queryClient.getQueryData<CommunicationLog[]>(queryKey);
      const optimistic: CommunicationLog = {
        id: `temp-${Date.now()}`,
        dealership_id: profile?.dealership_id || '',
        customer_id: input.customer_id,
        sale_id: input.sale_id ?? null,
        task_id: input.task_id ?? null,
        agent_id: profile?.id || '',
        direction: input.direction,
        channel: input.channel,
        subject: input.subject || null,
        body_preview: input.body_preview || null,
        status: input.status || 'completed',
        started_at: input.started_at || new Date().toISOString(),
        duration_seconds: input.duration_seconds ?? null,
        is_manual: true,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        agent: profile
          ? { id: profile.id, full_name: profile.full_name || '', avatar_url: null }
          : null,
      };
      queryClient.setQueryData<CommunicationLog[]>(queryKey, (old = []) => [optimistic, ...old]);
      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) queryClient.setQueryData(queryKey, context.previous);
      toast.error('Nu s-a putut înregistra comunicarea.');
    },
    onSuccess: async (newLog) => {
      toast.success('Comunicare înregistrată');
      if (profile?.dealership_id && profile?.id && customerId) {
        const channelLabel = CHANNEL_LABELS[newLog.channel] || newLog.channel;
        const dirLabel = DIRECTION_LABELS[newLog.direction] || newLog.direction;
        await logActivity({
          dealershipId: profile.dealership_id,
          userId: profile.id,
          userName: profile.full_name || 'Utilizator',
          actionType: 'communication_logged',
          entityType: 'communication',
          customerId,
          description: `Comunicare ${dirLabel.toLowerCase()} (${channelLabel})${newLog.subject ? `: ${newLog.subject}` : ''}`,
        });
        queryClient.invalidateQueries({ queryKey: ['customer-activity-log', customerId] });

        // Lead status forward-only: new → contacted
        await supabase
          .from('customers')
          .update({ lead_status: 'contacted' })
          .eq('id', customerId)
          .eq('lead_status', 'new');
        queryClient.invalidateQueries({ queryKey: ['customer'] });
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.communicationLogs });
    },
  });

  const deleteLog = useMutation({
    mutationFn: async (logId: string) => {
      const { data, error } = await supabase
        .from('communication_logs')
        .delete()
        .eq('id', logId)
        .select('id')
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error('Înregistrarea nu a fost găsită');
      return logId;
    },
    onMutate: async (logId) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.communicationLogs });
      const previous = queryClient.getQueryData<CommunicationLog[]>(queryKey);
      queryClient.setQueryData<CommunicationLog[]>(queryKey, (old = []) =>
        old.filter((l) => l.id !== logId)
      );
      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) queryClient.setQueryData(queryKey, context.previous);
      toast.error('Nu s-a putut șterge comunicarea.');
    },
    onSuccess: async () => {
      toast.success('Comunicare ștearsă');
      if (profile?.dealership_id && profile?.id && customerId) {
        await logActivity({
          dealershipId: profile.dealership_id,
          userId: profile.id,
          userName: profile.full_name || 'Utilizator',
          actionType: 'communication_deleted',
          entityType: 'communication',
          customerId,
          description: 'Comunicare ștearsă',
        });
        queryClient.invalidateQueries({ queryKey: ['customer-activity-log', customerId] });
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.communicationLogs });
    },
  });

  const updateLog = useMutation({
    mutationFn: async (input: UpdateLogInput) => {
      const { id, ...updates } = input;
      const { data, error } = await supabase
        .from('communication_logs')
        .update(updates)
        .eq('id', id)
        .select('*, agent:profiles!communication_logs_agent_id_fkey(id, full_name, avatar_url)')
        .single();
      if (error) throw error;
      return data as CommunicationLog;
    },
    onMutate: async (input) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.communicationLogs });
      const previous = queryClient.getQueryData<CommunicationLog[]>(queryKey);
      queryClient.setQueryData<CommunicationLog[]>(queryKey, (old = []) =>
        old.map((l) =>
          l.id === input.id ? { ...l, ...input, updated_at: new Date().toISOString() } : l
        )
      );
      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) queryClient.setQueryData(queryKey, context.previous);
      toast.error('Nu s-a putut actualiza comunicarea.');
    },
    onSuccess: () => {
      toast.success('Comunicare actualizată');
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.communicationLogs });
    },
  });

  return { logs, isLoading, addLog, deleteLog, updateLog };
}
