import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { logActivity } from '@/lib/activityLogger';
import { aratEroarea } from '@/lib/aratEroarea';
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

export interface UseTestDriveNotesContext {
  customerId?: string | null;
  carId?: string | null;
}

export function useTestDriveNotes(
  testDriveId: string | null,
  noteType: 'note' | 'feedback',
  ctx: UseTestDriveNotesContext = {}
) {
  const { profile } = useAuth();
  const queryClient = useQueryClient();
  // Use canonical factory + append noteType so mutation invalidations that pass
  // only `testDriveNotes(id)` (2-tuple) still prefix-match this 3-tuple read key.
  const queryKey = [...queryKeys.testDriveNotes(testDriveId ?? undefined), noteType] as const;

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
        return (fallback || []).map((n) => ({ ...n, author: null }) as TestDriveNote);
      }
      return data as TestDriveNote[];
    },
    enabled: !!testDriveId,
  });

  const addNote = useMutation({
    mutationFn: async (content: string) => {
      if (!profile?.id || !testDriveId) throw new Error('Date invalide');

      const { data, error } = await supabase.rpc('add_test_drive_note', {
        p_test_drive_id: testDriveId,
        p_content: content,
        p_note_type: noteType,
      });
      if (error) throw error;

      const result = data as { id: string; test_drive_id: string };
      // Return a shape matching TestDriveNote for optimistic update reconciliation
      return {
        id: result.id,
        test_drive_id: testDriveId,
        note_type: noteType,
        content,
        created_by: profile.id,
        dealership_id: profile.dealership_id || '',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        author: { id: profile.id, full_name: profile.full_name || 'Eu', avatar_url: null },
      } as TestDriveNote;
    },
    onMutate: async (content) => {
      if (!testDriveId) return { previous: undefined };
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<TestDriveNote[]>(queryKey);
      queryClient.setQueryData<TestDriveNote[]>(queryKey, (old = []) => [
        {
          id: `optimistic-${Date.now()}`,
          test_drive_id: testDriveId,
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
    onError: (err, _content, context) => {
      if (context?.previous) {
        queryClient.setQueryData(queryKey, context.previous);
      }
      aratEroarea(
        err,
        noteType === 'note' ? 'Nu s-a putut adăuga nota.' : 'Nu s-a putut adăuga feedback-ul.'
      );
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey });
    },
    onSuccess: async () => {
      toast.success(noteType === 'note' ? 'Notă adăugată' : 'Feedback adăugat');
      // RPC handles touchTestDrive and logActivity internally
      queryClient.invalidateQueries({ queryKey: queryKeys.testDriveActivityPrefix });
    },
  });

  const updateNote = useMutation({
    mutationFn: async ({ noteId, content }: { noteId: string; content: string }) => {
      if (!profile?.dealership_id) throw new Error('Dealership ID required');
      // Defense-in-depth alongside RLS — never rely solely on policy enforcement.
      const { data, error } = await supabase
        .from('test_drive_notes')
        .update({ content })
        .eq('id', noteId)
        .eq('dealership_id', profile.dealership_id)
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
    onError: (err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(queryKey, context.previous);
      }
      aratEroarea(err, 'Nu s-a putut actualiza.');
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey });
    },
    onSuccess: async () => {
      toast.success(noteType === 'note' ? 'Notă actualizată' : 'Feedback actualizat');
      if (testDriveId) await touchTestDrive(testDriveId);
      if (profile && testDriveId) {
        await logActivity({
          actionType: noteType === 'note' ? 'note_updated' : 'feedback_updated',
          entityType: 'test_drive',
          entityId: testDriveId,
          description: noteType === 'note' ? 'Notă editată' : 'Feedback editat',
          customerId: ctx.customerId || undefined,
          carId: ctx.carId || undefined,
        });
      }
      queryClient.invalidateQueries({ queryKey: queryKeys.testDriveActivityPrefix });
    },
  });

  const deleteNote = useMutation({
    mutationFn: async (noteId: string) => {
      if (!profile?.dealership_id) throw new Error('Dealership ID required');
      // Defense-in-depth alongside RLS — never rely solely on policy enforcement.
      const { data, error } = await supabase
        .from('test_drive_notes')
        .delete()
        .eq('id', noteId)
        .eq('dealership_id', profile.dealership_id)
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
    onError: (err, _noteId, context) => {
      if (context?.previous) {
        queryClient.setQueryData(queryKey, context.previous);
      }
      aratEroarea(err, 'Nu s-a putut șterge.');
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey });
    },
    onSuccess: async () => {
      toast.success(noteType === 'note' ? 'Notă ștearsă' : 'Feedback șters');
      if (testDriveId) await touchTestDrive(testDriveId);
      if (profile && testDriveId) {
        await logActivity({
          actionType: noteType === 'note' ? 'note_deleted' : 'feedback_deleted',
          entityType: 'test_drive',
          entityId: testDriveId,
          description: noteType === 'note' ? 'Notă ștearsă' : 'Feedback șters',
          customerId: ctx.customerId || undefined,
          carId: ctx.carId || undefined,
        });
      }
      queryClient.invalidateQueries({ queryKey: queryKeys.testDriveActivityPrefix });
    },
  });

  return { notes, isLoading, addNote, updateNote, deleteNote };
}
