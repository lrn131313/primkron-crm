import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { logActivity } from '@/lib/activityLogger';
import { aratEroarea } from '@/lib/aratEroarea';
import { useAuth } from './useAuth';

export interface ServiceNote {
  id: string;
  service_order_id: string;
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

/** Optional `carId` short-circuits the per-mutation `service_orders` fetch we
 *  used to do just to populate the activity-log entry's `car_id`. When the
 *  caller already knows the car (e.g. on the detail page) it should pass
 *  it in and we save a round-trip per note operation (SVC-Q6). */
export function useServiceNotes(serviceOrderId: string | null, carId?: string | null) {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  const dealershipId = profile?.dealership_id;
  const { data: notes = [], isLoading } = useQuery({
    queryKey: ['service-notes', serviceOrderId, dealershipId],
    queryFn: async () => {
      if (!serviceOrderId || !dealershipId) return [];
      const { data, error } = await supabase
        .from('service_notes')
        .select(
          '*, author:profiles!service_notes_created_by_profiles_fkey(id, full_name, avatar_url)'
        )
        .eq('service_order_id', serviceOrderId)
        .eq('dealership_id', dealershipId)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data as ServiceNote[];
    },
    enabled: !!serviceOrderId && !!dealershipId,
  });

  const addNote = useMutation({
    mutationFn: async (content: string) => {
      if (!profile?.dealership_id || !profile?.id || !serviceOrderId)
        throw new Error('Date invalide');
      const { data, error } = await supabase
        .from('service_notes')
        .insert({
          service_order_id: serviceOrderId,
          dealership_id: profile.dealership_id,
          created_by: profile.id,
          content,
        })
        .select(
          '*, author:profiles!service_notes_created_by_profiles_fkey(id, full_name, avatar_url)'
        )
        .single();
      if (error) throw error;
      return data as ServiceNote;
    },
    onMutate: async (content) => {
      await queryClient.cancelQueries({
        queryKey: ['service-notes', serviceOrderId, dealershipId],
      });
      const previous = queryClient.getQueryData<ServiceNote[]>([
        'service-notes',
        serviceOrderId,
        dealershipId,
      ]);
      queryClient.setQueryData<ServiceNote[]>(
        ['service-notes', serviceOrderId, dealershipId],
        (old = []) => [
          {
            id: `optimistic-${crypto.randomUUID()}`,
            service_order_id: serviceOrderId!,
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
        ]
      );
      return { previous };
    },
    onError: (err, _content, context) => {
      if (context?.previous) {
        queryClient.setQueryData(['service-notes', serviceOrderId, dealershipId], context.previous);
      }
      aratEroarea(err, 'Nu s-a putut adăuga nota.');
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['service-notes', serviceOrderId, dealershipId] });
    },
    onSuccess: async (newNote) => {
      toast.success('Notă adăugată');
      if (profile && serviceOrderId) {
        const preview =
          newNote.content.length > 40 ? `${newNote.content.slice(0, 40)}...` : newNote.content;
        const resolvedCarId =
          carId ?? (await fetchCarIdForOrder(serviceOrderId, profile.dealership_id));
        await logActivity({
          actionType: 'note_created',
          entityType: 'service_orders',
          entityId: serviceOrderId,
          carId: resolvedCarId,
          description: `Notă adăugată: ${preview}`,
        });
        queryClient.invalidateQueries({ queryKey: ['service-activity-log', serviceOrderId] });
      }
    },
  });

  const updateNote = useMutation({
    mutationFn: async ({ noteId, content }: { noteId: string; content: string }) => {
      if (!profile?.dealership_id) throw new Error('Dealership invalid');
      const { data, error } = await supabase
        .from('service_notes')
        .update({ content })
        .eq('id', noteId)
        .eq('dealership_id', profile.dealership_id)
        .select('id')
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error('Notița nu a fost găsită');
    },
    onMutate: async ({ noteId, content }) => {
      await queryClient.cancelQueries({
        queryKey: ['service-notes', serviceOrderId, dealershipId],
      });
      const previous = queryClient.getQueryData<ServiceNote[]>([
        'service-notes',
        serviceOrderId,
        dealershipId,
      ]);
      queryClient.setQueryData<ServiceNote[]>(
        ['service-notes', serviceOrderId, dealershipId],
        (old = []) =>
          old.map((n) =>
            n.id === noteId ? { ...n, content, updated_at: new Date().toISOString() } : n
          )
      );
      return { previous };
    },
    onError: (err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(['service-notes', serviceOrderId, dealershipId], context.previous);
      }
      aratEroarea(err, 'Nu s-a putut actualiza nota.');
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['service-notes', serviceOrderId, dealershipId] });
    },
    onSuccess: async () => {
      toast.success('Notă actualizată');
      if (profile && serviceOrderId) {
        const resolvedCarId =
          carId ?? (await fetchCarIdForOrder(serviceOrderId, profile.dealership_id));
        await logActivity({
          actionType: 'note_updated',
          entityType: 'service_orders',
          entityId: serviceOrderId,
          carId: resolvedCarId,
          description: 'Notă editată',
        });
        queryClient.invalidateQueries({ queryKey: ['service-activity-log', serviceOrderId] });
      }
    },
  });

  const deleteNote = useMutation({
    mutationFn: async (noteId: string) => {
      if (!profile?.dealership_id) throw new Error('Dealership invalid');
      const { data, error } = await supabase
        .from('service_notes')
        .delete()
        .eq('id', noteId)
        .eq('dealership_id', profile.dealership_id)
        .select('id')
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error('Notița nu a fost găsită');
    },
    onMutate: async (noteId) => {
      await queryClient.cancelQueries({
        queryKey: ['service-notes', serviceOrderId, dealershipId],
      });
      const previous = queryClient.getQueryData<ServiceNote[]>([
        'service-notes',
        serviceOrderId,
        dealershipId,
      ]);
      queryClient.setQueryData<ServiceNote[]>(
        ['service-notes', serviceOrderId, dealershipId],
        (old = []) => old.filter((n) => n.id !== noteId)
      );
      return { previous };
    },
    onError: (err, _noteId, context) => {
      if (context?.previous) {
        queryClient.setQueryData(['service-notes', serviceOrderId, dealershipId], context.previous);
      }
      aratEroarea(err, 'Nu s-a putut șterge nota.');
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['service-notes', serviceOrderId, dealershipId] });
    },
    onSuccess: async () => {
      toast.success('Notă ștearsă');
      if (profile && serviceOrderId) {
        const resolvedCarId =
          carId ?? (await fetchCarIdForOrder(serviceOrderId, profile.dealership_id));
        await logActivity({
          actionType: 'note_deleted',
          entityType: 'service_orders',
          entityId: serviceOrderId,
          carId: resolvedCarId,
          description: 'Notă ștearsă',
        });
        queryClient.invalidateQueries({ queryKey: ['service-activity-log', serviceOrderId] });
      }
    },
  });

  return { notes, isLoading, addNote, updateNote, deleteNote };
}

async function fetchCarIdForOrder(
  serviceOrderId: string,
  dealershipId: string
): Promise<string | undefined> {
  const { data } = await supabase
    .from('service_orders')
    .select('car_id')
    .eq('id', serviceOrderId)
    .eq('dealership_id', dealershipId)
    .maybeSingle();
  return data?.car_id || undefined;
}
