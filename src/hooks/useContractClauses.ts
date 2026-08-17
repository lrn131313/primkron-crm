import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { logActivity } from '@/lib/activityLogger';
import { aratEroarea } from '@/lib/aratEroarea';
import { queryKeys } from '@/lib/queryKeys';
import { useAuth } from './useAuth';

export interface ContractClause {
  id: string;
  contract_id: string;
  dealership_id: string;
  title: string;
  body: string;
  sort_order: number;
  created_by: string;
  created_at: string;
  updated_at: string;
  author: {
    id: string;
    full_name: string;
    avatar_url: string | null;
  } | null;
}

export function useContractClauses(contractId: string | null, options?: { enabled?: boolean }) {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  const { data: clauses = [], isLoading } = useQuery({
    queryKey: queryKeys.contractClauses(contractId),
    queryFn: async () => {
      if (!contractId) return [];
      const { data, error } = await supabase
        .from('contract_clauses')
        .select('*, author:profiles!contract_clauses_created_by_fkey(id, full_name, avatar_url)')
        .eq('contract_id', contractId)
        .order('sort_order', { ascending: true });
      if (error) throw error;
      return data as ContractClause[];
    },
    enabled: (options?.enabled ?? true) && !!contractId,
  });

  const addClause = useMutation({
    mutationFn: async ({ title, body }: { title: string; body: string }) => {
      if (!profile?.dealership_id || !profile?.id || !contractId) throw new Error('Date invalide');
      const maxSort = clauses.length > 0 ? Math.max(...clauses.map((c) => c.sort_order)) + 1 : 0;
      const { data, error } = await supabase
        .from('contract_clauses')
        .insert({
          contract_id: contractId,
          dealership_id: profile.dealership_id,
          created_by: profile.id,
          title,
          body,
          sort_order: maxSort,
        })
        .select('*, author:profiles!contract_clauses_created_by_fkey(id, full_name, avatar_url)')
        .single();
      if (error) throw error;
      return data as ContractClause;
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.contractClauses(contractId) });
    },
    onSuccess: async () => {
      toast.success('Clauza a fost adăugată.');
      if (profile && contractId) {
        await logActivity({
          actionType: 'clause_created',
          entityType: 'contract',
          entityId: contractId,
          description: 'Clauză suplimentară adăugată',
        });
      }
      queryClient.invalidateQueries({ queryKey: queryKeys.documentActivityLog(contractId) });
    },
    onError: (error) => {
      aratEroarea(error, 'Nu s-a putut adăuga clauza.');
    },
  });

  const updateClause = useMutation({
    mutationFn: async ({ id, title, body }: { id: string; title: string; body: string }) => {
      const { error } = await supabase
        .from('contract_clauses')
        .update({ title, body })
        .eq('id', id);
      if (error) throw error;
    },
    onMutate: async ({ id, title, body }) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.contractClauses(contractId) });
      const previous = queryClient.getQueryData<ContractClause[]>(
        queryKeys.contractClauses(contractId)
      );
      queryClient.setQueryData<ContractClause[]>(
        queryKeys.contractClauses(contractId),
        (old = []) =>
          old.map((c) =>
            c.id === id ? { ...c, title, body, updated_at: new Date().toISOString() } : c
          )
      );
      return { previous };
    },
    onError: (err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(queryKeys.contractClauses(contractId), context.previous);
      }
      aratEroarea(err, 'Nu s-a putut actualiza clauza.');
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.contractClauses(contractId) });
    },
    onSuccess: async () => {
      toast.success('Clauza a fost actualizată.');
      if (profile && contractId) {
        await logActivity({
          actionType: 'clause_updated',
          entityType: 'contract',
          entityId: contractId,
          description: 'Clauză editată',
        });
      }
      queryClient.invalidateQueries({ queryKey: queryKeys.documentActivityLog(contractId) });
    },
  });

  const deleteClause = useMutation({
    mutationFn: async (clauseId: string) => {
      const { error } = await supabase.from('contract_clauses').delete().eq('id', clauseId);
      if (error) throw error;
    },
    onMutate: async (clauseId) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.contractClauses(contractId) });
      const previous = queryClient.getQueryData<ContractClause[]>(
        queryKeys.contractClauses(contractId)
      );
      queryClient.setQueryData<ContractClause[]>(
        queryKeys.contractClauses(contractId),
        (old = []) => old.filter((c) => c.id !== clauseId)
      );
      return { previous };
    },
    onError: (err, _id, context) => {
      if (context?.previous) {
        queryClient.setQueryData(queryKeys.contractClauses(contractId), context.previous);
      }
      aratEroarea(err, 'Nu s-a putut șterge clauza.');
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.contractClauses(contractId) });
    },
    onSuccess: async () => {
      toast.success('Clauza a fost ștearsă.');
      if (profile && contractId) {
        await logActivity({
          actionType: 'clause_deleted',
          entityType: 'contract',
          entityId: contractId,
          description: 'Clauză ștearsă',
        });
      }
      queryClient.invalidateQueries({ queryKey: queryKeys.documentActivityLog(contractId) });
    },
  });

  const reorderClauses = useMutation({
    mutationFn: async (orderedIds: string[]) => {
      const updates = orderedIds.map((id, index) =>
        supabase.from('contract_clauses').update({ sort_order: index }).eq('id', id)
      );
      const results = await Promise.all(updates);
      const failed = results.find((r) => r.error);
      if (failed?.error) throw failed.error;
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.contractClauses(contractId) });
    },
    onError: (error) => {
      aratEroarea(error, 'Nu s-a putut reordona clauzele.');
    },
  });

  return {
    clauses,
    totalCount: clauses.length,
    isLoading,
    addClause,
    updateClause,
    deleteClause,
    reorderClauses,
  };
}
