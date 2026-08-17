import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { aratEroarea } from '@/lib/aratEroarea';
import { queryKeys } from '@/lib/queryKeys';
import { mergeThresholds } from '@/lib/stagnation';

export function useStagnationThresholds() {
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;

  const query = useQuery({
    queryKey: queryKeys.stagnationThresholds(dealershipId),
    queryFn: async () => {
      if (!dealershipId) return mergeThresholds(null);

      const { data, error } = await supabase
        .from('dealerships')
        .select('pipeline_stagnation_thresholds')
        .eq('id', dealershipId)
        .single();

      if (error) throw error;
      return mergeThresholds(data?.pipeline_stagnation_thresholds as Record<string, number> | null);
    },
    enabled: !!dealershipId,
    staleTime: 5 * 60 * 1000,
  });

  return {
    thresholds: query.data ?? mergeThresholds(null),
    isLoading: query.isLoading,
  };
}

export function useUpdateStagnationThresholds() {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (thresholds: Record<string, number>) => {
      if (!profile?.dealership_id) throw new Error('No dealership');

      const { error } = await supabase
        .from('dealerships')
        .update({ pipeline_stagnation_thresholds: thresholds })
        .eq('id', profile.dealership_id);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.stagnationThresholds(profile?.dealership_id),
      });
      toast.success('Pragurile de stagnare au fost salvate');
    },
    onError: (error) => {
      aratEroarea(error, 'Eroare la salvarea pragurilor');
    },
  });
}
