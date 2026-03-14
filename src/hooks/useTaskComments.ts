import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from './useAuth';
import { toast } from '@/hooks/use-toast';

export interface TaskComment {
  id: string;
  task_id: string;
  dealership_id: string;
  author_id: string;
  content: string;
  created_at: string;
  updated_at: string;
  author: {
    id: string;
    full_name: string;
    avatar_url: string | null;
  } | null;
}

export function useTaskComments(taskId: string | null) {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  const { data: comments = [], isLoading } = useQuery({
    queryKey: ['task-comments', taskId],
    queryFn: async () => {
      if (!taskId) return [];
      const { data, error } = await supabase
        .from('task_comments')
        .select('*, author:profiles!task_comments_author_id_fkey(id, full_name, avatar_url)')
        .eq('task_id', taskId)
        .order('created_at', { ascending: true });
      if (error) throw error;
      return data as TaskComment[];
    },
    enabled: !!taskId,
  });

  const addComment = useMutation({
    mutationFn: async (content: string) => {
      if (!profile?.dealership_id || !profile?.id || !taskId) throw new Error('Date invalide');
      const { data, error } = await supabase
        .from('task_comments')
        .insert({ task_id: taskId, dealership_id: profile.dealership_id, author_id: profile.id, content })
        .select('*, author:profiles!task_comments_author_id_fkey(id, full_name, avatar_url)')
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['task-comments', taskId] });
    },
    onError: () => {
      toast({ variant: 'destructive', title: 'Eroare', description: 'Nu s-a putut adăuga comentariul.' });
    },
  });

  const deleteComment = useMutation({
    mutationFn: async (commentId: string) => {
      const { error } = await supabase
        .from('task_comments')
        .delete()
        .eq('id', commentId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['task-comments', taskId] });
    },
    onError: () => {
      toast({ variant: 'destructive', title: 'Eroare', description: 'Nu s-a putut șterge comentariul.' });
    },
  });

  return { comments, isLoading, addComment, deleteComment };
}
