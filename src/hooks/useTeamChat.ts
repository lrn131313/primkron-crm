import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';
import { useTeamMembers } from '@/hooks/useTeamMembers';

export interface TeamChannel {
  id: string;
  dealership_id: string;
  type: 'announcements' | 'general' | 'private';
  name: string | null;
  created_at: string;
  member_ids?: string[];
}

export interface TeamMemberContact {
  id: string;
  full_name: string;
  avatar_url: string | null;
  is_active: boolean;
}

export function useTeamChat() {
  const { dealershipId, profile, role } = useAuth();
  const queryClient = useQueryClient();
  const { members } = useTeamMembers();
  const [typingUsers, setTypingUsers] = useState<Record<string, { name: string; at: number }>>({});
  const typingChannelRef = useRef<string | null>(null);
  const isEnabled = !!dealershipId && !!profile?.id;

  // Fetch all channels user is member of
  const { data: channels = [], isLoading: channelsLoading } = useQuery({
    queryKey: queryKeys.teamChannels(dealershipId || ''),
    queryFn: async (): Promise<TeamChannel[]> => {
      const { data, error } = await supabase
        .from('team_channels')
        .select('*, team_channel_members(user_id)')
        .eq('dealership_id', dealershipId!)
        .order('type', { ascending: true })
        .order('created_at', { ascending: true });
      if (error) throw error;
      return (data || []).map((ch: Record<string, unknown>) => ({
        ...ch,
        member_ids: ((ch.team_channel_members as { user_id: string }[]) || []).map(
          (m) => m.user_id
        ),
        team_channel_members: undefined,
      })) as TeamChannel[];
    },
    enabled: isEnabled,
    staleTime: 30_000,
  });

  // Send message mutation
  const sendMessageMutation = useMutation({
    mutationFn: async ({
      channelId,
      content,
      replyToId,
      attachmentUrl,
      attachmentType,
      attachmentName,
      attachmentSizeBytes,
      mentionUserIds,
    }: {
      channelId: string;
      content: string;
      replyToId?: string;
      attachmentUrl?: string;
      attachmentType?: string;
      attachmentName?: string;
      attachmentSizeBytes?: number;
      mentionUserIds?: string[];
    }) => {
      const messageId = crypto.randomUUID();

      const { error: msgError } = await supabase.from('team_messages').insert({
        id: messageId,
        channel_id: channelId,
        sender_id: profile!.id,
        dealership_id: dealershipId!,
        content,
        reply_to_id: replyToId || null,
        attachment_url: attachmentUrl || null,
        attachment_type: attachmentType || null,
        attachment_name: attachmentName || null,
        attachment_size_bytes: attachmentSizeBytes || null,
      });
      if (msgError) throw msgError;

      if (mentionUserIds && mentionUserIds.length > 0) {
        const mentionRows = mentionUserIds.map((userId) => ({
          message_id: messageId,
          user_id: userId,
          dealership_id: dealershipId!,
        }));
        const { error: mentionError } = await supabase
          .from('team_message_mentions')
          .insert(mentionRows);
        if (mentionError) throw mentionError;
      }

      return messageId;
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.teamMessages(variables.channelId),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.teamUnread(dealershipId || ''),
      });
    },
  });

  // Delete message (soft-delete via RPC — own messages or owner can delete any)
  const deleteMessageMutation = useMutation({
    mutationFn: async ({ messageId, channelId }: { messageId: string; channelId: string }) => {
      const { error } = await supabase.rpc('delete_team_message', {
        p_message_id: messageId,
      });
      if (error) throw error;
      return channelId;
    },
    onSuccess: (channelId) => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.teamMessages(channelId),
      });
    },
  });

  // Open or create private channel
  const openPrivateChannel = useCallback(
    async (otherUserId: string): Promise<string> => {
      const { data, error } = await supabase.rpc('get_or_create_private_channel', {
        p_other_user_id: otherUserId,
        p_dealership_id: dealershipId!,
      });
      if (error) throw error;
      queryClient.invalidateQueries({
        queryKey: queryKeys.teamChannels(dealershipId || ''),
      });
      return data as string;
    },
    [dealershipId, queryClient]
  );

  // Typing indicator: send broadcast
  const sendTypingIndicator = useCallback(
    (channelId: string) => {
      if (!profile?.id) return;
      const channel = supabase.channel(`typing_${channelId}`);
      channel.send({
        type: 'broadcast',
        event: 'typing',
        payload: { userId: profile.id, fullName: profile.full_name || 'Utilizator' },
      });
    },
    [profile]
  );

  // Subscribe to typing indicators for a channel
  const subscribeTyping = useCallback(
    (channelId: string) => {
      if (typingChannelRef.current === channelId) return;

      if (typingChannelRef.current) {
        supabase.removeChannel(supabase.channel(`typing_${typingChannelRef.current}`));
      }

      typingChannelRef.current = channelId;
      const channel = supabase.channel(`typing_${channelId}`);
      channel
        .on('broadcast', { event: 'typing' }, ({ payload }) => {
          if (payload.userId === profile?.id) return;
          setTypingUsers((prev) => ({
            ...prev,
            [payload.userId]: { name: payload.fullName, at: Date.now() },
          }));
          setTimeout(() => {
            setTypingUsers((prev) => {
              const entry = prev[payload.userId];
              if (entry && Date.now() - entry.at >= 2900) {
                const { [payload.userId]: _, ...rest } = prev;
                return rest;
              }
              return prev;
            });
          }, 3000);
        })
        .subscribe();
    },
    [profile?.id]
  );

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (typingChannelRef.current) {
        supabase.removeChannel(supabase.channel(`typing_${typingChannelRef.current}`));
      }
    };
  }, []);

  // Contact list: all active team members except current user
  const contacts: TeamMemberContact[] = (members || [])
    .filter((m) => m.id !== profile?.id && m.is_active)
    .map((m) => ({
      id: m.id,
      full_name: m.full_name,
      avatar_url: m.avatar_url,
      is_active: m.is_active,
    }));

  return {
    channels,
    channelsLoading,
    contacts,
    typingUsers: Object.entries(typingUsers).map(([userId, { name }]) => ({ userId, name })),
    sendMessage: sendMessageMutation.mutateAsync,
    isSending: sendMessageMutation.isPending,
    deleteMessage: deleteMessageMutation.mutateAsync,
    openPrivateChannel,
    sendTypingIndicator,
    subscribeTyping,
    isOwner: role === 'owner' || role === 'saas_admin',
  };
}
