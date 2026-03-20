import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { queryKeys } from '@/lib/queryKeys';
import type { EmailFilter, EmailThread } from '@/types/email';

export function useEmailThreads(accountId: string | undefined, filter: EmailFilter = 'inbox') {
  const queryClient = useQueryClient();
  const { user, dealershipId } = useAuth();

  const threadsQuery = useQuery({
    queryKey: queryKeys.emailThreads(accountId || '', filter),
    queryFn: async () => {
      let query = supabase
        .from('email_threads')
        .select(`
          *,
          email_thread_user_state!left(is_read, is_starred, is_archived),
          customer:customers!left(first_name, last_name)
        `)
        .order('last_message_at', { ascending: false })
        .limit(50);

      if (accountId) {
        query = query.eq('account_id', accountId);
      }

      const { data, error } = await query;
      if (error) throw error;

      // Map joined data
      return (data || []).map((t: any) => ({
        ...t,
        user_state: Array.isArray(t.email_thread_user_state)
          ? t.email_thread_user_state[0] || null
          : t.email_thread_user_state || null,
        customer: t.customer || null,
      })) as EmailThread[];
    },
    enabled: !!accountId,
  });

  // Filter client-side based on user_state
  const filteredThreads = (threadsQuery.data || []).filter((t) => {
    const state = t.user_state;
    switch (filter) {
      case 'inbox':
        return !state?.is_archived;
      case 'starred':
        return state?.is_starred;
      case 'archived':
        return state?.is_archived;
      default:
        return true;
    }
  });

  const markAsRead = useMutation({
    mutationFn: async (threadId: string) => {
      if (!user?.id || !dealershipId) throw new Error('Not authenticated');
      const { error } = await supabase
        .from('email_thread_user_state')
        .upsert({
          thread_id: threadId,
          user_id: user.id,
          dealership_id: dealershipId,
          is_read: true,
          last_read_at: new Date().toISOString(),
        });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.emailThreads(accountId || '', filter) });
      queryClient.invalidateQueries({ queryKey: queryKeys.emailUnread(dealershipId || '') });
    },
  });

  const toggleStar = useMutation({
    mutationFn: async ({ threadId, starred }: { threadId: string; starred: boolean }) => {
      if (!user?.id || !dealershipId) throw new Error('Not authenticated');
      const { error } = await supabase
        .from('email_thread_user_state')
        .upsert({
          thread_id: threadId,
          user_id: user.id,
          dealership_id: dealershipId,
          is_starred: starred,
        });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.emailThreads(accountId || '', filter) });
    },
  });

  const toggleArchive = useMutation({
    mutationFn: async ({ threadId, archived }: { threadId: string; archived: boolean }) => {
      if (!user?.id || !dealershipId) throw new Error('Not authenticated');
      const { error } = await supabase
        .from('email_thread_user_state')
        .upsert({
          thread_id: threadId,
          user_id: user.id,
          dealership_id: dealershipId,
          is_archived: archived,
        });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.emailThreads(accountId || '', filter) });
    },
  });

  return {
    threads: filteredThreads,
    threadsLoading: threadsQuery.isLoading,
    markAsRead: markAsRead.mutate,
    toggleStar: toggleStar.mutate,
    toggleArchive: toggleArchive.mutate,
  };
}

export function useEmailUnread(dealershipId: string | undefined) {
  const query = useQuery({
    queryKey: queryKeys.emailUnread(dealershipId || ''),
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_email_unread_count');
      if (error) throw error;
      return (data as number) || 0;
    },
    enabled: !!dealershipId,
    refetchInterval: 30000,
  });

  return { unreadCount: query.data || 0 };
}
