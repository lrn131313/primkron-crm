import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from './useAuth';
import { toast } from '@/hooks/use-toast';
import { logActivity } from '@/lib/activityLogger';

export interface CarNote {
  id: string;
  car_id: string;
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

export function useCarNotes(carId: string | null) {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  const { data: notes = [], isLoading } = useQuery({
    queryKey: ['car-notes', carId],
    queryFn: async () => {
      if (!carId) return [];
      const { data, error } = await supabase
        .from('car_notes')
        .select('*, author:profiles!car_notes_created_by_profiles_fkey(id, full_name, avatar_url)')
        .eq('car_id', carId)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data as CarNote[];
    },
    enabled: !!carId,
  });

  const addNote = useMutation({
    mutationFn: async (content: string) => {
      if (!profile?.dealership_id || !profile?.id || !carId) throw new Error('Date invalide');
      const { data, error } = await supabase
        .from('car_notes')
        .insert({
          car_id: carId,
          dealership_id: profile.dealership_id,
          created_by: profile.id,
          content,
        })
        .select('*, author:profiles!car_notes_created_by_profiles_fkey(id, full_name, avatar_url)')
        .single();
      if (error) throw error;
      return data as CarNote;
    },
    onMutate: async (content) => {
      await queryClient.cancelQueries({ queryKey: ['car-notes', carId] });
      const previous = queryClient.getQueryData<CarNote[]>(['car-notes', carId]);
      queryClient.setQueryData<CarNote[]>(['car-notes', carId], (old = []) => [
        {
          id: 'optimistic-' + Date.now(),
          car_id: carId!,
          content,
          created_by: profile?.id || '',
          dealership_id: profile?.dealership_id || '',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          author: { id: profile?.id || '', full_name: profile?.full_name || 'Eu', avatar_url: null },
        },
        ...old,
      ]);
      return { previous };
    },
    onError: (_err, _content, context) => {
      if (context?.previous) {
        queryClient.setQueryData(['car-notes', carId], context.previous);
      }
      toast({ variant: 'destructive', title: 'Eroare', description: 'Nu s-a putut adăuga nota.' });
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['car-notes', carId] });
    },
    onSuccess: async (newNote) => {
      toast({ title: 'Notă adăugată' });
      if (profile?.dealership_id && profile?.id && carId) {
        const preview = newNote.content.length > 40 ? newNote.content.slice(0, 40) + '...' : newNote.content;
        await logActivity({
          dealershipId: profile.dealership_id,
          userId: profile.id,
          userName: profile.full_name || 'Utilizator',
          actionType: 'note_created',
          entityType: 'cars',
          entityId: carId,
          carId,
          description: `Observație adăugată: ${preview}`,
        });
        queryClient.invalidateQueries({ queryKey: ['car-activity-log', carId] });
      }
    },
  });

  const updateNote = useMutation({
    mutationFn: async ({ noteId, content }: { noteId: string; content: string }) => {
      const { data, error } = await supabase
        .from('car_notes')
        .update({ content })
        .eq('id', noteId)
        .select('id')
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error('Notița nu a fost găsită');
    },
    onMutate: async ({ noteId, content }) => {
      await queryClient.cancelQueries({ queryKey: ['car-notes', carId] });
      const previous = queryClient.getQueryData<CarNote[]>(['car-notes', carId]);
      queryClient.setQueryData<CarNote[]>(['car-notes', carId], (old = []) =>
        old.map((n) => n.id === noteId ? { ...n, content, updated_at: new Date().toISOString() } : n)
      );
      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(['car-notes', carId], context.previous);
      }
      toast({ variant: 'destructive', title: 'Eroare', description: 'Nu s-a putut actualiza nota.' });
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['car-notes', carId] });
    },
    onSuccess: async () => {
      toast({ title: 'Notă actualizată' });
      if (profile?.dealership_id && profile?.id && carId) {
        await logActivity({
          dealershipId: profile.dealership_id,
          userId: profile.id,
          userName: profile.full_name || 'Utilizator',
          actionType: 'note_updated',
          entityType: 'cars',
          entityId: carId,
          carId,
          description: 'Observație editată',
        });
        queryClient.invalidateQueries({ queryKey: ['car-activity-log', carId] });
      }
    },
  });

  const deleteNote = useMutation({
    mutationFn: async (noteId: string) => {
      const { data, error } = await supabase
        .from('car_notes')
        .delete()
        .eq('id', noteId)
        .select('id')
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error('Notița nu a fost găsită');
    },
    onMutate: async (noteId) => {
      await queryClient.cancelQueries({ queryKey: ['car-notes', carId] });
      const previous = queryClient.getQueryData<CarNote[]>(['car-notes', carId]);
      queryClient.setQueryData<CarNote[]>(['car-notes', carId], (old = []) =>
        old.filter((n) => n.id !== noteId)
      );
      return { previous };
    },
    onError: (_err, _noteId, context) => {
      if (context?.previous) {
        queryClient.setQueryData(['car-notes', carId], context.previous);
      }
      toast({ variant: 'destructive', title: 'Eroare', description: 'Nu s-a putut șterge nota.' });
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['car-notes', carId] });
    },
    onSuccess: async () => {
      toast({ title: 'Notă ștearsă' });
      if (profile?.dealership_id && profile?.id && carId) {
        await logActivity({
          dealershipId: profile.dealership_id,
          userId: profile.id,
          userName: profile.full_name || 'Utilizator',
          actionType: 'note_deleted',
          entityType: 'cars',
          entityId: carId,
          carId,
          description: 'Observație ștearsă',
        });
        queryClient.invalidateQueries({ queryKey: ['car-activity-log', carId] });
      }
    },
  });

  return { notes, isLoading, addNote, updateNote, deleteNote };
}
