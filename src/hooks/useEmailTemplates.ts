import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';
import type { EmailTemplate } from '@/types/email';

export function useEmailTemplates(dealershipId: string | undefined) {
  const queryClient = useQueryClient();

  const templatesQuery = useQuery({
    queryKey: queryKeys.emailTemplates(dealershipId || ''),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('email_templates')
        .select('*')
        .order('is_system', { ascending: false })
        .order('name');
      if (error) throw error;
      return data as EmailTemplate[];
    },
    enabled: !!dealershipId,
  });

  const createTemplate = useMutation({
    mutationFn: async (params: Omit<EmailTemplate, 'id' | 'created_at' | 'updated_at' | 'is_system'>) => {
      const { data, error } = await supabase
        .from('email_templates')
        .insert({ ...params, dealership_id: dealershipId!, is_system: false })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.emailTemplates(dealershipId || '') });
      toast.success('Șablon creat!');
    },
  });

  const updateTemplate = useMutation({
    mutationFn: async ({ id, ...updates }: Partial<EmailTemplate> & { id: string }) => {
      const { error } = await supabase.from('email_templates').update(updates).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.emailTemplates(dealershipId || '') });
      toast.success('Șablon actualizat!');
    },
  });

  const deleteTemplate = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('email_templates').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.emailTemplates(dealershipId || '') });
      toast.success('Șablon șters!');
    },
  });

  return {
    templates: templatesQuery.data || [],
    templatesLoading: templatesQuery.isLoading,
    createTemplate: createTemplate.mutateAsync,
    updateTemplate: updateTemplate.mutateAsync,
    deleteTemplate: deleteTemplate.mutateAsync,
  };
}
