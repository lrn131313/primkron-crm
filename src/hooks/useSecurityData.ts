import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';

interface SessionRow {
  session_id: string;
  created_at: string;
  updated_at: string;
  ip: string | null;
  user_agent: string | null;
  aal: string;
  is_current: boolean;
}

interface LoginHistoryRow {
  id: string;
  action: string;
  created_at: string;
  ip_address: string | null;
  provider: string | null;
}

export function useSessions() {
  return useQuery({
    queryKey: queryKeys.mySessions,
    queryFn: async () => {
      const { data, error } = await supabase.rpc(
        'get_my_sessions' as string
      );
      if (error) throw error;
      return (data as unknown as SessionRow[]) || [];
    },
    staleTime: 30_000,
  });
}

export function useLoginHistory() {
  return useQuery({
    queryKey: queryKeys.myLoginHistory,
    queryFn: async () => {
      const { data, error } = await supabase.rpc(
        'get_my_login_history' as string
      );
      if (error) throw error;
      return (data as unknown as LoginHistoryRow[]) || [];
    },
    staleTime: 60_000,
  });
}
