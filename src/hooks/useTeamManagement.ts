import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from './useAuth';
import { toast } from '@/hooks/use-toast';

interface CreateAgentData {
  email: string;
  first_name: string;
  last_name: string;
  phone?: string;
  position?: string;
  origin: string;
  avatarFile?: File;
  role?: 'agent' | 'mechanic';
}

export function useCreateAgent() {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (data: CreateAgentData) => {
      if (!profile?.dealership_id) {
        throw new Error('Nu ești asociat cu un dealership');
      }

      // Step 1: Invite the agent via edge function
      const { data: response, error } = await supabase.functions.invoke('create-agent', {
        body: {
          email: data.email,
          first_name: data.first_name,
          last_name: data.last_name,
          phone: data.phone,
          position: data.position,
          dealership_id: profile.dealership_id,
          origin: data.origin,
          role: data.role || 'agent',
        },
      });

      if (error) {
        console.error('Edge function error:', error);
        let errorMessage = 'Eroare la apelul serverului';
        try {
          if (error.context instanceof Response) {
            const errorBody = await error.context.json();
            errorMessage = errorBody?.error || error.message || errorMessage;
          } else {
            errorMessage = error.message || errorMessage;
          }
        } catch {
          errorMessage = error.message || errorMessage;
        }
        throw new Error(errorMessage);
      }

      if (response?.error) {
        throw new Error(response.error);
      }

      // Step 2: Upload avatar if provided
      if (data.avatarFile && response?.user_id) {
        const fileExt = data.avatarFile.name.split('.').pop()?.toLowerCase() || 'jpg';
        const fileName = `${profile.dealership_id}/avatars/${response.user_id}.${fileExt}`;

        const { error: uploadError } = await supabase.storage
          .from('dealership_assets')
          .upload(fileName, data.avatarFile, { 
            upsert: true,
            contentType: data.avatarFile.type,
          });

        if (uploadError) {
          console.error('Avatar upload error:', uploadError);
          // Don't fail the whole operation, just log the error
          toast({
            title: 'Atenție',
            description: 'Agentul a fost creat, dar avatarul nu a putut fi încărcat.',
            variant: 'destructive',
          });
        } else {
          // Get public URL and update profile
          const { data: urlData } = supabase.storage
            .from('dealership_assets')
            .getPublicUrl(fileName);

          if (urlData?.publicUrl) {
            const { error: updateError } = await supabase
              .from('profiles')
              .update({ avatar_url: urlData.publicUrl })
              .eq('id', response.user_id);

            if (updateError) {
              console.error('Profile avatar update error:', updateError);
            }
          }
        }
      }

      return response;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['team-members'] });
      toast({
        title: 'Invitație trimisă',
        description: 'Agentul va primi un email cu link de creare a parolei.',
      });
    },
    onError: (error: Error) => {
      console.error('Create agent error:', error);
      toast({
        title: 'Eroare',
        description: error.message || 'Nu s-a putut trimite invitația.',
        variant: 'destructive',
      });
    },
  });
}

export function useDeactivateAgent() {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (userId: string) => {
      if (!profile?.dealership_id) {
        throw new Error('Nu ești asociat cu un dealership');
      }

      const { error } = await supabase
        .from('profiles')
        .update({ is_active: false })
        .eq('id', userId)
        .eq('dealership_id', profile.dealership_id);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['team-members'] });
      toast({
        title: 'Agent dezactivat',
        description: 'Agentul a fost dezactivat și nu se mai poate autentifica.',
      });
    },
    onError: (error) => {
      console.error('Deactivate agent error:', error);
      toast({
        title: 'Eroare',
        description: 'Nu s-a putut dezactiva agentul.',
        variant: 'destructive',
      });
    },
  });
}

export function useReactivateAgent() {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (userId: string) => {
      if (!profile?.dealership_id) {
        throw new Error('Nu ești asociat cu un dealership');
      }

      const { error } = await supabase
        .from('profiles')
        .update({ is_active: true })
        .eq('id', userId)
        .eq('dealership_id', profile.dealership_id);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['team-members'] });
      toast({
        title: 'Agent reactivat',
        description: 'Agentul a fost reactivat și se poate autentifica din nou.',
      });
    },
    onError: (error) => {
      console.error('Reactivate agent error:', error);
      toast({
        title: 'Eroare',
        description: 'Nu s-a putut reactiva agentul.',
        variant: 'destructive',
      });
    },
  });
}

interface UpdateAgentData {
  first_name?: string;
  last_name?: string;
  phone?: string | null;
  position?: string | null;
}

export function useUpdateAgent() {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ userId, data }: { userId: string; data: UpdateAgentData }) => {
      if (!profile?.dealership_id) {
        throw new Error('Nu ești asociat cu un dealership');
      }

      const { error } = await supabase
        .from('profiles')
        .update({
          ...data,
          updated_at: new Date().toISOString(),
        })
        .eq('id', userId)
        .eq('dealership_id', profile.dealership_id);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['team-members'] });
      toast({
        title: 'Agent actualizat',
        description: 'Datele agentului au fost salvate.',
      });
    },
    onError: (error) => {
      console.error('Update agent error:', error);
      toast({
        title: 'Eroare',
        description: 'Nu s-a putut actualiza agentul.',
        variant: 'destructive',
      });
    },
  });
}

export function useUpdateAgentRole() {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ userId, role }: { userId: string; role: 'agent' | 'mechanic' }) => {
      if (!profile?.dealership_id) {
        throw new Error('Nu ești asociat cu un dealership');
      }

      const { error } = await supabase
        .from('user_roles')
        .update({ role })
        .eq('user_id', userId);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['team-members'] });
      toast({
        title: 'Rol actualizat',
        description: 'Rolul a fost schimbat cu succes.',
      });
    },
    onError: (error) => {
      console.error('Update role error:', error);
      toast({
        title: 'Eroare',
        description: 'Nu s-a putut actualiza rolul.',
        variant: 'destructive',
      });
    },
  });
}

export function useDeleteAgent() {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (userId: string) => {
      if (!profile?.dealership_id) {
        throw new Error('Nu ești asociat cu un dealership');
      }

      const { data: response, error } = await supabase.functions.invoke('delete-agent', {
        body: { user_id: userId, dealership_id: profile.dealership_id },
      });

      if (error) {
        console.error('Edge function error:', error);
        throw new Error(error.message || 'Eroare la apelul serverului');
      }

      if (response?.error) {
        throw new Error(response.error);
      }

      return response;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['team-members'] });
      toast({
        title: 'Agent șters',
        description: 'Agentul a fost șters definitiv.',
      });
    },
    onError: (error: Error) => {
      console.error('Delete agent error:', error);
      toast({
        title: 'Eroare',
        description: error.message || 'Nu s-a putut șterge agentul.',
        variant: 'destructive',
      });
    },
  });
}
