import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from './useAuth';
import { toast } from '@/hooks/use-toast';
import { logActivity } from '@/lib/activityLogger';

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

export function useCustomerNotes(customerId: string | null) {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  const { data: notes = [], isLoading } = useQuery({
    queryKey: ['customer-notes', customerId],
    queryFn: async () => {
      if (!customerId) return [];
      const { data, error } = await supabase
        .from('customer_notes')
        .select('*, author:profiles!customer_notes_created_by_profiles_fkey(id, full_name, avatar_url)')
        .eq('customer_id', customerId)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data as CustomerNote[];
    },
    enabled: !!customerId,
  });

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
        .select('*, author:profiles!customer_notes_created_by_profiles_fkey(id, full_name, avatar_url)')
        .single();
      if (error) throw error;
      return data as CustomerNote;
    },
    onMutate: async (content) => {
      await queryClient.cancelQueries({ queryKey: ['customer-notes', customerId] });
      const previous = queryClient.getQueryData<CustomerNote[]>(['customer-notes', customerId]);
      queryClient.setQueryData<CustomerNote[]>(['customer-notes', customerId], (old = []) => [
        {
          id: 'optimistic-' + Date.now(),
          customer_id: customerId!,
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
        queryClient.setQueryData(['customer-notes', customerId], context.previous);
      }
      toast({ variant: 'destructive', title: 'Eroare', description: 'Nu s-a putut adăuga nota.' });
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['customer-notes', customerId] });
    },
    onSuccess: async (newNote) => {
      toast({ title: 'Notă adăugată' });
      if (profile?.dealership_id && profile?.id && customerId) {
        const preview = newNote.content.length > 40 ? newNote.content.slice(0, 40) + '...' : newNote.content;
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
      queryClient.invalidateQueries({ queryKey: ['customer-activity-log', customerId] });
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
      await queryClient.cancelQueries({ queryKey: ['customer-notes', customerId] });
      const previous = queryClient.getQueryData<CustomerNote[]>(['customer-notes', customerId]);
      queryClient.setQueryData<CustomerNote[]>(['customer-notes', customerId], (old = []) =>
        old.map((n) => n.id === noteId ? { ...n, content, updated_at: new Date().toISOString() } : n)
      );
      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(['customer-notes', customerId], context.previous);
      }
      toast({ variant: 'destructive', title: 'Eroare', description: 'Nu s-a putut actualiza nota.' });
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['customer-notes', customerId] });
    },
    onSuccess: async () => {
      toast({ title: 'Notă actualizată' });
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
      queryClient.invalidateQueries({ queryKey: ['customer-activity-log', customerId] });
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
      await queryClient.cancelQueries({ queryKey: ['customer-notes', customerId] });
      const previous = queryClient.getQueryData<CustomerNote[]>(['customer-notes', customerId]);
      queryClient.setQueryData<CustomerNote[]>(['customer-notes', customerId], (old = []) =>
        old.filter((n) => n.id !== noteId)
      );
      return { previous };
    },
    onError: (_err, _noteId, context) => {
      if (context?.previous) {
        queryClient.setQueryData(['customer-notes', customerId], context.previous);
      }
      toast({ variant: 'destructive', title: 'Eroare', description: 'Nu s-a putut șterge nota.' });
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['customer-notes', customerId] });
    },
    onSuccess: async () => {
      toast({ title: 'Notă ștearsă' });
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
      queryClient.invalidateQueries({ queryKey: ['customer-activity-log', customerId] });
    },
  });

  return { notes, isLoading, addNote, updateNote, deleteNote };
}
