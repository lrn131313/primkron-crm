import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from './useAuth';
import { toast } from '@/hooks/use-toast';

export interface TaskTemplate {
  id: string;
  dealership_id: string;
  created_by: string;
  name: string;
  title: string;
  description: string | null;
  task_type: string | null;
  priority: string;
  recurrence_type: string;
  recurrence_interval: number;
  is_shared: boolean;
  created_at: string;
  updated_at: string;
  creator?: {
    id: string;
    full_name: string;
  } | null;
}

export function useTaskTemplates() {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  const { data: templates = [], isLoading } = useQuery({
    queryKey: ['task-templates', profile?.dealership_id],
    queryFn: async () => {
      if (!profile?.dealership_id) return [];
      const { data, error } = await supabase
        .from('task_templates')
        .select('*, creator:profiles!task_templates_created_by_fkey(id, full_name)')
        .eq('dealership_id', profile.dealership_id)
        .order('name');
      if (error) throw error;
      return data as TaskTemplate[];
    },
    enabled: !!profile?.dealership_id,
  });

  const saveTemplate = useMutation({
    mutationFn: async (template: { name: string; title: string; description?: string; task_type?: string; priority?: string; recurrence_type?: string; recurrence_interval?: number; is_shared?: boolean }) => {
      if (!profile?.dealership_id || !profile?.id) throw new Error('Nu sunteți autentificat');
      const { data, error } = await supabase
        .from('task_templates')
        .insert({ ...template, dealership_id: profile.dealership_id, created_by: profile.id })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['task-templates'] });
      toast({ title: 'Succes', description: 'Șablonul a fost salvat.' });
    },
    onError: () => {
      toast({ variant: 'destructive', title: 'Eroare', description: 'Nu s-a putut salva șablonul.' });
    },
  });

  const deleteTemplate = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('task_templates').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['task-templates'] });
      toast({ title: 'Succes', description: 'Șablonul a fost șters.' });
    },
    onError: () => {
      toast({ variant: 'destructive', title: 'Eroare', description: 'Nu s-a putut șterge șablonul.' });
    },
  });

  return { templates, isLoading, saveTemplate, deleteTemplate };
}
