import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { logActivity } from '@/lib/activityLogger';
import { aratEroarea } from '@/lib/aratEroarea';
import { queryKeys } from '@/lib/queryKeys';
import { useAuth } from './useAuth';

export interface SaleNote {
  id: string;
  sale_id: string;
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

export function useSaleNotes(saleId: string | null, options?: { enabled?: boolean }) {
  const { profile } = useAuth();
  const queryClient = useQueryClient();
  const [visibleCount, setVisibleCount] = useState(NOTES_PAGE_SIZE);
  const dealershipId = profile?.dealership_id;

  const { data: notes = [], isLoading } = useQuery({
    queryKey: [...queryKeys.saleNotes(saleId), dealershipId],
    queryFn: async () => {
      if (!saleId || !dealershipId) return [];
      // V-S14 — defense-in-depth dealership filter (RLS already enforces this).
      const { data, error } = await supabase
        .from('sale_notes')
        .select('*, author:profiles!sale_notes_created_by_profiles_fkey(id, full_name, avatar_url)')
        .eq('sale_id', saleId)
        .eq('dealership_id', dealershipId)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data as SaleNote[];
    },
    enabled: (options?.enabled ?? true) && !!saleId && !!dealershipId,
  });

  const visibleNotes = notes.slice(0, visibleCount);
  const hasMore = notes.length > visibleCount;
  const loadMore = () => setVisibleCount((prev) => prev + NOTES_PAGE_SIZE);
  const resetPagination = () => setVisibleCount(NOTES_PAGE_SIZE);

  const addNote = useMutation({
    mutationFn: async (content: string) => {
      if (!profile?.dealership_id || !profile?.id || !saleId) throw new Error('Date invalide');
      const { data, error } = await supabase
        .from('sale_notes')
        .insert({
          sale_id: saleId,
          dealership_id: profile.dealership_id,
          created_by: profile.id,
          content,
        })
        .select('*, author:profiles!sale_notes_created_by_profiles_fkey(id, full_name, avatar_url)')
        .single();
      if (error) throw error;
      return data as SaleNote;
    },
    onMutate: async (content) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.saleNotes(saleId) });
      const previous = queryClient.getQueryData<SaleNote[]>(queryKeys.saleNotes(saleId));
      queryClient.setQueryData<SaleNote[]>(queryKeys.saleNotes(saleId), (old = []) => [
        {
          id: `optimistic-${Date.now()}`,
          sale_id: saleId!,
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
        queryClient.setQueryData(queryKeys.saleNotes(saleId), context.previous);
      }
      aratEroarea(err, 'Nu s-a putut adăuga nota.');
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.saleNotes(saleId) });
    },
    onSuccess: async (newNote) => {
      toast.success('Notă adăugată');
      if (profile && saleId) {
        const preview =
          newNote.content.length > 40 ? `${newNote.content.slice(0, 40)}...` : newNote.content;
        await logActivity({
          actionType: 'note_created',
          entityType: 'sale',
          entityId: saleId,
          description: `Notă adăugată: ${preview}`,
        });
      }
      queryClient.invalidateQueries({ queryKey: ['sale-activity-log', saleId] });
    },
  });

  const updateNote = useMutation({
    mutationFn: async ({ noteId, content }: { noteId: string; content: string }) => {
      if (!dealershipId || !profile?.id) throw new Error('Date lipsă');
      // V-S7 — only the note's author may update it, and only within the
      // current dealership. RLS already enforces this; the explicit filters
      // here turn a silently-rejected update into an explicit "not found"
      // error in the UI.
      const { data, error } = await supabase
        .from('sale_notes')
        .update({ content })
        .eq('id', noteId)
        .eq('dealership_id', dealershipId)
        .eq('created_by', profile.id)
        .select('id')
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error('Notița nu a fost găsită');
    },
    onMutate: async ({ noteId, content }) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.saleNotes(saleId) });
      const previous = queryClient.getQueryData<SaleNote[]>(queryKeys.saleNotes(saleId));
      queryClient.setQueryData<SaleNote[]>(queryKeys.saleNotes(saleId), (old = []) =>
        old.map((n) =>
          n.id === noteId ? { ...n, content, updated_at: new Date().toISOString() } : n
        )
      );
      return { previous };
    },
    onError: (err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(queryKeys.saleNotes(saleId), context.previous);
      }
      aratEroarea(err, 'Nu s-a putut actualiza nota.');
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.saleNotes(saleId) });
    },
    onSuccess: async () => {
      toast.success('Notă actualizată');
      if (profile && saleId) {
        await logActivity({
          actionType: 'note_updated',
          entityType: 'sale',
          entityId: saleId,
          description: 'Notă editată',
        });
      }
      queryClient.invalidateQueries({ queryKey: ['sale-activity-log', saleId] });
    },
  });

  const deleteNote = useMutation({
    mutationFn: async (noteId: string) => {
      if (!dealershipId || !profile?.id) throw new Error('Date lipsă');
      // V-S7 — same dealership + same author guard as updateNote.
      const { data, error } = await supabase
        .from('sale_notes')
        .delete()
        .eq('id', noteId)
        .eq('dealership_id', dealershipId)
        .eq('created_by', profile.id)
        .select('id')
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error('Notița nu a fost găsită');
    },
    onMutate: async (noteId) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.saleNotes(saleId) });
      const previous = queryClient.getQueryData<SaleNote[]>(queryKeys.saleNotes(saleId));
      queryClient.setQueryData<SaleNote[]>(queryKeys.saleNotes(saleId), (old = []) =>
        old.filter((n) => n.id !== noteId)
      );
      return { previous };
    },
    onError: (err, _noteId, context) => {
      if (context?.previous) {
        queryClient.setQueryData(queryKeys.saleNotes(saleId), context.previous);
      }
      aratEroarea(err, 'Nu s-a putut șterge nota.');
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.saleNotes(saleId) });
    },
    onSuccess: async () => {
      toast.success('Notă ștearsă');
      if (profile && saleId) {
        await logActivity({
          actionType: 'note_deleted',
          entityType: 'sale',
          entityId: saleId,
          description: 'Notă ștearsă',
        });
      }
      queryClient.invalidateQueries({ queryKey: ['sale-activity-log', saleId] });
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
