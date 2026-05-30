import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export interface AdminMemberDetail {
  profile: {
    id: string;
    dealership_id: string | null;
    email: string | null;
    full_name: string | null;
    first_name: string | null;
    last_name: string | null;
    phone: string | null;
    avatar_url: string | null;
    position: string | null;
    is_active: boolean;
    last_login: string | null;
    created_at: string;
    created_by: string | null;
    language: string | null;
  };
  roles: string[];
  login_history: Array<{
    id: string;
    action: string | null;
    ip_address: string | null;
    user_agent: string | null;
    created_at: string;
  }>;
}

export function useAdminMemberDetail(userId: string | undefined) {
  return useQuery({
    queryKey: ['admin-member-detail', userId],
    queryFn: async () => {
      if (!userId) throw new Error('no user id');
      const { data, error } = await supabase.rpc('admin_member_detail', { p_user_id: userId });
      if (error) throw error;
      return data as unknown as AdminMemberDetail;
    },
    enabled: !!userId,
    staleTime: 30_000,
  });
}
