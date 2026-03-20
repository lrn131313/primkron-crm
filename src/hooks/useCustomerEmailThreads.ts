import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';
import type { EmailThread } from '@/types/email';

export function useCustomerEmailThreads(customerId: string | undefined) {
  return useQuery({
    queryKey: ['customer-email-threads', customerId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('email_threads')
        .select('id, subject, last_message_at, message_count, created_at')
        .eq('customer_id', customerId!)
        .order('last_message_at', { ascending: false })
        .limit(20);
      if (error) throw error;
      return data as Pick<EmailThread, 'id' | 'subject' | 'last_message_at' | 'message_count' | 'created_at'>[];
    },
    enabled: !!customerId,
  });
}
