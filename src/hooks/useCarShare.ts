import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';

export function useCarShare(carId: string | undefined) {
  const queryClient = useQueryClient();

  // Get existing shares for this car
  const sharesQuery = useQuery({
    queryKey: queryKeys.carShares(carId),
    queryFn: async ({ signal }) => {
      const { data, error } = await supabase
        .from('car_shares')
        .select('*')
        .eq('car_id', carId!)
        .eq('is_active', true)
        .abortSignal(signal)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!carId,
  });

  // Create a new share link
  const createShare = useMutation({
    mutationFn: async (params: { carId: string; expiresInDays?: number }) => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      const { data: profile } = await supabase
        .from('profiles')
        .select('dealership_id')
        .eq('id', user!.id)
        .single();

      const expiresAt = params.expiresInDays
        ? new Date(Date.now() + params.expiresInDays * 86400000).toISOString()
        : null;

      const { data, error } = await supabase
        .from('car_shares')
        .insert({
          dealership_id: profile!.dealership_id,
          car_id: params.carId,
          created_by: user!.id,
          expires_at: expiresAt,
        })
        .select('token')
        .single();
      if (error) throw error;
      return data.token;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.carShares(carId) });
    },
  });

  // Deactivate a share
  const deactivateShare = useMutation({
    mutationFn: async (shareId: string) => {
      const { error } = await supabase
        .from('car_shares')
        .update({ is_active: false })
        .eq('id', shareId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.carShares(carId) });
      toast.success('Link dezactivat');
    },
  });

  return {
    shares: sharesQuery.data || [],
    sharesLoading: sharesQuery.isLoading,
    createShare: createShare.mutateAsync,
    isCreating: createShare.isPending,
    deactivateShare: deactivateShare.mutate,
  };
}
