import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';

export interface Branch {
  id: string;
  dealership_id: string;
  name: string;
  code: string | null;
  address: string | null;
  city: string | null;
  county: string | null;
  phone: string | null;
  email: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface BranchFormData {
  name: string;
  code?: string | null;
  address?: string | null;
  city?: string | null;
  county?: string | null;
  phone?: string | null;
  email?: string | null;
  is_active?: boolean;
}

// Fetch all branches for current dealership
export const useBranches = () => {
  const { profile } = useAuth();

  return useQuery({
    queryKey: ['branches', profile?.dealership_id],
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      if (!profile?.dealership_id) return [];

      const { data, error } = await supabase
        .from('branches' as never)
        .select('*')
        .eq('dealership_id', profile.dealership_id)
        .order('name');

      if (error) throw error;
      return (data ?? []) as unknown as Branch[];
    },
    enabled: !!profile?.dealership_id,
  });
};

// Only active branches
export const useActiveBranches = () => {
  const { data: branches, ...rest } = useBranches();
  return {
    data: branches?.filter((b) => b.is_active) ?? [],
    ...rest,
  };
};

// Current user's default branch
export const useDefaultBranch = () => {
  const { profile } = useAuth();
  const { data: branches } = useBranches();

  const defaultBranchId = (profile as unknown as Record<string, unknown> | null)
    ?.default_branch_id as string | null;

  const defaultBranch = branches?.find((b) => b.id === defaultBranchId) ?? null;

  return { defaultBranchId, defaultBranch };
};

// Create branch
export const useCreateBranch = () => {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (data: BranchFormData) => {
      if (!profile?.dealership_id) throw new Error('Nu ești asociat cu un dealership');

      const { data: result, error } = await supabase
        .from('branches' as never)
        .insert([{ dealership_id: profile.dealership_id, ...data }] as never)
        .select()
        .single();

      if (error) throw error;
      return result as unknown as Branch;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.branches() });
      toast.success('Punct de lucru adăugat');
    },
    onError: (error) => {
      console.error('Create branch error:', error);
      toast.error('Eroare la adăugarea punctului de lucru');
    },
  });
};

// Update branch
export const useUpdateBranch = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, ...data }: BranchFormData & { id: string }) => {
      const { error } = await supabase
        .from('branches' as never)
        .update(data as never)
        .eq('id', id);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.branches() });
      toast.success('Punct de lucru actualizat');
    },
    onError: (error) => {
      console.error('Update branch error:', error);
      toast.error('Eroare la actualizarea punctului de lucru');
    },
  });
};

// Delete branch
export const useDeleteBranch = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('branches' as never)
        .delete()
        .eq('id', id);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.branches() });
      toast.success('Punct de lucru șters');
    },
    onError: (error) => {
      console.error('Delete branch error:', error);
      toast.error('Eroare la ștergerea punctului de lucru');
    },
  });
};
