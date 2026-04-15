import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { validateFileMagicBytes } from '@/lib/fileValidation';

export interface ServiceDocument {
  id: string;
  service_order_id: string;
  dealership_id: string;
  file_name: string;
  file_url: string;
  file_type: string | null;
  file_size: number | null;
  description: string | null;
  uploaded_by: string | null;
  created_at: string;
  deleted_at: string | null;
}

export function useServiceDocuments(serviceOrderId: string, options?: { enabled?: boolean }) {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  const {
    data: documents = [],
    isLoading,
    isError,
  } = useQuery({
    queryKey: ['service-documents', serviceOrderId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('service_documents')
        .select('*')
        .eq('service_order_id', serviceOrderId)
        .is('deleted_at', null)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data || []) as ServiceDocument[];
    },
    enabled: !!serviceOrderId && options?.enabled !== false,
  });

  const uploadDocument = useMutation({
    mutationFn: async (file: File) => {
      if (!profile?.dealership_id) throw new Error('Utilizator neautentificat');

      const isValid = await validateFileMagicBytes(file);
      if (!isValid) {
        throw new Error('Fișier invalid — conținutul nu corespunde tipului declarat.');
      }

      const filePath = `${profile.dealership_id}/service/${serviceOrderId}/${Date.now()}-${file.name}`;
      const { error: uploadError } = await supabase.storage
        .from('service-files')
        .upload(filePath, file);
      if (uploadError) throw uploadError;

      const { data: urlData } = supabase.storage.from('service-files').getPublicUrl(filePath);

      const { data, error } = await supabase
        .from('service_documents')
        .insert({
          service_order_id: serviceOrderId,
          dealership_id: profile.dealership_id,
          file_name: file.name,
          file_url: urlData.publicUrl,
          file_type: file.type,
          file_size: file.size,
          uploaded_by: profile.id,
        })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      toast.success('Document încărcat cu succes.');
      queryClient.invalidateQueries({ queryKey: ['service-documents', serviceOrderId] });
    },
    onError: (error: Error) => {
      toast.error(error.message || 'Nu s-a putut încărca documentul.');
    },
  });

  const deleteDocument = useMutation({
    mutationFn: async (docId: string) => {
      const { data: doc, error: fetchError } = await supabase
        .from('service_documents')
        .select('file_url')
        .eq('id', docId)
        .single();
      if (fetchError) throw fetchError;

      const url = doc.file_url;
      const bucketPath = url.split('/service-files/')[1];
      if (bucketPath) {
        await supabase.storage.from('service-files').remove([decodeURIComponent(bucketPath)]);
      }

      const { error } = await supabase.from('service_documents').delete().eq('id', docId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Document șters.');
      queryClient.invalidateQueries({ queryKey: ['service-documents', serviceOrderId] });
    },
    onError: () => {
      toast.error('Nu s-a putut șterge documentul.');
    },
  });

  return { documents, isLoading, isError, uploadDocument, deleteDocument };
}
