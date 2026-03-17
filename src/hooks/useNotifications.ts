import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';
import { queryKeys } from '@/lib/queryKeys';

type Notification = Database['public']['Tables']['notifications']['Row'];

export function useNotifications() {
  const { profile, role } = useAuth();
  const queryClient = useQueryClient();

  const isSaasAdmin = role === 'saas_admin';
  const isEnabled = !!profile?.id && !isSaasAdmin;

  const { data: notifications = [], isLoading } = useQuery({
    queryKey: ['notifications', profile?.id],
    queryFn: async () => {
      if (!profile?.id) return [];
      const { data, error } = await supabase
        .from('notifications')
        .select('*')
        .eq('user_id', profile.id)
        .order('created_at', { ascending: false })
        .limit(30);
      if (error) throw error;
      return data as Notification[];
    },
    enabled: isEnabled,
  });

  // Separate unread count query — accurate even with large notification lists
  const { data: unreadCount = 0 } = useQuery({
    queryKey: ['notifications-unread-count', profile?.id],
    queryFn: async () => {
      if (!profile?.id) return 0;
      const { count, error } = await supabase
        .from('notifications')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', profile.id)
        .eq('is_read', false);
      if (error) throw error;
      return count ?? 0;
    },
    enabled: isEnabled,
  });

  // Supabase realtime subscription for new notifications
  useEffect(() => {
    if (!isEnabled || !profile?.id) return;

    const channel = supabase
      .channel(`notifications-${profile.id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${profile.id}`,
        },
        () => {
          queryClient.invalidateQueries({ queryKey: ['notifications', profile.id] });
          queryClient.invalidateQueries({ queryKey: ['notifications-unread-count', profile.id] });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [isEnabled, profile?.id, queryClient]);

  const markAsReadMutation = useMutation({
    mutationFn: async (notificationId: string) => {
      const { error } = await supabase
        .from('notifications')
        .update({ is_read: true, read_at: new Date().toISOString() })
        .eq('id', notificationId);
      if (error) throw error;
    },
    onMutate: async (notificationId: string) => {
      await queryClient.cancelQueries({ queryKey: ['notifications', profile?.id] });
      await queryClient.cancelQueries({ queryKey: ['notifications-unread-count', profile?.id] });

      const previousNotifications = queryClient.getQueryData<Notification[]>([
        'notifications',
        profile?.id,
      ]);
      const previousUnreadCount = queryClient.getQueryData<number>([
        'notifications-unread-count',
        profile?.id,
      ]);

      queryClient.setQueryData<Notification[]>(['notifications', profile?.id], (old) =>
        old?.map((n) =>
          n.id === notificationId ? { ...n, is_read: true, read_at: new Date().toISOString() } : n
        )
      );

      queryClient.setQueryData<number>(['notifications-unread-count', profile?.id], (old) =>
        old != null && old > 0 ? old - 1 : 0
      );

      return { previousNotifications, previousUnreadCount };
    },
    onError: (_err, _id, context) => {
      if (context?.previousNotifications !== undefined) {
        queryClient.setQueryData(['notifications', profile?.id], context.previousNotifications);
      }
      if (context?.previousUnreadCount !== undefined) {
        queryClient.setQueryData(
          ['notifications-unread-count', profile?.id],
          context.previousUnreadCount
        );
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications', profile?.id] });
      queryClient.invalidateQueries({ queryKey: ['notifications-unread-count', profile?.id] });
    },
  });

  const dismissMutation = useMutation({
    mutationFn: async (notificationId: string) => {
      const { error } = await supabase.from('notifications').delete().eq('id', notificationId);
      if (error) throw error;
    },
    onMutate: async (notificationId: string) => {
      await queryClient.cancelQueries({ queryKey: ['notifications', profile?.id] });
      await queryClient.cancelQueries({ queryKey: ['notifications-unread-count', profile?.id] });

      const previousNotifications = queryClient.getQueryData<Notification[]>([
        'notifications',
        profile?.id,
      ]);
      const previousUnreadCount = queryClient.getQueryData<number>([
        'notifications-unread-count',
        profile?.id,
      ]);

      const dismissedNotification = previousNotifications?.find((n) => n.id === notificationId);

      queryClient.setQueryData<Notification[]>(['notifications', profile?.id], (old) =>
        old?.filter((n) => n.id !== notificationId)
      );

      if (dismissedNotification && !dismissedNotification.is_read) {
        queryClient.setQueryData<number>(['notifications-unread-count', profile?.id], (old) =>
          old != null && old > 0 ? old - 1 : 0
        );
      }

      return { previousNotifications, previousUnreadCount };
    },
    onError: (_err, _id, context) => {
      if (context?.previousNotifications !== undefined) {
        queryClient.setQueryData(['notifications', profile?.id], context.previousNotifications);
      }
      if (context?.previousUnreadCount !== undefined) {
        queryClient.setQueryData(
          ['notifications-unread-count', profile?.id],
          context.previousUnreadCount
        );
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications', profile?.id] });
      queryClient.invalidateQueries({ queryKey: ['notifications-unread-count', profile?.id] });
    },
  });

  const markAllAsReadMutation = useMutation({
    mutationFn: async () => {
      if (!profile?.id) return;
      const { error } = await supabase
        .from('notifications')
        .update({ is_read: true, read_at: new Date().toISOString() })
        .eq('user_id', profile.id)
        .eq('is_read', false);
      if (error) throw error;
    },
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: ['notifications', profile?.id] });
      await queryClient.cancelQueries({ queryKey: ['notifications-unread-count', profile?.id] });

      const previousNotifications = queryClient.getQueryData<Notification[]>([
        'notifications',
        profile?.id,
      ]);
      const previousUnreadCount = queryClient.getQueryData<number>([
        'notifications-unread-count',
        profile?.id,
      ]);

      queryClient.setQueryData<Notification[]>(['notifications', profile?.id], (old) =>
        old?.map((n) =>
          n.is_read ? n : { ...n, is_read: true, read_at: new Date().toISOString() }
        )
      );

      queryClient.setQueryData<number>(['notifications-unread-count', profile?.id], 0);

      return { previousNotifications, previousUnreadCount };
    },
    onError: (_err, _vars, context) => {
      if (context?.previousNotifications !== undefined) {
        queryClient.setQueryData(['notifications', profile?.id], context.previousNotifications);
      }
      if (context?.previousUnreadCount !== undefined) {
        queryClient.setQueryData(
          ['notifications-unread-count', profile?.id],
          context.previousUnreadCount
        );
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications', profile?.id] });
      queryClient.invalidateQueries({ queryKey: ['notifications-unread-count', profile?.id] });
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
  };
}
