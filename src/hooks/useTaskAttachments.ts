import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { aratEroarea } from '@/lib/aratEroarea';
import { validateFileMagicBytes } from '@/lib/fileValidation';
import { queryKeys } from '@/lib/queryKeys';
import { useAuth } from './useAuth';

export interface TaskAttachment {
  id: string;
  task_id: string;
  dealership_id: string;
  uploaded_by: string;
  file_name: string;
  file_size: number;
  file_type: string;
  storage_path: string;
  created_at: string;
  uploader?: {
    id: string;
    full_name: string;
  } | null;
}

export function useTaskAttachments(taskId: string | null) {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  const { data: attachments = [], isLoading } = useQuery({
    queryKey: queryKeys.taskAttachments(taskId ?? undefined),
    queryFn: async ({ signal }) => {
      if (!taskId) return [];
      const { data, error } = await supabase
        .from('task_attachments')
        .select('*, uploader:profiles!task_attachments_uploaded_by_fkey(id, full_name)')
        .eq('task_id', taskId)
        .abortSignal(signal)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data as TaskAttachment[];
    },
    enabled: !!taskId,
  });

  const uploadAttachment = useMutation({
    mutationFn: async (file: File) => {
      if (!profile?.dealership_id || !profile?.id || !taskId) throw new Error('Date invalide');

      // Validate magic bytes before upload
      const isValidFile = await validateFileMagicBytes(file);
      if (!isValidFile) {
        throw new Error(
          'Fișierul nu corespunde tipului declarat. Verifică fișierul și încearcă din nou.'
        );
      }

      // Upload to storage. UUID prevents same-millisecond collisions when the
      // user pastes / drops multiple files at once (Date.now() repeats inside
      // a single render frame).
      const fileExt = file.name.split('.').pop();
      const storagePath = `${profile.dealership_id}/${taskId}/${crypto.randomUUID()}.${fileExt}`;

      const { error: uploadError } = await supabase.storage
        .from('task-attachments')
        .upload(storagePath, file);

      if (uploadError) throw uploadError;

      // Create attachment record
      const { data, error } = await supabase
        .from('task_attachments')
        .insert({
          task_id: taskId,
          dealership_id: profile.dealership_id,
          uploaded_by: profile.id,
          file_name: file.name,
          file_size: file.size,
          file_type: file.type,
          storage_path: storagePath,
        })
        .select('*, uploader:profiles!task_attachments_uploaded_by_fkey(id, full_name)')
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.taskAttachments(taskId ?? undefined) });
      toast.success('Fișierul a fost încărcat.');
    },
    onError: (error: unknown) => {
      const message = error instanceof Error ? error.message : 'Nu s-a putut încărca fișierul.';
      toast.error(message);
    },
  });

  const deleteAttachment = useMutation({
    mutationFn: async (attachment: TaskAttachment) => {
      if (!profile?.dealership_id) throw new Error('Dealership invalid');
      // Delete the DB row first — if it fails (RLS, network) we still have
      // the storage object and can retry. Reverse order would orphan storage.
      const { error } = await supabase
        .from('task_attachments')
        .delete()
        .eq('id', attachment.id)
        .eq('dealership_id', profile.dealership_id);
      if (error) throw error;
      // Best-effort storage cleanup. Ignore failure — DB is the source of truth.
      await supabase.storage.from('task-attachments').remove([attachment.storage_path]);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.taskAttachments(taskId ?? undefined) });
      toast.success('Fișierul a fost șters.');
    },
    onError: (error) => {
      aratEroarea(error, 'Nu s-a putut șterge fișierul.');
    },
  });

  const downloadAttachment = async (attachment: TaskAttachment) => {
    const { data, error } = await supabase.storage
      .from('task-attachments')
      .download(attachment.storage_path);
    if (error) {
      toast.error('Nu s-a putut descărca fișierul.');
      return;
    }
    const url = URL.createObjectURL(data);
    const a = document.createElement('a');
    a.href = url;
    a.download = attachment.file_name;
    a.click();
    URL.revokeObjectURL(url);
  };

  const getSignedUrl = async (attachment: TaskAttachment): Promise<string | null> => {
    const { data, error } = await supabase.storage
      .from('task-attachments')
      .createSignedUrl(attachment.storage_path, 3600); // 1 hour
    if (error) return null;
    return data.signedUrl;
  };

  const viewAttachment = async (attachment: TaskAttachment) => {
    const url = await getSignedUrl(attachment);
    if (url) {
      window.open(url, '_blank', 'noopener,noreferrer');
    } else {
      toast.error('Nu s-a putut genera link-ul de vizualizare.');
    }
  };

  return {
    attachments,
    isLoading,
    uploadAttachment,
    deleteAttachment,
    downloadAttachment,
    viewAttachment,
    getSignedUrl,
  };
}
