import type { RealtimeChannel } from '@supabase/supabase-js';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';

export interface AdminActivityRow {
  id: string;
  action_type: string;
  entity_type: string | null;
  description: string | null;
  user_name: string | null;
  created_at: string;
  dealership_id: string | null;
  dealership_name: string | null;
}

export type ActivityFilter = 'highlights' | 'all';

export function useAdminActivityFeed(filter: ActivityFilter = 'highlights') {
  const queryClient = useQueryClient();
  const [connected, setConnected] = useState(true);
  const channelRef = useRef<RealtimeChannel | null>(null);

  const query = useQuery({
    queryKey: ['admin-activity', filter],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('admin_recent_activity', {
        p_filter: filter,
        p_limit: 30,
      });
      if (error) throw error;
      return (data ?? []) as unknown as AdminActivityRow[];
    },
    staleTime: 15_000,
    refetchInterval: connected ? false : 30_000,
  });

  useEffect(() => {
    const channel = supabase
      .channel('admin-activity')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'activity_log' }, () => {
        // Invalidate to re-fetch with proper joins + filter
        queryClient.invalidateQueries({ queryKey: ['admin-activity'] });
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') setConnected(true);
        else if (status === 'CHANNEL_ERROR' || status === 'CLOSED') setConnected(false);
      });

    channelRef.current = channel;
    return () => {
      channel.unsubscribe();
      channelRef.current = null;
    };
  }, [queryClient]);

  return { ...query, connected };
}
