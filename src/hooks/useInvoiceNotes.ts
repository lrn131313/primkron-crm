import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { logActivity } from '@/lib/activityLogger';
import { aratEroarea } from '@/lib/aratEroarea';
import { queryKeys } from '@/lib/queryKeys';
import { useAuth } from './useAuth';

export interface InvoiceNote {
  id: string;
  invoice_id: string;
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

export function useInvoiceNotes(invoiceId: string | null, options?: { enabled?: boolean }) {
  const { profile } = useAuth();
  const queryClient = useQueryClient();
  const [visibleCount, setVisibleCount] = useState(NOTES_PAGE_SIZE);

  const { data: notes = [], isLoading } = useQuery({
    queryKey: queryKeys.invoiceNotes(invoiceId),
    queryFn: async () => {
      if (!invoiceId) return [];
      const { data, error } = await supabase
        .from('invoice_notes')
        .select(
          '*, author:profiles!invoice_notes_created_by_profiles_fkey(id, full_name, avatar_url)'
        )
        .eq('invoice_id', invoiceId)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data as InvoiceNote[];
    },
    enabled: (options?.enabled ?? true) && !!invoiceId,
  });

  const visibleNotes = notes.slice(0, visibleCount);
  const hasMore = notes.length > visibleCount;
  const loadMore = () => setVisibleCount((prev) => prev + NOTES_PAGE_SIZE);
  const resetPagination = () => setVisibleCount(NOTES_PAGE_SIZE);

  const addNote = useMutation({
    mutationFn: async (content: string) => {
      if (!profile?.dealership_id || !profile?.id || !invoiceId) throw new Error('Date invalide');
      const { data, error } = await supabase
        .from('invoice_notes')
        .insert({
          invoice_id: invoiceId,
          dealership_id: profile.dealership_id,
          created_by: profile.id,
          content,
        })
        .select(
          '*, author:profiles!invoice_notes_created_by_profiles_fkey(id, full_name, avatar_url)'
        )
        .single();
      if (error) throw error;
      return data as InvoiceNote;
    },
    onMutate: async (content) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.invoiceNotes(invoiceId) });
      const previous = queryClient.getQueryData<InvoiceNote[]>(queryKeys.invoiceNotes(invoiceId));
      queryClient.setQueryData<InvoiceNote[]>(queryKeys.invoiceNotes(invoiceId), (old = []) => [
        {
          id: `optimistic-${Date.now()}`,
          invoice_id: invoiceId!,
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
        queryClient.setQueryData(queryKeys.invoiceNotes(invoiceId), context.previous);
      }
      aratEroarea(err, 'Nu s-a putut adăuga nota.');
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.invoiceNotes(invoiceId) });
    },
    onSuccess: async (newNote) => {
      toast.success('Notă adăugată');
      if (profile && invoiceId) {
        const preview =
          newNote.content.length > 40 ? `${newNote.content.slice(0, 40)}...` : newNote.content;
        await logActivity({
          actionType: 'note_created',
          entityType: 'invoice',
          entityId: invoiceId,
          description: `Notă adăugată: ${preview}`,
        });
      }
    },
  });

  const updateNote = useMutation({
    mutationFn: async ({ noteId, content }: { noteId: string; content: string }) => {
      const { data, error } = await supabase
        .from('invoice_notes')
        .update({ content })
        .eq('id', noteId)
        .select('id')
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error('Notița nu a fost găsită');
    },
    onMutate: async ({ noteId, content }) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.invoiceNotes(invoiceId) });
      const previous = queryClient.getQueryData<InvoiceNote[]>(queryKeys.invoiceNotes(invoiceId));
      queryClient.setQueryData<InvoiceNote[]>(queryKeys.invoiceNotes(invoiceId), (old = []) =>
        old.map((n) =>
          n.id === noteId ? { ...n, content, updated_at: new Date().toISOString() } : n
        )
      );
      return { previous };
    },
    onError: (err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(queryKeys.invoiceNotes(invoiceId), context.previous);
      }
      aratEroarea(err, 'Nu s-a putut actualiza nota.');
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.invoiceNotes(invoiceId) });
    },
    onSuccess: async () => {
      toast.success('Notă actualizată');
      if (profile && invoiceId) {
        await logActivity({
          actionType: 'note_updated',
          entityType: 'invoice',
          entityId: invoiceId,
          description: 'Notă editată',
        });
      }
    },
  });

  const deleteNote = useMutation({
    mutationFn: async (noteId: string) => {
      const { data, error } = await supabase
        .from('invoice_notes')
        .delete()
        .eq('id', noteId)
        .select('id')
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error('Notița nu a fost găsită');
    },
    onMutate: async (noteId) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.invoiceNotes(invoiceId) });
      const previous = queryClient.getQueryData<InvoiceNote[]>(queryKeys.invoiceNotes(invoiceId));
      queryClient.setQueryData<InvoiceNote[]>(queryKeys.invoiceNotes(invoiceId), (old = []) =>
        old.filter((n) => n.id !== noteId)
      );
      return { previous };
    },
    onError: (err, _noteId, context) => {
      if (context?.previous) {
        queryClient.setQueryData(queryKeys.invoiceNotes(invoiceId), context.previous);
      }
      aratEroarea(err, 'Nu s-a putut șterge nota.');
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.invoiceNotes(invoiceId) });
    },
    onSuccess: async () => {
      toast.success('Notă ștearsă');
      if (profile && invoiceId) {
        await logActivity({
          actionType: 'note_deleted',
          entityType: 'invoice',
          entityId: invoiceId,
          description: 'Notă ștearsă',
        });
      }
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
