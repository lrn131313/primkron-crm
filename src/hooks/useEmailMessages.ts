import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';
import type { Email } from '@/types/email';

export function useEmailMessages(threadId: string | undefined) {
  const queryClient = useQueryClient();

  const messagesQuery = useQuery({
    queryKey: queryKeys.emailMessages(threadId || ''),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('emails')
        .select(`
          *,
          email_attachments(*)
        `)
        .eq('thread_id', threadId!)
        .order('created_at', { ascending: true });
      if (error) throw error;
      return (data || []).map((e: any) => ({
        ...e,
        attachments: e.email_attachments || [],
      })) as Email[];
    },
    enabled: !!threadId,
  });

  return {
    messages: messagesQuery.data || [],
    messagesLoading: messagesQuery.isLoading,
    refetch: messagesQuery.refetch,
  };
}
