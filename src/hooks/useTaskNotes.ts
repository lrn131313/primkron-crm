import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { logActivity } from '@/lib/activityLogger';
import { aratEroarea } from '@/lib/aratEroarea';
import { queryKeys } from '@/lib/queryKeys';
import { useAuth } from './useAuth';

export interface TaskNote {
  id: string;
  task_id: string;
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

export function useTaskNotes(taskId: string | null) {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  const { data: notes = [], isLoading } = useQuery({
    queryKey: queryKeys.taskNotes(taskId ?? undefined),
    queryFn: async ({ signal }) => {
      if (!taskId) return [];
      const { data, error } = await supabase
        .from('task_notes')
        .select('*, author:profiles!task_notes_created_by_profiles_fkey(id, full_name, avatar_url)')
        .eq('task_id', taskId)
        .abortSignal(signal)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data as TaskNote[];
    },
    enabled: !!taskId,
  });

  const addNote = useMutation({
    mutationFn: async (content: string) => {
      if (!profile?.dealership_id || !profile?.id || !taskId) throw new Error('Date invalide');
      const { data, error } = await supabase
        .from('task_notes')
        .insert({
          task_id: taskId,
          dealership_id: profile.dealership_id,
          created_by: profile.id,
          content,
        })
        .select('*, author:profiles!task_notes_created_by_profiles_fkey(id, full_name, avatar_url)')
        .single();
      if (error) throw error;
      return data as TaskNote;
    },
    onMutate: async (content) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.taskNotes(taskId ?? undefined) });
      const previous = queryClient.getQueryData<TaskNote[]>(
        queryKeys.taskNotes(taskId ?? undefined)
      );
      queryClient.setQueryData<TaskNote[]>(queryKeys.taskNotes(taskId ?? undefined), (old = []) => [
        {
          id: `optimistic-${Date.now()}`,
          task_id: taskId!,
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
        queryClient.setQueryData(queryKeys.taskNotes(taskId ?? undefined), context.previous);
      }
      aratEroarea(err, 'Nu s-a putut adăuga nota.');
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.taskNotes(taskId ?? undefined) });
    },
    onSuccess: async (newNote) => {
      toast.success('Notă adăugată');
      if (profile && taskId) {
        const preview =
          newNote.content.length > 40 ? `${newNote.content.slice(0, 40)}...` : newNote.content;
        await logActivity({
          actionType: 'note_created',
          entityType: 'tasks',
          entityId: taskId,
          description: `Notă adăugată: ${preview}`,
        });
        queryClient.invalidateQueries({ queryKey: queryKeys.taskHistory(taskId ?? undefined) });
      }
    },
  });

  const updateNote = useMutation({
    mutationFn: async ({ noteId, content }: { noteId: string; content: string }) => {
      if (!profile?.dealership_id) throw new Error('Dealership invalid');
      const { data, error } = await supabase
        .from('task_notes')
        .update({ content })
        .eq('id', noteId)
        .eq('dealership_id', profile.dealership_id)
        .select('id')
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error('Nota nu a fost găsită');
    },
    onMutate: async ({ noteId, content }) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.taskNotes(taskId ?? undefined) });
      const previous = queryClient.getQueryData<TaskNote[]>(
        queryKeys.taskNotes(taskId ?? undefined)
      );
      queryClient.setQueryData<TaskNote[]>(queryKeys.taskNotes(taskId ?? undefined), (old = []) =>
        old.map((n) =>
          n.id === noteId ? { ...n, content, updated_at: new Date().toISOString() } : n
        )
      );
      return { previous };
    },
    onError: (err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(queryKeys.taskNotes(taskId ?? undefined), context.previous);
      }
      aratEroarea(err, 'Nu s-a putut actualiza nota.');
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.taskNotes(taskId ?? undefined) });
    },
    onSuccess: async () => {
      toast.success('Notă actualizată');
      if (profile && taskId) {
        await logActivity({
          actionType: 'note_updated',
          entityType: 'tasks',
          entityId: taskId,
          description: 'Notă editată',
        });
        queryClient.invalidateQueries({ queryKey: queryKeys.taskHistory(taskId ?? undefined) });
      }
    },
  });

  const deleteNote = useMutation({
    mutationFn: async (noteId: string) => {
      if (!profile?.dealership_id) throw new Error('Dealership invalid');
      const { data, error } = await supabase
        .from('task_notes')
        .delete()
        .eq('id', noteId)
        .eq('dealership_id', profile.dealership_id)
        .select('id')
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error('Nota nu a fost găsită');
    },
    onMutate: async (noteId) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.taskNotes(taskId ?? undefined) });
      const previous = queryClient.getQueryData<TaskNote[]>(
        queryKeys.taskNotes(taskId ?? undefined)
      );
      queryClient.setQueryData<TaskNote[]>(queryKeys.taskNotes(taskId ?? undefined), (old = []) =>
        old.filter((n) => n.id !== noteId)
      );
      return { previous };
    },
    onError: (err, _noteId, context) => {
      if (context?.previous) {
        queryClient.setQueryData(queryKeys.taskNotes(taskId ?? undefined), context.previous);
      }
      aratEroarea(err, 'Nu s-a putut șterge nota.');
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.taskNotes(taskId ?? undefined) });
    },
    onSuccess: async () => {
      toast.success('Notă ștearsă');
      if (profile && taskId) {
        await logActivity({
          actionType: 'note_deleted',
          entityType: 'tasks',
          entityId: taskId,
          description: 'Notă ștearsă',
        });
        queryClient.invalidateQueries({ queryKey: queryKeys.taskHistory(taskId ?? undefined) });
      }
    },
  });

  return { notes, isLoading, addNote, updateNote, deleteNote };
}
