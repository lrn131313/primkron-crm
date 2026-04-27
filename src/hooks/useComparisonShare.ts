import { useMutation } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

interface CreateShareParams {
  carIds: string[];
  expiresInDays?: number;
  label?: string | null;
}

export function useComparisonShare() {
  const createShare = useMutation({
    mutationFn: async ({
      carIds,
      expiresInDays = 14,
      label = null,
    }: CreateShareParams): Promise<string> => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error('Sesiune expirată — autentifică-te din nou');

      const { data: profile } = await supabase
        .from('profiles')
        .select('dealership_id')
        .eq('id', user.id)
        .single();
      if (!profile?.dealership_id) throw new Error('Nu s-a găsit dealership-ul');

      const expiresAt = expiresInDays
        ? new Date(Date.now() + expiresInDays * 86_400_000).toISOString()
        : null;

      const { data, error } = await supabase
        .from('comparison_shares')
        .insert({
          dealership_id: profile.dealership_id,
          created_by: user.id,
          car_ids: carIds,
          expires_at: expiresAt,
          label,
        })
        .select('token')
        .single();
      if (error) throw error;
      return data.token;
    },
  });

  return {
    createShare: createShare.mutateAsync,
    isCreating: createShare.isPending,
  };
}
