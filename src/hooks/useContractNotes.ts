import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { logActivity } from '@/lib/activityLogger';
import { aratEroarea } from '@/lib/aratEroarea';
import { queryKeys } from '@/lib/queryKeys';
import { useAuth } from './useAuth';

export interface ContractNote {
  id: string;
  contract_id: string;
  content: string;
  created_by: string;
  dealership_id: string;
  created_at: string | null;
  updated_at: string | null;
  author: {
    id: string;
    full_name: string;
    avatar_url: string | null;
  } | null;
}

const NOTES_PAGE_SIZE = 20;

export function useContractNotes(contractId: string | null, options?: { enabled?: boolean }) {
  const { profile } = useAuth();
  const queryClient = useQueryClient();
  const [visibleCount, setVisibleCount] = useState(NOTES_PAGE_SIZE);

  const { data: notes = [], isLoading } = useQuery({
    queryKey: queryKeys.contractNotes(contractId),
    queryFn: async () => {
      if (!contractId) return [];
      const { data, error } = await supabase
        .from('contract_notes')
        .select(
          '*, author:profiles!contract_notes_created_by_profiles_fkey(id, full_name, avatar_url)'
        )
        .eq('contract_id', contractId)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data as ContractNote[];
    },
    enabled: (options?.enabled ?? true) && !!contractId,
  });

  const visibleNotes = notes.slice(0, visibleCount);
  const hasMore = notes.length > visibleCount;
  const loadMore = () => setVisibleCount((prev) => prev + NOTES_PAGE_SIZE);
  const resetPagination = () => setVisibleCount(NOTES_PAGE_SIZE);

  const addNote = useMutation({
    mutationFn: async (content: string) => {
      if (!profile?.dealership_id || !profile?.id || !contractId) throw new Error('Date invalide');
      const { data, error } = await supabase
        .from('contract_notes')
        .insert({
          contract_id: contractId,
          dealership_id: profile.dealership_id,
          created_by: profile.id,
          content,
        })
        .select(
          '*, author:profiles!contract_notes_created_by_profiles_fkey(id, full_name, avatar_url)'
        )
        .single();
      if (error) throw error;
      return data as ContractNote;
    },
    onMutate: async (content) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.contractNotes(contractId) });
      const previous = queryClient.getQueryData<ContractNote[]>(
        queryKeys.contractNotes(contractId)
      );
      queryClient.setQueryData<ContractNote[]>(queryKeys.contractNotes(contractId), (old = []) => [
        {
          id: `optimistic-${Date.now()}`,
          contract_id: contractId!,
          content,
          created_by: profile?.id || '',
          dealership_id: profile?.dealership_id || '',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          author: {
            id: profile?.id || '',
            full_name: profile?.full_name || 'Eu',
            avatar_url: null,
          },
        },
        ...old,
      ]);
      return { previous };
    },
    onError: (err, _content, context) => {
      if (context?.previous) {
        queryClient.setQueryData(queryKeys.contractNotes(contractId), context.previous);
      }
      aratEroarea(err, 'Nu s-a putut adăuga nota.');
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.contractNotes(contractId) });
    },
    onSuccess: async (newNote) => {
      toast.success('Notă adăugată');
      if (profile && contractId) {
        const preview =
          newNote.content.length > 40 ? `${newNote.content.slice(0, 40)}...` : newNote.content;
        await logActivity({
          actionType: 'note_created',
          entityType: 'contract',
          entityId: contractId,
          description: `Notă adăugată: ${preview}`,
        });
      }
      queryClient.invalidateQueries({ queryKey: queryKeys.documentActivityLog(contractId) });
    },
  });

  const updateNote = useMutation({
    mutationFn: async ({ noteId, content }: { noteId: string; content: string }) => {
      const { data, error } = await supabase
        .from('contract_notes')
        .update({ content })
        .eq('id', noteId)
        .select('id')
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error('Notița nu a fost găsită');
    },
    onMutate: async ({ noteId, content }) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.contractNotes(contractId) });
      const previous = queryClient.getQueryData<ContractNote[]>(
        queryKeys.contractNotes(contractId)
      );
      queryClient.setQueryData<ContractNote[]>(queryKeys.contractNotes(contractId), (old = []) =>
        old.map((n) =>
          n.id === noteId ? { ...n, content, updated_at: new Date().toISOString() } : n
        )
      );
      return { previous };
    },
    onError: (err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(queryKeys.contractNotes(contractId), context.previous);
      }
      aratEroarea(err, 'Nu s-a putut actualiza nota.');
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.contractNotes(contractId) });
    },
    onSuccess: async () => {
      toast.success('Notă actualizată');
      if (profile && contractId) {
        await logActivity({
          actionType: 'note_updated',
          entityType: 'contract',
          entityId: contractId,
          description: 'Notă editată',
        });
      }
      queryClient.invalidateQueries({ queryKey: queryKeys.documentActivityLog(contractId) });
    },
  });

  const deleteNote = useMutation({
    mutationFn: async (noteId: string) => {
      const { data, error } = await supabase
        .from('contract_notes')
        .delete()
        .eq('id', noteId)
        .select('id')
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error('Notița nu a fost găsită');
    },
    onMutate: async (noteId) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.contractNotes(contractId) });
      const previous = queryClient.getQueryData<ContractNote[]>(
        queryKeys.contractNotes(contractId)
      );
      queryClient.setQueryData<ContractNote[]>(queryKeys.contractNotes(contractId), (old = []) =>
        old.filter((n) => n.id !== noteId)
      );
      return { previous };
    },
    onError: (err, _noteId, context) => {
      if (context?.previous) {
        queryClient.setQueryData(queryKeys.contractNotes(contractId), context.previous);
      }
      aratEroarea(err, 'Nu s-a putut șterge nota.');
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.contractNotes(contractId) });
    },
    onSuccess: async () => {
      toast.success('Notă ștearsă');
      if (profile && contractId) {
        await logActivity({
          actionType: 'note_deleted',
          entityType: 'contract',
          entityId: contractId,
          description: 'Notă ștearsă',
        });
      }
      queryClient.invalidateQueries({ queryKey: queryKeys.documentActivityLog(contractId) });
    },
  });

  return {
    notes,
    visibleNotes,
    hasMore,
    loadMore,
    resetPagination,
    totalCount: notes.length,
    isLoading,
    addNote,
    updateNote,
    deleteNote,
  };
}
