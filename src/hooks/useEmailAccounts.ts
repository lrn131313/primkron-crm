import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { queryKeys } from '@/lib/queryKeys';
import type { EmailAccount } from '@/types/email';

export function useEmailAccounts(dealershipId: string | undefined) {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const accountsQuery = useQuery({
    queryKey: queryKeys.emailAccounts(dealershipId || ''),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('email_accounts')
        .select('*')
        .order('is_primary', { ascending: false })
        .order('created_at');
      if (error) throw error;
      return data as EmailAccount[];
    },
    enabled: !!dealershipId,
  });

  const myAccount = accountsQuery.data?.find((a) => a.user_id === user?.id);

  const primaryAccount = accountsQuery.data?.find((a) => a.is_primary);

  const createAccountMutation = useMutation({
    mutationFn: async (params: {
      email_handle: string;
      display_name: string;
      user_id?: string;
      is_primary?: boolean;
    }) => {
      const { data, error } = await supabase
        .from('email_accounts')
        .insert({
          dealership_id: dealershipId!,
          email_handle: params.email_handle,
          display_name: params.display_name,
          user_id: params.user_id || null,
          is_primary: params.is_primary || false,
        })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.emailAccounts(dealershipId || '') });
      toast.success('Cont email creat!');
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Eroare la crearea contului');
    },
  });

  const updateAccountMutation = useMutation({
    mutationFn: async (params: { id: string; display_name?: string; is_active?: boolean }) => {
      const { id, ...updates } = params;
      const { error } = await supabase
        .from('email_accounts')
        .update(updates)
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.emailAccounts(dealershipId || '') });
    },
  });

  return {
    accounts: accountsQuery.data || [],
    accountsLoading: accountsQuery.isLoading,
    myAccount,
    primaryAccount,
    createAccount: createAccountMutation.mutateAsync,
    updateAccount: updateAccountMutation.mutateAsync,
    isCreating: createAccountMutation.isPending,
  };
}

export function useCheckEmailHandle(handle: string) {
  return useQuery({
    queryKey: queryKeys.emailHandleCheck(handle),
    queryFn: async () => {
      const { data, error } = await supabase.rpc('check_email_handle_available', {
        p_handle: handle,
      });
      if (error) throw error;
      return data as boolean;
    },
    enabled: handle.length >= 3,
    staleTime: 5000,
  });
}
