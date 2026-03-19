import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { logActivity } from '@/lib/activityLogger';
import { useAuth } from './useAuth';
import { queryKeys } from '@/lib/queryKeys';

export interface TestDriveNote {
  id: string;
  test_drive_id: string;
  note_type: 'note' | 'feedback';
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

/** Touch test-drive updated_at so it appears first in list after any action */
async function touchTestDrive(testDriveId: string) {
  await supabase
    .from('test_drives')
    .update({ updated_at: new Date().toISOString() })
    .eq('id', testDriveId);
}

export function useTestDriveNotes(testDriveId: string | null, noteType: 'note' | 'feedback') {
  const { profile } = useAuth();
  const queryClient = useQueryClient();
  const queryKey = ['test-drive-notes', testDriveId, noteType];

  const { data: notes = [], isLoading } = useQuery({
    queryKey,
    queryFn: async () => {
      if (!testDriveId) return [];
      const { data, error } = await supabase
        .from('test_drive_notes')
        .select(
          '*, author:profiles!test_drive_notes_created_by_profiles_fkey(id, full_name, avatar_url)'
        )
        .eq('test_drive_id', testDriveId)
        .eq('note_type', noteType)
        .order('created_at', { ascending: false });
      if (error) {
        // If the query fails (e.g. FK hint issue), fall back without the join
        const { data: fallback, error: fallbackError } = await supabase
          .from('test_drive_notes')
          .select('*')
          .eq('test_drive_id', testDriveId)
          .eq('note_type', noteType)
          .order('created_at', { ascending: false });
        if (fallbackError) throw fallbackError;
        return (fallback || []).map((n: any) => ({ ...n, author: null })) as TestDriveNote[];
      }
      return data as TestDriveNote[];
    },
    enabled: !!testDriveId,
  });

  const addNote = useMutation({
    mutationFn: async (content: string) => {
      if (!profile?.dealership_id || !profile?.id || !testDriveId) throw new Error('Date invalide');
      const { data, error } = await supabase
        .from('test_drive_notes')
        .insert({
          test_drive_id: testDriveId,
          note_type: noteType,
          dealership_id: profile.dealership_id,
          created_by: profile.id,
          content,
        })
        .select('*')
        .single();
      if (error) throw error;
      return {
        ...data,
        author: { id: profile.id, full_name: profile.full_name || 'Eu', avatar_url: null },
      } as TestDriveNote;
    },
    onMutate: async (content) => {
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<TestDriveNote[]>(queryKey);
      queryClient.setQueryData<TestDriveNote[]>(queryKey, (old = []) => [
        {
          id: `optimistic-${Date.now()}`,
          test_drive_id: testDriveId!,
          note_type: noteType,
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
        queryClient.setQueryData(queryKey, context.previous);
      }
      toast.error(
        noteType === 'note' ? 'Nu s-a putut adăuga nota.' : 'Nu s-a putut adăuga feedback-ul.'
      );
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey });
    },
    onSuccess: async () => {
      toast.success(noteType === 'note' ? 'Notă adăugată' : 'Feedback adăugat');
      if (testDriveId) await touchTestDrive(testDriveId);
      if (profile?.dealership_id && profile?.id && testDriveId) {
        await logActivity({
          dealershipId: profile.dealership_id,
          userId: profile.id,
          userName: profile.full_name || 'Utilizator',
          actionType: noteType === 'note' ? 'test_drive_note_added' : 'test_drive_feedback_added',
          entityType: 'test_drive',
          entityId: testDriveId,
          description: noteType === 'note' ? 'Notă adăugată' : 'Feedback adăugat',
        });
      }
      queryClient.invalidateQueries({ queryKey: ['test-drive-activity'] });
    },
  });

  const updateNote = useMutation({
    mutationFn: async ({ noteId, content }: { noteId: string; content: string }) => {
      const { data, error } = await supabase
        .from('test_drive_notes')
        .update({ content })
        .eq('id', noteId)
        .select('id')
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error('Notița nu a fost găsită');
    },
    onMutate: async ({ noteId, content }) => {
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<TestDriveNote[]>(queryKey);
      queryClient.setQueryData<TestDriveNote[]>(queryKey, (old = []) =>
        old.map((n) =>
          n.id === noteId ? { ...n, content, updated_at: new Date().toISOString() } : n
        )
      );
      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(queryKey, context.previous);
      }
      toast.error('Nu s-a putut actualiza.');
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey });
    },
    onSuccess: async () => {
      toast.success(noteType === 'note' ? 'Notă actualizată' : 'Feedback actualizat');
      if (testDriveId) await touchTestDrive(testDriveId);
      if (profile?.dealership_id && profile?.id && testDriveId) {
        await logActivity({
          dealershipId: profile.dealership_id,
          userId: profile.id,
          userName: profile.full_name || 'Utilizator',
          actionType: noteType === 'note' ? 'test_drive_note_edited' : 'test_drive_feedback_edited',
          entityType: 'test_drive',
          entityId: testDriveId,
          description: noteType === 'note' ? 'Notă editată' : 'Feedback editat',
        });
      }
      queryClient.invalidateQueries({ queryKey: ['test-drive-activity'] });
    },
  });

  const deleteNote = useMutation({
    mutationFn: async (noteId: string) => {
      const { data, error } = await supabase
        .from('test_drive_notes')
        .delete()
        .eq('id', noteId)
        .select('id')
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error('Notița nu a fost găsită');
    },
    onMutate: async (noteId) => {
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<TestDriveNote[]>(queryKey);
      queryClient.setQueryData<TestDriveNote[]>(queryKey, (old = []) =>
        old.filter((n) => n.id !== noteId)
      );
      return { previous };
    },
    onError: (_err, _noteId, context) => {
      if (context?.previous) {
        queryClient.setQueryData(queryKey, context.previous);
      }
      toast.error('Nu s-a putut șterge.');
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey });
    },
    onSuccess: async () => {
      toast.success(noteType === 'note' ? 'Notă ștearsă' : 'Feedback șters');
      if (testDriveId) await touchTestDrive(testDriveId);
      if (profile?.dealership_id && profile?.id && testDriveId) {
        await logActivity({
          dealershipId: profile.dealership_id,
          userId: profile.id,
          userName: profile.full_name || 'Utilizator',
          actionType:
            noteType === 'note' ? 'test_drive_note_deleted' : 'test_drive_feedback_deleted',
          entityType: 'test_drive',
          entityId: testDriveId,
          description: noteType === 'note' ? 'Notă ștearsă' : 'Feedback șters',
        });
      }
      queryClient.invalidateQueries({ queryKey: ['test-drive-activity'] });
    },
  });

  return { notes, isLoading, addNote, updateNote, deleteNote };
}
