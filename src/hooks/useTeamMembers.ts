import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';
import { queryKeys } from '@/lib/queryKeys';
import { useAuth } from './useAuth';

type AppRole = Database['public']['Enums']['app_role'];

export interface TeamMember {
  id: string;
  first_name: string | null;
  last_name: string | null;
  full_name: string;
  email: string;
  avatar_url: string | null;
  phone: string | null;
  position: string | null;
  is_active: boolean;
  role: AppRole | null;
  created_at: string | null;
  last_login: string | null;
}

interface UseTeamMembersOptions {
  enabled?: boolean;
}

export function useTeamMembers(includeInactive = false, options?: UseTeamMembersOptions) {
  const { profile } = useAuth();
  const externalEnabled = options?.enabled ?? true;

  const {
    data: members = [],
    isLoading,
    refetch,
  } = useQuery({
    queryKey: ['team-members', profile?.dealership_id, includeInactive],
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      if (!profile?.dealership_id) return [];

      // First get all profiles
      let query = supabase
        .from('profiles')
        .select(
          'id, first_name, last_name, full_name, email, avatar_url, phone, position, is_active, created_at, last_login'
        )
        .eq('dealership_id', profile.dealership_id)
        .order('full_name');

      if (!includeInactive) {
        query = query.eq('is_active', true);
      }

      const { data: profiles, error: profilesError } = await query;

      if (profilesError) throw profilesError;
      if (!profiles || profiles.length === 0) return [];

      // Get roles for all users
      const userIds = profiles.map((p) => p.id);
      const { data: roles, error: rolesError } = await supabase
        .from('user_roles')
        .select('user_id, role')
        .in('user_id', userIds);

      if (rolesError) {
        console.error('Error fetching roles:', rolesError);
      }

      // Map roles to profiles
      const rolesMap = new Map(roles?.map((r) => [r.user_id, r.role]) || []);

      return profiles.map((p) => ({
        ...p,
        is_active: p.is_active ?? true,
        role: rolesMap.get(p.id) || null,
      })) as TeamMember[];
    },
    enabled: externalEnabled && !!profile?.dealership_id,
  });

  return { members, isLoading, refetch };
}
