import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';
import { queryKeys } from '@/lib/queryKeys';

type Notification = Database['public']['Tables']['notifications']['Row'];

const NOTIFICATION_LIMIT = 15;

/**
 * Single source of truth for the in-app notification feed.
 *
 * - One query: latest 15 notifications ordered desc.
 * - `unreadCount` is derived from the list — no separate count query, no
 *   list/badge drift.
 * - Realtime subscribes to INSERT/UPDATE/DELETE so cross-tab and cross-device
 *   read state stays in sync.
 * - All mutations route through SECURITY DEFINER RPCs that re-check
 *   `auth.uid() = user_id` server-side (defense in depth — INV-54).
 */
export function useNotifications() {
  const { profile, role } = useAuth();
  const queryClient = useQueryClient();

  const isEnabled = !!profile?.id && role !== 'saas_admin';
  const queryKey = queryKeys.notifications(profile?.id);

  const { data: notifications = [], isLoading } = useQuery({
    queryKey,
    queryFn: async () => {
      if (!profile?.id) return [];
      const { data, error } = await supabase
        .from('notifications')
        .select('*')
        .eq('user_id', profile.id)
        .order('created_at', { ascending: false })
        .limit(NOTIFICATION_LIMIT);
      if (error) throw error;
      return data ?? [];
    },
    enabled: isEnabled,
    staleTime: 60_000,
  });

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  // Realtime: any change to this user's rows invalidates the list.
  useEffect(() => {
    if (!isEnabled || !profile?.id) return;

    const channel = supabase
      .channel(`notifications-${profile.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${profile.id}`,
        },
        () => {
          queryClient.invalidateQueries({ queryKey });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [isEnabled, profile?.id, queryClient, queryKey]);

  const markAsReadMutation = useMutation({
    mutationFn: async (notificationId: string) => {
      const { error } = await supabase.rpc('mark_notifications_read', {
        p_ids: [notificationId],
      });
      if (error) throw error;
    },
    onMutate: async (notificationId: string) => {
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<Notification[]>(queryKey);
      const now = new Date().toISOString();
      queryClient.setQueryData<Notification[]>(queryKey, (old) =>
        old?.map((n) => (n.id === notificationId ? { ...n, is_read: true, read_at: now } : n))
      );
      return { previous };
    },
    onError: (_err, _id, context) => {
      if (context?.previous !== undefined) {
        queryClient.setQueryData(queryKey, context.previous);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey });
    },
  });

  const markAllAsReadMutation = useMutation({
    mutationFn: async () => {
      if (!profile?.id) {
        throw new Error('Not authenticated');
      }
      const unreadIds = notifications.filter((n) => !n.is_read).map((n) => n.id);
      if (unreadIds.length === 0) return 0;
      const { error } = await supabase.rpc('mark_notifications_read', {
        p_ids: unreadIds,
      });
      if (error) throw error;
      return unreadIds.length;
    },
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<Notification[]>(queryKey);
      const now = new Date().toISOString();
      queryClient.setQueryData<Notification[]>(queryKey, (old) =>
        old?.map((n) => (n.is_read ? n : { ...n, is_read: true, read_at: now }))
      );
      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous !== undefined) {
        queryClient.setQueryData(queryKey, context.previous);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey });
    },
  });

  const dismissMutation = useMutation({
    mutationFn: async (notificationId: string) => {
      const { error } = await supabase.rpc('dismiss_notifications', {
        p_ids: [notificationId],
      });
      if (error) throw error;
    },
    onMutate: async (notificationId: string) => {
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<Notification[]>(queryKey);
      queryClient.setQueryData<Notification[]>(queryKey, (old) =>
        old?.filter((n) => n.id !== notificationId)
      );
      return { previous };
    },
    onError: (_err, _id, context) => {
      if (context?.previous !== undefined) {
        queryClient.setQueryData(queryKey, context.previous);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey });
    },
  });

  return {
    notifications,
    unreadCount,
    isLoading,
    markAsRead: markAsReadMutation.mutate,
    markAllAsRead: markAllAsReadMutation.mutate,
    dismiss: dismissMutation.mutate,
    isMarkingAsRead: markAsReadMutation.isPending,
    isMarkingAllAsRead: markAllAsReadMutation.isPending,
    isDismissing: dismissMutation.isPending,
  };
}
