import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { aratEroarea } from '@/lib/aratEroarea';
import { queryKeys } from '@/lib/queryKeys';
import { useAuth } from './useAuth';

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
    queryKey: queryKeys.carNotes(carId),
    queryFn: async ({ signal }) => {
      if (!carId) return [];
      const { data, error } = await supabase
        .from('car_notes')
        .select('*, author:profiles!car_notes_created_by_profiles_fkey(id, full_name, avatar_url)')
        .eq('car_id', carId)
        .abortSignal(signal)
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
      await queryClient.cancelQueries({ queryKey: queryKeys.carNotes(carId) });
      const previous = queryClient.getQueryData<CarNote[]>(queryKeys.carNotes(carId));
      queryClient.setQueryData<CarNote[]>(queryKeys.carNotes(carId), (old = []) => [
        {
          // CARS-N3: crypto.randomUUID instead of Date.now() — eliminates the
          // (theoretical) same-millisecond collision risk on the optimistic ID.
          id: `optimistic-${crypto.randomUUID()}`,
          car_id: carId!,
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
        queryClient.setQueryData(queryKeys.carNotes(carId), context.previous);
      }
      aratEroarea(err, 'Nu s-a putut adăuga nota.');
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.carNotes(carId) });
    },
    onSuccess: () => {
      toast.success('Notă adăugată');
      // Activity entry written by the log_car_note_event trigger (INV-41).
      if (carId) {
        queryClient.invalidateQueries({ queryKey: queryKeys.carActivityLog(carId) });
      }
    },
  });

  const updateNote = useMutation({
    mutationFn: async ({ noteId, content }: { noteId: string; content: string }) => {
      if (!profile?.dealership_id) throw new Error('No dealership');
      // CARS-N1: defense-in-depth tenant filter — RLS already gates by
      // created_by, but adding dealership_id makes intent explicit and
      // protects future refactors.
      const { data, error } = await supabase
        .from('car_notes')
        .update({ content })
        .eq('id', noteId)
        .eq('dealership_id', profile.dealership_id)
        .select('id')
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error('Notița nu a fost găsită');
    },
    onMutate: async ({ noteId, content }) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.carNotes(carId) });
      const previous = queryClient.getQueryData<CarNote[]>(queryKeys.carNotes(carId));
      queryClient.setQueryData<CarNote[]>(queryKeys.carNotes(carId), (old = []) =>
        old.map((n) =>
          n.id === noteId ? { ...n, content, updated_at: new Date().toISOString() } : n
        )
      );
      return { previous };
    },
    onError: (err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(queryKeys.carNotes(carId), context.previous);
      }
      aratEroarea(err, 'Nu s-a putut actualiza nota.');
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.carNotes(carId) });
    },
    onSuccess: () => {
      toast.success('Notă actualizată');
      // Activity entry written by the log_car_note_event trigger (INV-41).
      if (carId) {
        queryClient.invalidateQueries({ queryKey: queryKeys.carActivityLog(carId) });
      }
    },
  });

  const deleteNote = useMutation({
    mutationFn: async (noteId: string) => {
      if (!profile?.dealership_id) throw new Error('No dealership');
      // CARS-N2: defense-in-depth tenant filter.
      const { data, error } = await supabase
        .from('car_notes')
        .delete()
        .eq('id', noteId)
        .eq('dealership_id', profile.dealership_id)
        .select('id')
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error('Notița nu a fost găsită');
    },
    onMutate: async (noteId) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.carNotes(carId) });
      const previous = queryClient.getQueryData<CarNote[]>(queryKeys.carNotes(carId));
      queryClient.setQueryData<CarNote[]>(queryKeys.carNotes(carId), (old = []) =>
        old.filter((n) => n.id !== noteId)
      );
      return { previous };
    },
    onError: (err, _noteId, context) => {
      if (context?.previous) {
        queryClient.setQueryData(queryKeys.carNotes(carId), context.previous);
      }
      aratEroarea(err, 'Nu s-a putut șterge nota.');
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.carNotes(carId) });
    },
    onSuccess: () => {
      toast.success('Notă ștearsă');
      // Activity entry written by the log_car_note_event trigger (INV-41).
      if (carId) {
        queryClient.invalidateQueries({ queryKey: queryKeys.carActivityLog(carId) });
      }
    },
  });

  return { notes, isLoading, addNote, updateNote, deleteNote };
}
