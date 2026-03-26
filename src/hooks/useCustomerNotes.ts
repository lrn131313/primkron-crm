import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { logActivity } from '@/lib/activityLogger';
import { useAuth } from './useAuth';
import { queryKeys } from '@/lib/queryKeys';

export interface CustomerNote {
  id: string;
  customer_id: string;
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

export function useCustomerNotes(customerId: string | null, options?: { enabled?: boolean }) {
  const { profile } = useAuth();
  const queryClient = useQueryClient();
  const [visibleCount, setVisibleCount] = useState(NOTES_PAGE_SIZE);

  const { data: notes = [], isLoading } = useQuery({
    queryKey: queryKeys.customerNotes(customerId),
    queryFn: async () => {
      if (!customerId) return [];
      const { data, error } = await supabase
        .from('customer_notes')
        .select(
          '*, author:profiles!customer_notes_created_by_profiles_fkey(id, full_name, avatar_url)'
        )
        .eq('customer_id', customerId)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data as CustomerNote[];
    },
    enabled: (options?.enabled ?? true) && !!customerId,
  });

  const visibleNotes = notes.slice(0, visibleCount);
  const hasMore = notes.length > visibleCount;
  const loadMore = () => setVisibleCount((prev) => prev + NOTES_PAGE_SIZE);
  const resetPagination = () => setVisibleCount(NOTES_PAGE_SIZE);

  const addNote = useMutation({
    mutationFn: async (content: string) => {
      if (!profile?.dealership_id || !profile?.id || !customerId) throw new Error('Date invalide');
      const { data, error } = await supabase
        .from('customer_notes')
        .insert({
          customer_id: customerId,
          dealership_id: profile.dealership_id,
          created_by: profile.id,
          content,
        })
        .select(
          '*, author:profiles!customer_notes_created_by_profiles_fkey(id, full_name, avatar_url)'
        )
        .single();
      if (error) throw error;
      return data as CustomerNote;
    },
    onMutate: async (content) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.customerNotes(customerId) });
      const previous = queryClient.getQueryData<CustomerNote[]>(
        queryKeys.customerNotes(customerId)
      );
      queryClient.setQueryData<CustomerNote[]>(queryKeys.customerNotes(customerId), (old = []) => [
        {
          id: `optimistic-${Date.now()}`,
          customer_id: customerId!,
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
    onError: (_err, _content, context) => {
      if (context?.previous) {
        queryClient.setQueryData(queryKeys.customerNotes(customerId), context.previous);
      }
      toast.error('Nu s-a putut adăuga nota.');
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.customerNotes(customerId) });
    },
    onSuccess: async (newNote) => {
      toast.success('Notă adăugată');
      if (profile?.dealership_id && profile?.id && customerId) {
        const preview =
          newNote.content.length > 40 ? `${newNote.content.slice(0, 40)}...` : newNote.content;
        await logActivity({
          dealershipId: profile.dealership_id,
          userId: profile.id,
          userName: profile.full_name || 'Utilizator',
          actionType: 'note_created',
          entityType: 'notes',
          customerId,
          description: `Notă adăugată: ${preview}`,
        });
      }
      queryClient.invalidateQueries({ queryKey: queryKeys.customerActivityLog(customerId) });
    },
  });

  const updateNote = useMutation({
    mutationFn: async ({ noteId, content }: { noteId: string; content: string }) => {
      const { data, error } = await supabase
        .from('customer_notes')
        .update({ content })
        .eq('id', noteId)
        .select('id')
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error('Notița nu a fost găsită');
    },
    onMutate: async ({ noteId, content }) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.customerNotes(customerId) });
      const previous = queryClient.getQueryData<CustomerNote[]>(
        queryKeys.customerNotes(customerId)
      );
      queryClient.setQueryData<CustomerNote[]>(queryKeys.customerNotes(customerId), (old = []) =>
        old.map((n) =>
          n.id === noteId ? { ...n, content, updated_at: new Date().toISOString() } : n
        )
      );
      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(queryKeys.customerNotes(customerId), context.previous);
      }
      toast.error('Nu s-a putut actualiza nota.');
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.customerNotes(customerId) });
    },
    onSuccess: async () => {
      toast.success('Notă actualizată');
      if (profile?.dealership_id && profile?.id) {
        await logActivity({
          dealershipId: profile.dealership_id,
          userId: profile.id,
          userName: profile.full_name || 'Utilizator',
          actionType: 'note_updated',
          entityType: 'notes',
          customerId: customerId!,
          description: 'Notă editată',
        });
      }
      queryClient.invalidateQueries({ queryKey: queryKeys.customerActivityLog(customerId) });
    },
  });

  const deleteNote = useMutation({
    mutationFn: async (noteId: string) => {
      const { data, error } = await supabase
        .from('customer_notes')
        .delete()
        .eq('id', noteId)
        .select('id')
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error('Notița nu a fost găsită');
    },
    onMutate: async (noteId) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.customerNotes(customerId) });
      const previous = queryClient.getQueryData<CustomerNote[]>(
        queryKeys.customerNotes(customerId)
      );
      queryClient.setQueryData<CustomerNote[]>(queryKeys.customerNotes(customerId), (old = []) =>
        old.filter((n) => n.id !== noteId)
      );
      return { previous };
    },
    onError: (_err, _noteId, context) => {
      if (context?.previous) {
        queryClient.setQueryData(queryKeys.customerNotes(customerId), context.previous);
      }
      toast.error('Nu s-a putut șterge nota.');
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.customerNotes(customerId) });
    },
    onSuccess: async () => {
      toast.success('Notă ștearsă');
      if (profile?.dealership_id && profile?.id) {
        await logActivity({
          dealershipId: profile.dealership_id,
          userId: profile.id,
          userName: profile.full_name || 'Utilizator',
          actionType: 'note_deleted',
          entityType: 'notes',
          customerId: customerId!,
          description: 'Notă ștearsă',
        });
      }
      queryClient.invalidateQueries({ queryKey: queryKeys.customerActivityLog(customerId) });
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
