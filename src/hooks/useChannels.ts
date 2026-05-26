import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { useTeamMembers } from '@/hooks/useTeamMembers';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';

/* ── Types ── */

export interface TeamChannel {
  id: string;
  type: 'announcements' | 'general' | 'private';
  name: string | null;
  created_at: string;
  last_message_at: string | null;
  last_message_preview: string | null;
  unread_count: number;
  member_ids: string[];
}

export interface TeamMemberContact {
  id: string;
  full_name: string;
  avatar_url: string | null;
  is_active: boolean;
}

/* ── Hook ── */

export function useChannels() {
  const { dealershipId, profile, role } = useAuth();
  const queryClient = useQueryClient();
  const { members } = useTeamMembers();
  const isEnabled = !!dealershipId && !!profile?.id;

  // Fetch channels via RPC — no PostgREST embed
  const { data: channels = [], isLoading: channelsLoading } = useQuery({
    queryKey: queryKeys.teamChannels(dealershipId || ''),
    queryFn: async (): Promise<TeamChannel[]> => {
      const { data, error } = await supabase.rpc('get_my_channels', {
        p_dealership_id: dealershipId!,
      });
      if (error) throw error;
      return (data || []).map((ch) => ({
        ...ch,
        type: ch.type as TeamChannel['type'],
        member_ids: ch.member_ids || [],
        unread_count: Number(ch.unread_count) || 0,
      }));
    },
    enabled: isEnabled,
    staleTime: 60_000,
  });

  // Open or create private channel
  const openPrivateChannelMutation = useMutation({
    mutationFn: async (otherUserId: string): Promise<string> => {
      if (!dealershipId) throw new Error('No dealership');
      const { data, error } = await supabase.rpc('get_or_create_private_channel', {
        p_other_user_id: otherUserId,
        p_dealership_id: dealershipId,
      });
      if (error) throw error;
      return data as string;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.teamChannels(dealershipId || ''),
      });
    },
  });

  const openPrivateChannel = useCallback(
    (otherUserId: string) => openPrivateChannelMutation.mutateAsync(otherUserId),
    [openPrivateChannelMutation.mutateAsync]
  );

  // Contacts: active team members except current user (W5: memoized)
  const contacts: TeamMemberContact[] = useMemo(
    () =>
      (members || [])
        .filter((m) => m.id !== profile?.id && m.is_active)
        .map((m) => ({
          id: m.id,
          full_name: m.full_name,
          avatar_url: m.avatar_url,
          is_active: m.is_active,
        })),
    [members, profile?.id]
  );

  return {
    channels,
    channelsLoading,
    contacts,
    openPrivateChannel,
    isOwner: role === 'owner' || role === 'saas_admin',
  };
}
