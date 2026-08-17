import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { logActivity } from '@/lib/activityLogger';
import { aratEroarea } from '@/lib/aratEroarea';
import { queryKeys } from '@/lib/queryKeys';
import { useAuth } from './useAuth';

export interface DealNote {
  id: string;
  deal_id: string;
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

export function useDealNotes(dealId: string | null) {
  const { profile } = useAuth();
  const queryClient = useQueryClient();
  const notesQueryKey = queryKeys.dealNotes(dealId || undefined);

  const { data: notes = [], isLoading } = useQuery({
    queryKey: notesQueryKey,
    queryFn: async () => {
      if (!dealId || !profile?.dealership_id) return [];
      const { data, error } = await supabase
        .from('deal_notes')
        .select('*, author:profiles!deal_notes_created_by_profiles_fkey(id, full_name, avatar_url)')
        .eq('deal_id', dealId)
        .eq('dealership_id', profile.dealership_id)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data || []) as unknown as DealNote[];
    },
    enabled: !!dealId && !!profile?.dealership_id,
    // F5: notes don't change on their own — only via mutations that
    // explicitly invalidate this key. 30s avoids redundant refetches when
    // the user toggles between detail-page tabs.
    staleTime: 30_000,
  });

  const addNote = useMutation({
    mutationFn: async (content: string) => {
      if (!profile?.dealership_id || !profile?.id || !dealId) throw new Error('Date invalide');
      const { data, error } = await supabase
        .from('deal_notes')
        .insert({
          deal_id: dealId,
          dealership_id: profile.dealership_id,
          created_by: profile.id,
          content,
        })
        .select('*, author:profiles!deal_notes_created_by_profiles_fkey(id, full_name, avatar_url)')
        .single();
      if (error) throw error;
      return data as unknown as DealNote;
    },
    onMutate: async (content) => {
      await queryClient.cancelQueries({ queryKey: notesQueryKey });
      const previous = queryClient.getQueryData<DealNote[]>(notesQueryKey);
      if (!dealId) return { previous };
      queryClient.setQueryData<DealNote[]>(notesQueryKey, (old = []) => [
        {
          id: `optimistic-${crypto.randomUUID()}`,
          deal_id: dealId,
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
        queryClient.setQueryData(notesQueryKey, context.previous);
      }
      aratEroarea(err, 'Nu s-a putut adăuga nota.');
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: notesQueryKey });
    },
    onSuccess: async (newNote) => {
      toast.success('Notă adăugată');
      if (profile && dealId) {
        const preview =
          newNote.content.length > 40 ? `${newNote.content.slice(0, 40)}...` : newNote.content;
        await logActivity({
          actionType: 'note_created',
          entityType: 'sales_pipeline',
          entityId: dealId,
          description: `Notă adăugată la deal: ${preview}`,
        });
      }
      if (dealId) {
        queryClient.invalidateQueries({ queryKey: queryKeys.dealActivityLog(dealId) });
      }
    },
  });

  const updateNote = useMutation({
    mutationFn: async ({ noteId, content }: { noteId: string; content: string }) => {
      if (!profile?.dealership_id || !dealId) throw new Error('Date invalide');
      const { data, error } = await supabase
        .from('deal_notes')
        .update({ content })
        .eq('id', noteId)
        .eq('deal_id', dealId)
        .eq('dealership_id', profile.dealership_id)
        .select('id')
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error('Notița nu a fost găsită');
    },
    onMutate: async ({ noteId, content }) => {
      await queryClient.cancelQueries({ queryKey: notesQueryKey });
      const previous = queryClient.getQueryData<DealNote[]>(notesQueryKey);
      queryClient.setQueryData<DealNote[]>(notesQueryKey, (old = []) =>
        old.map((n) =>
          n.id === noteId ? { ...n, content, updated_at: new Date().toISOString() } : n
        )
      );
      return { previous };
    },
    onError: (err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(notesQueryKey, context.previous);
      }
      aratEroarea(err, 'Nu s-a putut actualiza nota.');
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: notesQueryKey });
    },
    onSuccess: async () => {
      toast.success('Notă actualizată');
      if (profile && dealId) {
        await logActivity({
          actionType: 'note_updated',
          entityType: 'sales_pipeline',
          entityId: dealId,
          description: 'Notă deal editată',
        });
      }
      if (dealId) {
        queryClient.invalidateQueries({ queryKey: queryKeys.dealActivityLog(dealId) });
      }
    },
  });

  const deleteNote = useMutation({
    mutationFn: async (noteId: string) => {
      if (!profile?.dealership_id || !dealId) throw new Error('Date invalide');
      const { data, error } = await supabase
        .from('deal_notes')
        .delete()
        .eq('id', noteId)
        .eq('deal_id', dealId)
        .eq('dealership_id', profile.dealership_id)
        .select('id')
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error('Notița nu a fost găsită');
    },
    onMutate: async (noteId) => {
      await queryClient.cancelQueries({ queryKey: notesQueryKey });
      const previous = queryClient.getQueryData<DealNote[]>(notesQueryKey);
      queryClient.setQueryData<DealNote[]>(notesQueryKey, (old = []) =>
        old.filter((n) => n.id !== noteId)
      );
      return { previous };
    },
    onError: (err, _noteId, context) => {
      if (context?.previous) {
        queryClient.setQueryData(notesQueryKey, context.previous);
      }
      aratEroarea(err, 'Nu s-a putut șterge nota.');
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: notesQueryKey });
    },
    onSuccess: async () => {
      toast.success('Notă ștearsă');
      if (profile && dealId) {
        await logActivity({
          actionType: 'note_deleted',
          entityType: 'sales_pipeline',
          entityId: dealId,
          description: 'Notă deal ștearsă',
        });
      }
      if (dealId) {
        queryClient.invalidateQueries({ queryKey: queryKeys.dealActivityLog(dealId) });
      }
    },
  });

  return { notes, isLoading, addNote, updateNote, deleteNote };
}

export function useDealNotesCount(dealId: string | null | undefined) {
  const { profile } = useAuth();

  return useQuery({
    queryKey: [...queryKeys.dealNotes(dealId || undefined), 'count'],
    queryFn: async () => {
      if (!dealId || !profile?.dealership_id) return 0;

      const { count, error } = await supabase
        .from('deal_notes')
        .select('id', { count: 'exact', head: true })
        .eq('deal_id', dealId)
        .eq('dealership_id', profile.dealership_id);

      if (error) throw error;
      return count ?? 0;
    },
    enabled: !!dealId && !!profile?.dealership_id,
  });
}
